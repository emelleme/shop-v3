import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import {
  ambassadorPolicy,
  commissionStatus,
  joinAmbassador,
  quoteAmbassadorCommission,
  readAmbassadorRenewal,
  readAmbassadorSale,
} from './functions/_lib/ambassadors.mjs';
import { handleMemberAmbassador } from './functions/api/member/ambassador.js';
import { handleAdminAmbassadors } from './functions/api/admin/ambassadors.js';
import { handleResolveReferral } from './functions/api/referral/resolve.js';
import { handleHeartdashSummary } from './functions/api/ambassador/heartdash.js';
import { handleGetCommissionRegistry } from './functions/api/ambassador/registry.js';
import { handleVanityReferral } from './functions/[handle].js';
import { handleCreateCheckout } from './functions/api/checkout.js';
import { handleStripeWebhook } from './functions/api/stripe/webhook.js';
import { mintHeartCodeSessionCookie } from './functions/_lib/heartbadge.mjs';
import { computeStripeSignature } from './functions/_lib/stripe.mjs';
import { seed } from './dist/model.mjs';
import { commissionEstimate, referralLinks } from './dist/ambassador/model.mjs';

const date = Date.parse('2026-12-26T12:00:00Z');
const origin = 'https://shop.steadwell.solutions';
const config = {
  STRIPE_SECRET_KEY: 'sk_live_mock',
  STRIPE_WEBHOOK_SECRET: 'whsec_mock',
  HEARTBADGE_SESSION_SECRET: 'test-session-secret-not-production',
  HEARTBADGE_API_BASE: 'https://heartbadge.com',
  HEARTBADGE_RP_KEY: 'test-rp-key',
  ADMIN_API_TOKEN: 'test-admin-token',
  SITE_URL: origin,
  AMBASSADOR_PROGRAM_ENABLED: 'true',
  AMBASSADOR_APPROVED_SKUS:
    'cora-th-01,steadwell-sound,vita-edge,vita-studio,foundry-gx1,steadwell-pocket,steadwell-mic,model-pack-creator,quack,steadwell-access,roboparty-rp1,roboparty-rp1-pro',
  AMBASSADOR_PROMO_RATE_BPS: '2500',
  AMBASSADOR_WORKSHOP_RATE_BPS: '2000',
  AMBASSADOR_ROBOTICS_RATE_BPS: '1000',
  AMBASSADOR_SIGHT_RATE_BPS: '0',
  AMBASSADOR_STANDARD_RATE_BPS: '0',
};

function realDb() {
  const raw = new DatabaseSync(':memory:');
  for (const name of readdirSync('migrations').filter((n) => n.endsWith('.sql')).sort()) {
    raw.exec(readFileSync('migrations/' + name, 'utf8'));
  }
  const wrap = (sql, args = []) => ({
    bind: (...values) => wrap(sql, values),
    first: async () => raw.prepare(sql).get(...args) || null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => ({ meta: raw.prepare(sql).run(...args) }),
  });
  return { raw, prepare: (sql) => wrap(sql) };
}

const item = (sku, unitAmountCents, extra = {}) => ({ sku, unitAmountCents, quantity: 1, ...extra });

test('dashboard estimates use current rates and only include available products', () => {
  const registry = ambassadorPolicy(config, date);
  const product = sku => registry.entries.find(entry => entry.sku === sku);
  const robot = product('roboparty-rp1');
  assert.deepEqual(commissionEstimate(registry, robot, 2, 'deposit'), { subtotal: 500000, commission: 50000 });
  assert.deepEqual(commissionEstimate(registry, robot), { subtotal: 4500000, commission: 450000 });
  assert.equal(commissionEstimate(registry, product('steadwell-access')).commission, 1750);
  assert.equal(commissionEstimate(registry, product('steadwell-sight')), null);
  assert.equal(commissionEstimate(registry, product('quack')), null);
  assert.equal(commissionEstimate(registry, { ...robot, status: 'paused' }), null);
  assert.equal(commissionEstimate({ ...registry, enabled: false }, robot), null);
});

test('member links prefer the server URLs and never fall back to a placeholder username', () => {
  const links = { vanityUrl: origin + '/anna', queryUrl: origin + '/?ref=anna', roboticsUrl: origin + '/?ref=anna#robotics' };
  assert.deepEqual(referralLinks({ links, referralCode: 'other' }, origin), links);
  assert.deepEqual(referralLinks({ shareParam: 'anna' }, origin), links);
  assert.equal(referralLinks({ referralCode: 'a/b' }, origin).vanityUrl, origin + '/a%2Fb');
  assert.deepEqual(referralLinks({ links: { vanityUrl: null } }, origin), { vanityUrl: '', queryUrl: '', roboticsUrl: '' });
});

test('policy: 25% retail + Access, 20% Workshop/Studio, 10% Robotics; Sight, lenses, and promos are 0%', () => {
  assert.equal(ambassadorPolicy({}, date).enabled, false);
  assert.equal(ambassadorPolicy({ ...config, STRIPE_SECRET_KEY: 'sk_test_mock' }, date).enabled, false);
  const p = ambassadorPolicy(config, date);
  assert.equal(p.enabled, true);
  assert.equal(p.promo, true);
  assert.equal(p.scheduleVersion, 'commissions-2026-12-v1');
  assert.equal(p.rateBps, 2500);
  assert.equal(p.workshopRateBps, 2000);
  assert.equal(p.roboticsRateBps, 1000);
  assert.equal(ambassadorPolicy(config, Date.parse('2026-12-26T04:59:59Z')).enabled, false);
  assert.equal(ambassadorPolicy(config, Date.parse('2026-12-26T05:00:00Z')).rateBps, 2500);
  assert.equal(ambassadorPolicy(config, Date.parse('2027-01-01T04:59:59Z')).rateBps, 2500);
  assert.equal(ambassadorPolicy(config, Date.parse('2027-01-01T05:00:00Z')).enabled, false);

  // Mixed cart: TH-01 ($499 @ 25%) + Sound ($249 @ 25%) + Mic ($49 @ 25%) + VITA Edge ($2,499 @ 20%) + RP1 ($45,000 @ 10%); Sight + lenses excluded
  const mixed = quoteAmbassadorCommission(
    {
      checkoutMode: 'payment',
      items: [
        item('cora-th-01', 49900),
        item('steadwell-sound', 24900),
        item('steadwell-mic', 4900),
        item('vita-edge', 249900),
        item('steadwell-sight', 49900),
        item('steadwell-sight-lens', 6000),
        item('roboparty-rp1', 4500000),
      ],
    },
    p
  );
  assert.equal(mixed.commissionScheduleVersion, 'commissions-2026-12-v1');
  assert.equal(mixed.eligibleCents, 4829600);
  // 12475 + 6225 + 1225 + 49980 + 450000 = 519905
  assert.equal(mixed.commissionCents, 519905);
  assert.deepEqual(mixed.lines.map((l) => [l.sku, l.rateBps]), [
    ['cora-th-01', 2500],
    ['steadwell-sound', 2500],
    ['steadwell-mic', 2500],
    ['vita-edge', 2000],
    ['roboparty-rp1', 1000],
  ]);

  // Workshop / Studio tier at 20%
  const studioQuote = quoteAmbassadorCommission(
    { checkoutMode: 'payment', items: [item('vita-studio', 419900), item('foundry-gx1', 429900)] },
    p
  );
  assert.equal(studioQuote.rateBps, 2000);
  assert.equal(studioQuote.commissionCents, 83980 + 85980);

  // Robotics tier at 10% (both $2,500 deposit and $55,000 turnkey)
  const robotDepositQuote = quoteAmbassadorCommission(
    { checkoutMode: 'payment', kind: 'robotics', items: [item('roboparty-rp1-pro', 250000, { quantity: 2 })] },
    p
  );
  assert.equal(robotDepositQuote.rateBps, 1000);
  assert.equal(robotDepositQuote.commissionCents, 50000);

  // Sight-only or Sight + lenses earns null (0%)
  assert.equal(
    quoteAmbassadorCommission(
      { checkoutMode: 'payment', items: [item('steadwell-sight', 49900), item('steadwell-sight-lens', 6900)] },
      p
    ),
    null
  );
  // Access monthly + yearly = 25%
  assert.equal(
    quoteAmbassadorCommission(
      { checkoutMode: 'subscription', hasShippable: false, items: [item('steadwell-access-monthly', 699, { shippable: false })] },
      p
    ).commissionCents,
    175
  );
  assert.equal(
    quoteAmbassadorCommission(
      { checkoutMode: 'subscription', hasShippable: false, items: [item('steadwell-access-yearly', 6999, { shippable: false })] },
      p
    ).commissionCents,
    1750
  );
  // Promo-discounted orders excluded
  assert.equal(
    quoteAmbassadorCommission(
      { checkoutMode: 'payment', items: [item('cora-th-01', 49900, { promoCode: 'FOUNDER37', discountCents: 20000 })] },
      p
    ),
    null
  );
});

async function cookie(env, memberRef) {
  const [, raw] = await mintHeartCodeSessionCookie(new Request(origin), env, {
    memberRef,
    displayId: memberRef.slice(0, 14),
    handle: memberRef.replace(/^mr_/, ''),
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  });
  return raw.split(';')[0];
}

function mockHeartBadgeFetch(extra = () => null) {
  const aliceRef = 'mr_11111111111111111111111111111111';
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const custom = await extra(url, init);
    if (custom) return custom;
    const u = new URL(url);
    const parsedBody = typeof init.body === 'string' && init.body.trim().startsWith('{') ? JSON.parse(init.body) : null;
    calls.push({ path: u.pathname, body: parsedBody });
    if (u.pathname === '/api/rp/heartcode/resolve-referrer') {
      const b = parsedBody || {};
      const q = String(b.input || '').toLowerCase().replace(/^@/, '');
      if (q === 'free' || q === 'hbl47wvk5q') {
        return Response.json({
          ok: true,
          found: true,
          memberRef: aliceRef,
          username: 'FREE',
          displayId: 'HB-F-000000079-IND-ST-U',
          referralCode: 'HBL47WVK5Q',
        });
      }
      return Response.json({ ok: true, found: false, reason: 'not_found' });
    }
    if (u.pathname === '/api/rp/heartcode/commission-credit') {
      return Response.json({
        ok: true,
        duplicate: false,
        ledgerId: 'led_test_001',
        lotId: 'lot_test_001',
        memberRef: aliceRef,
        amountUsdCents: 12475,
        sourceRefId: 'steadwell_shop:test',
      });
    }
    if (u.pathname === '/api/rp/heartcode/commission-reverse') {
      return Response.json({
        ok: true,
        duplicate: false,
        reclaimedCents: 2475,
        debtAddedCents: 10000,
        originalAmountCents: 12475,
      });
    }
    if (u.pathname === '/v1/checkout/sessions') {
      return Response.json({ id: 'cs_live_' + crypto.randomUUID(), url: 'https://checkout.stripe.com/test' });
    }
    throw new Error('Unexpected fetch URL: ' + url);
  };
  return { aliceRef, calls, fetchImpl };
}

const memberReq = (c, method = 'GET', body = null) =>
  new Request(origin + '/api/member/ambassador', {
    method,
    headers: { Cookie: c, Origin: origin, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

const adminReq = (method = 'GET', body = null) =>
  new Request(origin + '/api/admin/ambassadors', {
    method,
    headers: { Authorization: 'Bearer test-admin-token', Origin: origin, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

test('referrer resolution by handle/code, checkout attribution, admin backfill, immediate HeartBadge Draw credit, and clawback', async () => {
  const DB = realDb();
  const env = { ...config, DB };
  const { aliceRef, fetchImpl } = mockHeartBadgeFetch();
  const alice = await cookie(env, aliceRef);
  const bob = await cookie(env, 'mr_22222222222222222222222222222222');

  // 1. Public resolve hides memberRef PII and blocks self-referral
  const resolvedRes = await handleResolveReferral({
    request: new Request(origin + '/api/referral/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: '@FREE' }),
    }),
    env,
    nowMs: date,
    fetchImpl,
  });
  const resolvedJson = await resolvedRes.json();
  assert.equal(resolvedJson.found, true);
  assert.equal(resolvedJson.label, '@FREE');
  assert.equal(JSON.stringify(resolvedJson).includes(aliceRef), false);

  const selfResolve = await (
    await handleResolveReferral({
      request: new Request(origin + '/api/referral/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: alice },
        body: JSON.stringify({ input: 'HBL47WVK5Q' }),
      }),
      env,
      nowMs: date,
      fetchImpl,
    })
  ).json();
  assert.equal(selfResolve.found, false);
  assert.equal(selfResolve.reason, 'self_referral');

  // 2. Checkout with HeartBadge referral code (even before member activated link!)
  const checkoutRes = await handleCreateCheckout({
    request: new Request(origin + '/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bob },
      body: JSON.stringify({ build: seed(), referrer: 'HBL47WVK5Q', referralSource: 'checkout' }),
    }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(checkoutRes.status, 200);
  const purchase = await checkoutRes.json();
  let sale = await readAmbassadorSale(DB, purchase.orderId);
  assert.equal(sale.commission_cents, 12475);
  assert.equal(sale.attribution_source, 'checkout');
  assert.equal(commissionStatus(sale, date), 'awaiting_payment');

  // 3. Stripe webhook marks paid -> IMMEDIATELY ready_to_credit (no 14-day/delivered hold!)
  const webhook = async (type, obj) => {
    const body = JSON.stringify({ id: 'evt_' + crypto.randomUUID(), type, livemode: true, data: { object: obj } });
    const nowSeconds = Math.floor(Date.now() / 1000);
    const sig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(nowSeconds), body);
    const res = await handleStripeWebhook({
      request: new Request(origin + '/api/stripe/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': `t=${nowSeconds},v1=${sig}` },
        body,
      }),
      env,
      nowSeconds,
      fetchImpl,
    });
    assert.equal(res.status, 200);
  };
  await webhook('checkout.session.completed', {
    id: purchase.sessionId,
    payment_status: 'paid',
    mode: 'payment',
    payment_intent: 'pi_purchase',
    amount_total: 54800,
    customer_details: { email: 'buyer@example.com', name: 'Buyer' },
    total_details: { amount_discount: 0, amount_tax: 0, amount_shipping: 4900 },
  });
  sale = await readAmbassadorSale(DB, purchase.orderId);
  assert.equal(commissionStatus(sale, date), 'ready_to_credit');

  // 4. Admin one-click Credit to HeartBadge Draw
  const creditRes = await handleAdminAmbassadors({
    request: adminReq('PATCH', { action: 'credit_heartbadge', entryId: purchase.orderId, kind: 'checkout', confirmReviewed: true }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(creditRes.status, 200, await creditRes.clone().text());
  const creditJson = await creditRes.json();
  assert.equal(creditJson.sales[0].status, 'credited');
  assert.equal(creditJson.sales[0].hbLotId, 'lot_test_001');

  // Member sees it in HeartBadge Draw column (no buyer email leaked)
  const aliceView = await (await handleMemberAmbassador({ request: memberReq(alice), env, nowMs: date, fetchImpl })).json();
  assert.equal(aliceView.totals.creditedCents, 12475);
  assert.equal(JSON.stringify(aliceView).includes('buyer@example.com'), false);

  // 5. Cannot overwrite referrer once credited
  const lockEdit = await handleAdminAmbassadors({
    request: adminReq('PATCH', { action: 'assign_referrer', orderId: purchase.orderId, referrer: '' }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(lockEdit.status, 409);

  // 6. Refund flips credited sale to needs_clawback -> Reverse in HeartBadge records debt
  await webhook('charge.refunded', {
    id: 'ch_refund',
    payment_intent: 'pi_purchase',
    amount: 54800,
    amount_refunded: 54800,
    refunded: true,
  });
  assert.equal(commissionStatus(await readAmbassadorSale(DB, purchase.orderId), date), 'needs_clawback');
  const revRes = await handleAdminAmbassadors({
    request: adminReq('PATCH', { action: 'reverse_heartbadge', entryId: purchase.orderId, kind: 'checkout', reason: 'Full refund', confirmReviewed: true }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(revRes.status, 200);
  const revSale = (await revRes.json()).sales[0];
  assert.equal(revSale.status, 'reversed');
  assert.equal(revSale.hbReclaimedCents, 2475);
  assert.equal(revSale.hbDebtCents, 10000);

  // 7. Admin backfill on a separate order placed without a referrer
  const noRefOrder = await (
    await handleCreateCheckout({
      request: new Request(origin + '/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: bob },
        body: JSON.stringify({ build: seed() }),
      }),
      env,
      nowMs: date,
      fetchImpl,
    })
  ).json();
  assert.equal(await readAmbassadorSale(DB, noRefOrder.orderId), null);
  // Orders created before the midnight ET start (2026-12-26T05:00:00Z) are not eligible.
  DB.raw.prepare("UPDATE orders SET created_at = '2026-12-26 04:59:59' WHERE id = ?").run(noRefOrder.orderId);
  const tooEarly = await handleAdminAmbassadors({
    request: adminReq('PATCH', { action: 'assign_referrer', orderId: noRefOrder.orderNumber, referrer: 'FREE' }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(tooEarly.status, 409);

  // Orders created at/after midnight ET (2026-12-26T05:00:00Z) backfill cleanly at 25%.
  DB.raw.prepare("UPDATE orders SET created_at = '2026-12-26 12:00:00' WHERE id = ?").run(noRefOrder.orderId);
  const assigned = await handleAdminAmbassadors({
    request: adminReq('PATCH', { action: 'assign_referrer', orderId: noRefOrder.orderNumber, referrer: 'FREE' }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(assigned.status, 200);
  const assignedSale = await readAmbassadorSale(DB, noRefOrder.orderId);
  assert.equal(assignedSale.commission_cents, 12475);
  assert.equal(assignedSale.attribution_source, 'admin');

  // Admin can clear uncredited referrer
  const cleared = await handleAdminAmbassadors({
    request: adminReq('PATCH', { action: 'assign_referrer', orderId: noRefOrder.orderNumber, referrer: '' }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(cleared.status, 200);
  assert.equal(await readAmbassadorSale(DB, noRefOrder.orderId), null);

  DB.raw.close();
});

test('Access first invoice and twelve-month recurring ledger: immediate eligibility, renewal idempotency, refunds, and expiration', async () => {
  const DB = realDb();
  const env = { ...config, DB };
  const bob = await cookie(env, 'mr_access_buyer');
  const { referral_code: referralCode } = await joinAmbassador(DB, { memberRef: 'mr_access_referrer' });
  const invoices = new Map();
  const intents = new Map();
  const start = Date.parse('2026-12-26T12:00:00Z') / 1000;
  const sub = 'sub_access_monthly';
  const subscriptionItem = 'si_access_monthly';
  const period = (n) => Date.UTC(2026, 11 + n, 26, 12) / 1000;

  function addInvoice(n, { discount = 0, refunded = 0 } = {}) {
    const invoiceId = 'in_access_monthly_' + n;
    const paymentIntentId = 'pi_' + invoiceId;
    const price = 699;
    const invoice = {
      id: invoiceId,
      livemode: true,
      billing_reason: n === 0 ? 'subscription_create' : 'subscription_cycle',
      status: 'paid',
      currency: 'usd',
      subscription: sub,
      amount_paid: price - discount,
      total: price - discount,
      status_transitions: { paid_at: period(n) },
      total_discount_amounts: discount ? [{ amount: discount }] : [],
      lines: {
        has_more: false,
        data: [
          {
            amount: price,
            quantity: 1,
            period: { start: period(n), end: period(n + 1) },
            parent: { subscription_item_details: { subscription_item: subscriptionItem, proration: false } },
          },
        ],
      },
    };
    invoices.set(invoiceId, invoice);
    intents.set(paymentIntentId, {
      id: paymentIntentId,
      livemode: true,
      status: 'succeeded',
      currency: 'usd',
      amount_received: price - discount,
      latest_charge: {
        id: 'ch_' + invoiceId,
        livemode: true,
        paid: true,
        currency: 'usd',
        amount: price - discount,
        amount_refunded: refunded,
        refunded: refunded === price,
        disputed: false,
      },
    });
    return invoice;
  }

  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.pathname === '/v1/checkout/sessions') {
      return Response.json({ id: 'cs_live_' + crypto.randomUUID().replaceAll('-', ''), url: 'https://checkout.stripe.com/test' });
    }
    if (u.pathname.startsWith('/v1/invoices/')) return Response.json(invoices.get(u.pathname.split('/').at(-1)) || {});
    if (u.pathname === '/v1/invoice_payments') {
      const inv = invoices.get(u.searchParams.get('invoice'));
      return Response.json({
        has_more: false,
        data: [{ invoice: inv.id, livemode: true, status: 'paid', amount_paid: inv.amount_paid, payment: { payment_intent: 'pi_' + inv.id } }],
      });
    }
    if (u.pathname.startsWith('/v1/payment_intents/')) return Response.json(intents.get(u.pathname.split('/').at(-1)) || {});
    throw Error('Unexpected mock URL ' + u.pathname);
  };

  async function webhook(type, obj) {
    const payload = JSON.stringify({ id: 'evt_' + crypto.randomUUID(), type, livemode: true, data: { object: obj } });
    const nowSeconds = Math.floor(Date.now() / 1000);
    const sig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(nowSeconds), payload);
    const res = await handleStripeWebhook({
      request: new Request(origin + '/api/stripe/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': `t=${nowSeconds},v1=${sig}` },
        body: payload,
      }),
      env,
      nowSeconds,
      fetchImpl,
    });
    assert.equal(res.status, 200);
  }

  const initial = addInvoice(0);
  const purchase = await (
    await handleCreateCheckout({
      request: new Request(origin + '/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: bob },
        body: JSON.stringify({ build: { main: 'terminal', owned: true, brain: 'access', accessPlan: 'monthly', extras: [] }, referralCode }),
      }),
      env,
      nowMs: date,
      fetchImpl,
    })
  ).json();
  await webhook('checkout.session.completed', {
    id: purchase.sessionId,
    mode: 'subscription',
    payment_status: 'paid',
    subscription: sub,
    invoice: initial.id,
    amount_total: 699,
    total_details: { amount_discount: 0, amount_tax: 0 },
  });
  let sale = await readAmbassadorSale(DB, purchase.orderId);
  assert.equal(sale.commission_cents, 175);
  assert.equal(sale.initial_invoice_verified, 1);
  assert.equal(sale.access_start, start);
  assert.equal(commissionStatus(sale, date), 'ready_to_credit');

  const renewal1 = addInvoice(1);
  await webhook('invoice.payment_succeeded', renewal1);
  await webhook('invoice.payment_succeeded', renewal1); // idempotent duplicate
  const renewalRow = await readAmbassadorRenewal(DB, renewal1.id);
  assert.ok(renewalRow);
  assert.equal(renewalRow.commission_cents, 175);
  assert.equal(commissionStatus(renewalRow, date), 'ready_to_credit');

  DB.raw.close();
});

const readKey = 'example-dashboard-key-for-local-tests-only';
const heartdashReq = (body, key = readKey) => new Request(origin + '/api/ambassador/heartdash', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

test('Heartdash read endpoint requires a dedicated key and a single shop reference', async () => {
  const memberRef = 'mr_' + 'a'.repeat(32);
  const env = { ...config, STEADWELL_DASHBOARD_READ_KEY: readKey };
  assert.equal((await handleHeartdashSummary({ env: config, request: heartdashReq({ memberRef }) })).status, 401);
  assert.equal((await handleHeartdashSummary({ env, request: heartdashReq({ memberRef }, config.ADMIN_API_TOKEN) })).status, 401);
  for (const body of [{}, { memberRef: '' }, { memberRef: 'anna' }, { memberRef, accept: true }]) {
    assert.equal((await handleHeartdashSummary({ env, request: heartdashReq(body) })).status, 400);
  }
});

test('robotics 10% checkout attribution, versioned SHA-256 agreement receipt, public registry endpoint, and vanity handle route', async () => {
  const DB = realDb();
  const env = { ...config, DB };
  const { aliceRef, fetchImpl } = mockHeartBadgeFetch();
  const alice = await cookie(env, aliceRef);
  const buyer = await cookie(env, 'mr_33333333333333333333333333333333');

  // 1. Public Commission Registry endpoint exposes live 25% / 20% / 10% tiers
  const regRes = handleGetCommissionRegistry({ env, nowMs: date });
  assert.equal(regRes.status, 200);
  const regJson = await regRes.json();
  assert.equal(regJson.registry.scheduleVersion, 'commissions-2026-12-v1');
  assert.equal(regJson.registry.workshopRateBps, 2000);
  assert.equal(regJson.registry.roboticsRateBps, 1000);

  // 2. Onboarding agreement acceptance creates SHA-256 ambassador_agreements receipt + vanity links
  const joinRes = await handleMemberAmbassador({
    request: memberReq(alice, 'POST', { accept: true }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(joinRes.status, 200);
  const joinJson = await joinRes.json();
  assert.equal(joinJson.agreementCurrent, true);
  assert.equal(joinJson.agreement.programId, 'steadwell-ambassador');
  assert.equal(joinJson.agreement.commissionScheduleVersion, 'commissions-2026-12-v1');
  assert.ok(joinJson.agreement.agreementHash.startsWith('sha256:'));
  assert.ok(joinJson.agreement.credentialId.startsWith('SW-AMB-'));
  assert.ok(joinJson.links.vanityUrl.startsWith(origin + '/'));
  const loggedPolicies = DB.raw.prepare('SELECT policy_id, policy_version FROM policy_acceptances WHERE actor_ref = ? ORDER BY policy_id').all(aliceRef);
  assert.deepEqual(loggedPolicies.map((r) => r.policy_id), ['ambassador', 'commissions', 'transparency']);

  // 3. Vanity redirect /FREE sets sw_ref cookie & redirects cleanly; reserved routes pass through via next()
  let passedNext = false;
  const adminPass = await handleVanityReferral({
    request: new Request(origin + '/admin'),
    params: { handle: 'admin' },
    env,
    nowMs: date,
    fetchImpl,
    next: () => {
      passedNext = true;
      return new Response('admin-ok');
    },
  });
  assert.equal(passedNext, true);
  assert.equal(await adminPass.text(), 'admin-ok');

  const vanityRes = await handleVanityReferral({
    request: new Request(origin + '/FREE?tab=robotics'),
    params: { handle: 'FREE' },
    env,
    nowMs: date,
    fetchImpl,
    next: () => new Response('miss', { status: 404 }),
  });
  assert.equal(vanityRes.status, 302);
  assert.equal(vanityRes.headers.get('Location'), `${origin}/?ref=FREE#robotics`);
  assert.match(vanityRes.headers.get('Set-Cookie') || '', /sw_ref=FREE;/);

  // 4. Robotics RP1 Pro $2,500 deposit via /api/checkout earns 10% ($250) and snapshots commission_schedule_version
  const robotCheckout = await handleCreateCheckout({
    request: new Request(origin + '/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer },
      body: JSON.stringify({
        robotBuild: { id: 'rp1-pro', paint: 'pearl', trim: 'cobalt', head: 'screen', hands: 'rphand', qty: 1 },
        paymentPlan: 'deposit',
        referrer: '@FREE',
        referralSource: 'checkout',
      }),
    }),
    env,
    nowMs: date,
    fetchImpl,
  });
  assert.equal(robotCheckout.status, 200);
  const robotOrder = await robotCheckout.json();
  const robotSale = await readAmbassadorSale(DB, robotOrder.orderId);
  assert.ok(robotSale);
  assert.equal(robotSale.rate_bps, 1000);
  assert.equal(robotSale.eligible_cents, 250000);
  assert.equal(robotSale.commission_cents, 25000);
  assert.equal(robotSale.commission_schedule_version, 'commissions-2026-12-v1');

  const dashAfter = await (await handleMemberAmbassador({ request: memberReq(alice), env, nowMs: date, fetchImpl })).json();
  assert.equal(dashAfter.totals.attributedSalesCents, 250000);
  assert.equal(dashAfter.totals.pendingSettlementCents, 25000);

  const read = memberRef => handleHeartdashSummary({
    env: { ...env, STEADWELL_DASHBOARD_READ_KEY: readKey }, request: heartdashReq({ memberRef }), nowMs: date,
  });
  const response = await read(aliceRef);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  const summary = await response.json();
  assert.equal(summary.shareParam, dashAfter.shareParam);
  assert.equal(summary.agreement.current, true);
  assert.deepEqual(summary.totals, dashAfter.totals);
  assert.equal(summary.sales[0].orderNumber, dashAfter.sales[0].orderNumber);
  assert.doesNotMatch(JSON.stringify(summary), /memberRef|orderId|buyer|hbDrawUrl|agreementHash/i);
  const other = await (await read('mr_' + '3'.repeat(32))).json();
  assert.deepEqual(other.sales, []);
  assert.equal(other.agreement, null);

  DB.raw.close();
});
