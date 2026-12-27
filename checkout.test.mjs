import test from 'node:test';
import assert from 'node:assert/strict';
import { products, seed } from './dist/model.mjs';
import { publicCatalogSnapshot, resolveOrderFromBuild, resolveRoboticsOrderFromBuild, stripeCatalog } from './functions/_lib/catalog.mjs';
import {
  computeShippingQuote,
  computeStripeSignature,
  encodeStripeForm,
  extractSessionDetails,
  isFreeShippingActive,
  resolveAllowedOrigin,
  resolveShippingPolicy,
  stripeModeFromKey,
  verifyStripeSignature,
} from './functions/_lib/stripe.mjs';
import { handleCreateCheckout } from './functions/api/checkout.js';
import { handleCreateRoboticsInquiry } from './functions/api/robotics/inquiry.js';
import { handleGetOrder } from './functions/api/order.js';
import { handleValidatePromo } from './functions/api/promo/validate.js';
import { handleStripeWebhook } from './functions/api/stripe/webhook.js';
import { requireAdmin } from './functions/_lib/admin.mjs';
import { sanitizeTrackingUrl } from './functions/_lib/crm.mjs';
import { listEmailTemplatePreviews, renderEmailTemplate, sendSteadwellEmail } from './functions/_lib/email-templates.mjs';
import { isHeartBadgeAdmin, mintHeartCodeSessionCookie, mintTestPassSessionCookie } from './functions/_lib/heartbadge.mjs';
import { handleHeartBadgeRequest } from './functions/api/heartbadge/[[path]].js';
import { handleListMemberOrders } from './functions/api/member/orders.js';
import { handleClaimMemberOrder } from './functions/api/member/orders/claim.js';
import { handleUpdateMemberOrder } from './functions/api/member/orders/[id].js';
import { handleMemberOrderMessagesGet, handleMemberOrderMessagesPost } from './functions/api/member/orders/[id]/messages.js';
import { handleGetCoraMemberContext } from './functions/api/member/cora-context.js';
import { buildShippingLabelPayload, inspectShippingAddress, sanitizeShippingAddress, validateShippingAddressFormat } from './functions/_lib/trellis-thread.mjs';
import { handleVerifyShippingAddress } from './functions/api/shipping/verify.js';
import { onRequestGet as handleAdminOverview } from './functions/api/admin/overview.js';
import { onRequestGet as handleAdminOrders } from './functions/api/admin/orders.js';
import { onRequestPatch as handleAdminOrderPatch } from './functions/api/admin/orders/[id].js';
import { handleAdminOrderMessagesPost } from './functions/api/admin/orders/[id]/messages.js';
import { onRequestGet as handleAdminMessages } from './functions/api/admin/messages.js';
import { onRequestGet as handleCatalogGet } from './functions/api/catalog.js';
import { handleOrderTrainingComplete } from './functions/api/admin/orders/[id]/training.js';

function createMockDb() {
  const orders = new Map();
  const webhookEvents = new Map();
  const customers = new Map();
  const orderEvents = [];
  const orderMessages = [];
  const promoCodes = new Map([
    ['FOUNDER37', {
      code: 'FOUNDER37',
      item_key: 'terminal',
      stripe_coupon_id: 'itUWBWUl',
      stripe_promotion_code_id: 'promo_1UqLBOEXI0uHuSUF2pQXbLHG',
      discount_type: 'fixed_amount',
      amount_off_cents: 20000,
      percent_off: null,
      target_price_cents: 29900,
      label: 'Founder cost pricing — $299',
      active: 1,
      max_redemptions: null,
      times_redeemed: 0,
      expires_at: null,
    }],
  ]);

  const trainingPackages = new Map([
    ['workshop', { id: 'workshop', name: 'Workshop', price_cents: 50000, seats_total: 24, active: 1 }],
    ['studio', { id: 'studio', name: 'Studio', price_cents: 100000, seats_total: 6, active: 1 }],
  ]);
  const trainingEnrollments = new Map(); // order_id -> enrollment row
  const trainingClaimed = (packageId) =>
    [...trainingEnrollments.values()].filter(
      (e) => e.package_id === packageId && ['held', 'enrolled', 'completed'].includes(e.status)
    ).length;

  function matchOrder(query, params) {
    if (query.includes('WHERE stripe_session_id = ? OR id = ?')) {
      for (const row of orders.values()) {
        if ((params[0] && row.stripe_session_id === params[0]) || (params[1] && row.id === params[1])) {
          return { ...row };
        }
      }
      return null;
    }
    if (query.includes('WHERE stripe_session_id = ?')) {
      for (const row of orders.values()) {
        if (row.stripe_session_id === params[0]) return { ...row };
      }
      return null;
    }
    if (query.includes('WHERE stripe_payment_intent_id = ?')) {
      for (const row of orders.values()) {
        if (row.stripe_payment_intent_id === params[0]) return { ...row };
      }
      return null;
    }
    if (query.includes('WHERE UPPER(order_number) = ?')) {
      for (const row of orders.values()) {
        if (String(row.order_number || '').toUpperCase() === String(params[0] || '').toUpperCase()) return { ...row };
      }
      return null;
    }
    if (query.includes('WHERE id = ? OR order_number = ?')) {
      for (const row of orders.values()) {
        if (row.id === params[0] || row.order_number === params[1]) return { ...row };
      }
      return null;
    }
    return null;
  }

  return {
    orders,
    webhookEvents,
    customers,
    orderEvents,
    orderMessages,
    promoCodes,
    trainingPackages,
    trainingEnrollments,
    prepare(sql) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      return {
        params: [],
        bind(...args) {
          this.params = args;
          return this;
        },
        async first() {
          if (normalized.includes('FROM promo_codes WHERE code = ?')) {
            return promoCodes.get(this.params[0]) ? { ...promoCodes.get(this.params[0]) } : null;
          }
          if (normalized.includes('FROM webhook_events WHERE id = ?')) {
            return webhookEvents.get(this.params[0]) || null;
          }
          if (normalized.includes('FROM customers WHERE email = ?')) {
            for (const c of customers.values()) {
              if (c.email === this.params[0]) return { ...c };
            }
            return null;
          }
          if (normalized.includes('FROM order_messages WHERE order_id = ? ORDER BY created_at DESC')) {
            const [oid] = this.params;
            const list = orderMessages.filter((m) => m.order_id === oid);
            return list.length ? { content_hash: list[list.length - 1].content_hash } : null;
          }
          if (normalized.includes('FROM training_packages WHERE id = ? LIMIT 1')) {
            const pkg = trainingPackages.get(this.params[0]);
            return pkg ? { ...pkg } : null;
          }
          if (normalized.includes('SELECT COUNT(*) AS n FROM training_enrollments WHERE package_id = ?')) {
            return { n: trainingClaimed(this.params[0]) };
          }
          if (normalized.includes('FROM training_enrollments WHERE order_id = ? LIMIT 1')) {
            const row = trainingEnrollments.get(this.params[0]);
            return row ? { ...row } : null;
          }
          if (normalized.includes('FROM orders')) {
            return matchOrder(normalized, this.params);
          }
          return null;
        },
        async all() {
          if (normalized.includes('FROM orders WHERE heartbadge_member_ref = ?')) {
            const [ref, likePat] = this.params;
            const needle = String(likePat || '').replace(/^%|%$/g, '');
            const results = [...orders.values()]
              .filter((r) => r.heartbadge_member_ref === ref || (needle && String(r.build_json || '').includes(needle)))
              .map((r) => ({ ...r }));
            return { results };
          }
          if (normalized.includes('FROM order_messages WHERE order_id = ? AND visibility')) {
            const [oid] = this.params;
            return { results: orderMessages.filter((m) => m.order_id === oid && m.visibility === 'shared').map((m) => ({ ...m })) };
          }
          if (normalized.includes('FROM order_messages WHERE order_id = ? ORDER BY created_at ASC')) {
            const [oid] = this.params;
            return { results: orderMessages.filter((m) => m.order_id === oid).map((m) => ({ ...m })) };
          }
          if (normalized.includes('FROM order_messages m JOIN orders o')) {
            return {
              results: orderMessages
                .filter((m) => m.visibility === 'shared')
                .map((m) => {
                  const o = orders.get(m.order_id) || {};
                  return {
                    ...m,
                    order_number: o.order_number,
                    customer_name: o.customer_name,
                    customer_email: o.customer_email,
                    order_status: o.status,
                    fulfillment_status: o.fulfillment_status,
                  };
                }),
            };
          }
          if (normalized.includes('FROM order_events WHERE order_id = ?')) {
            const [oid] = this.params;
            return { results: orderEvents.filter((e) => e.order_id === oid).map((e) => ({ ...e, created_at: '2026-12-25T10:00:00Z' })) };
          }
          if (normalized.includes('FROM webhook_events ORDER BY processed_at DESC')) {
            return { results: [...webhookEvents.values()].slice(0, 10) };
          }
          if (normalized.includes('FROM training_packages ORDER BY')) {
            return { results: [...trainingPackages.values()].map((p) => ({ ...p })) };
          }
          if (normalized.includes('FROM orders') && !normalized.includes('WHERE heartbadge_member_ref')) {
            return { results: [...orders.values()].map((r) => ({ ...r })) };
          }
          return { results: [] };
        },
        async run() {
          if (normalized.startsWith('INSERT INTO orders')) {
            const [
              id, order_number, stripe_mode, build_json, items_json, later_items_json,
              purpose, purpose_note, subtotal_cents, discount_cents, promo_code, promo_codes_json,
              shipping_cents, total_cents, free_shipping_applied,
            ] = this.params;
            orders.set(id, {
              id,
              order_number,
              status: 'pending',
              stripe_mode,
              stripe_session_id: null,
              stripe_payment_intent_id: null,
              customer_email: null,
              customer_name: null,
              customer_phone: null,
              shipping_name: null,
              shipping_address_json: null,
              shipping_country: null,
              build_json,
              items_json,
              later_items_json,
              purpose,
              purpose_note,
              currency: 'usd',
              subtotal_cents,
              discount_cents,
              promo_code,
              promo_codes_json,
              shipping_cents,
              tax_cents: 0,
              total_cents,
              free_shipping_applied,
              paid_at: null,
              created_at: '2026-12-24T22:00:00Z',
              updated_at: '2026-12-24T22:00:00Z',
            });
            return { success: true };
          }
          if (normalized.startsWith('UPDATE orders SET heartbadge_member_ref = ?')) {
            const [ref, handle, id] = this.params;
            const row = orders.get(id);
            if (row) { row.heartbadge_member_ref = ref; row.heartbadge_handle = handle; }
            return { success: true };
          }
          if (normalized.startsWith('UPDATE orders SET build_json = ?, purpose_note = ?, internal_notes = ?')) {
            const [bj, pn, notes, id] = this.params;
            const row = orders.get(id);
            if (row) { row.build_json = bj; row.purpose_note = pn; row.internal_notes = notes; }
            return { success: true };
          }
          if (normalized.startsWith('UPDATE orders SET build_json = ?')) {
            const [bj, id] = this.params;
            const row = orders.get(id);
            if (row) row.build_json = bj;
            return { success: true };
          }
          if (normalized.startsWith('UPDATE orders SET stripe_session_id = ?')) {
            const [sessionId, id] = this.params;
            const row = orders.get(id);
            if (row) row.stripe_session_id = sessionId;
            return { success: true };
          }
          if (normalized.startsWith("UPDATE orders SET status = 'payment_failed'")) {
            const [id] = this.params;
            const row = orders.get(id);
            if (row) row.status = 'payment_failed';
            return { success: true };
          }
          if (normalized.startsWith("UPDATE orders SET status = 'refunded'")) {
            const [id] = this.params;
            const row = orders.get(id);
            if (row) row.status = 'refunded';
            return { success: true };
          }
          if (normalized.includes("SET status = CASE WHEN status = 'refunded'")) {
            const [
              nextStatus, sessionId, piId, email, name, phone, shipName, shipAddr,
              shipCountry, discountCheck, discountVal, shipCents, taxCents, totalCents, paidCheck, id,
            ] = this.params;
            const row = orders.get(id);
            if (row) {
              if (row.status !== 'refunded') row.status = nextStatus;
              row.stripe_session_id ||= sessionId;
              row.stripe_payment_intent_id = piId || row.stripe_payment_intent_id;
              row.customer_email = email || row.customer_email;
              row.customer_name = name || row.customer_name;
              row.customer_phone = row.customer_phone || phone;
              row.shipping_name = row.shipping_name || shipName;
              row.shipping_address_json = row.shipping_address_json || shipAddr;
              row.shipping_country = row.shipping_country || shipCountry;
              if (discountCheck > 0) row.discount_cents = discountVal;
              row.shipping_cents = shipCents;
              row.tax_cents = taxCents;
              if (totalCents !== null) row.total_cents = totalCents;
              if (paidCheck === 'paid' && !row.paid_at) row.paid_at = '2026-12-24T22:01:00Z';
            }
            return { success: true };
          }
          if (normalized.startsWith('UPDATE promo_codes SET times_redeemed')) {
            const code = this.params[0];
            const p = promoCodes.get(code);
            if (p) p.times_redeemed = (p.times_redeemed || 0) + 1;
            return { success: true };
          }
          if (normalized.startsWith('INSERT INTO customers')) {
            const [id, email, name, phone, shipping_country] = this.params;
            customers.set(id, { id, email, name, phone, shipping_country, order_count: 0, lifetime_spent_cents: 0 });
            return { success: true };
          }
          if (normalized.startsWith('UPDATE orders SET customer_id = ?')) {
            const [customerId, orderId] = this.params;
            const row = orders.get(orderId);
            if (row && !row.customer_id) row.customer_id = customerId;
            return { success: true };
          }
          if (normalized.startsWith('INSERT INTO order_messages')) {
            const [
              id, order_id, member_ref, topic, sender_role, sender_label,
              visibility, subject, body, loop_status, email_sent, email_provider,
              email_message_id, prev_hash, content_hash, created_at,
            ] = this.params;
            orderMessages.push({
              id, order_id, member_ref, topic, sender_role, sender_label,
              visibility, subject, body, loop_status, email_sent, email_provider,
              email_message_id, prev_hash, content_hash, created_at,
            });
            return { success: true };
          }
          if (normalized.startsWith('UPDATE orders SET fulfillment_status = ?')) {
            const [
              fulfillment_status, shipping_name, customer_phone, shipping_address_json,
              shipping_country, tracking_carrier, tracking_number, tracking_url,
              internal_notes, , , id,
            ] = this.params;
            const row = orders.get(id);
            if (row) {
              Object.assign(row, {
                fulfillment_status, shipping_name, customer_phone, shipping_address_json,
                shipping_country, tracking_carrier, tracking_number, tracking_url, internal_notes,
              });
            }
            return { success: true };
          }
          if (normalized.startsWith('UPDATE orders SET build_json = ?, shipping_name = ?')) {
            const [
              build_json, shipping_name, customer_phone, shipping_address_json,
              shipping_country, purpose_note, internal_notes, id,
            ] = this.params;
            const row = orders.get(id);
            if (row) {
              Object.assign(row, {
                build_json, shipping_name, customer_phone, shipping_address_json,
                shipping_country, purpose_note, internal_notes,
              });
            }
            return { success: true };
          }
          if (normalized.startsWith('UPDATE customers SET order_count =')) {
            const customerId = this.params[4];
            const c = customers.get(customerId);
            if (c) {
              const paid = [...orders.values()].filter((o) => o.customer_id === customerId && o.status === 'paid');
              c.order_count = paid.length;
              c.lifetime_spent_cents = paid.reduce((sum, o) => sum + o.total_cents, 0);
            }
            return { success: true };
          }
          if (normalized.startsWith('INSERT INTO order_events')) {
            const [id, order_id, actor, event_type, summary, data_json] = this.params;
            orderEvents.push({ id, order_id, actor, event_type, summary, data_json });
            return { success: true };
          }
          if (normalized.startsWith('INSERT INTO training_enrollments')) {
            const [id, orderId, packageId, packageName, priceCents, memberRef, handle, , seatPackageId] = this.params;
            const pkg = trainingPackages.get(seatPackageId);
            if (!pkg || !pkg.active) return { success: true, meta: { changes: 0 } };
            if (trainingClaimed(packageId) >= pkg.seats_total) return { success: true, meta: { changes: 0 } };
            trainingEnrollments.set(orderId, {
              id,
              order_id: orderId,
              package_id: packageId,
              package_name: packageName,
              price_cents: priceCents,
              status: 'held',
              member_ref: memberRef || null,
              handle: handle || null,
              credential_id: null,
              badge_hash: null,
              completed_at: null,
              badge_issued_at: null,
              completed_by: null,
              created_at: '2026-12-25T10:00:00Z',
            });
            return { success: true, meta: { changes: 1 } };
          }
          if (normalized.startsWith("UPDATE training_enrollments SET status = 'enrolled'")) {
            const [orderId] = this.params;
            const row = trainingEnrollments.get(orderId);
            if (row && row.status === 'held') {
              row.status = 'enrolled';
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 0 } };
          }
          if (normalized.startsWith("UPDATE training_enrollments SET status = 'completed'")) {
            const [completedAt, badgeIssuedAt, credentialId, badgeHash, actor, orderId] = this.params;
            const row = trainingEnrollments.get(orderId);
            if (row && row.status === 'enrolled') {
              row.status = 'completed';
              row.completed_at = completedAt;
              row.badge_issued_at = badgeIssuedAt;
              row.credential_id = credentialId;
              row.badge_hash = badgeHash;
              row.completed_by = actor;
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 0 } };
          }
          if (normalized.startsWith('UPDATE training_enrollments SET status = ?')) {
            const [next, orderId] = this.params;
            const row = trainingEnrollments.get(orderId);
            if (row && ['held', 'enrolled'].includes(row.status)) {
              row.status = next;
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 0 } };
          }
          if (normalized.startsWith('INSERT OR IGNORE INTO webhook_events')) {
            const [id, event_type, stripe_mode, order_id, payload_json] = this.params;
            if (order_id !== null && !orders.has(order_id)) {
              throw new Error('FOREIGN KEY constraint failed');
            }
            if (!webhookEvents.has(id)) {
              webhookEvents.set(id, { id, event_type, stripe_mode, order_id, payload_json });
            }
            return { success: true };
          }
          return { success: true };
        },
      };
    },
  };
}

test('Server catalog aligns with storefront products and bundles TH-01 + Sight + Sound', () => {
  for (const key of Object.keys(products)) {
    if (key === 'smol') continue;
    assert.ok(stripeCatalog[key], `Missing stripeCatalog entry for ${key}`);
  }
  const order = resolveOrderFromBuild({ ...seed(), extras: ['sight', 'sound', 'duck'] }, 'live');
  assert.deepEqual(order.items.map((i) => i.key), ['terminal', 'sight', 'sound']);
  assert.equal(order.subtotalCents, 124700);
  assert.equal(order.items[2].unitAmountCents, 24900);
  assert.equal(publicCatalogSnapshot().sound.priceCents, 24900);
  assert.equal(publicCatalogSnapshot().sound.purchasable, true);
  assert.deepEqual(order.laterItems.map((i) => i.key), ['duck']);

  for (const brain of ['smol', 'edge', 'studio', 'foundry']) {
    for (const main of ['terminal', 'sight', 'sound']) {
      const withMic = resolveOrderFromBuild({ main, brain, extras: ['mic'] }, 'live');
      const micItem = withMic.items.find((i) => i.key === 'mic');
      assert.ok(micItem, `mic missing on ${main} + ${brain}`);
      assert.equal(micItem.unitAmountCents, 3500);
      assert.equal(micItem.stripePriceId, 'price_1UqL7XEXI0uHuSUFme8ujOHA');
    }
  }
});

test('Stripe helper functions encode nested params, detect mode, enforce holiday window and origin allowlist', () => {
  const form = encodeStripeForm({
    mode: 'payment',
    automatic_tax: { enabled: true },
    line_items: [{ price: 'price_123', quantity: 1 }],
  });
  assert.equal(form.get('automatic_tax[enabled]'), 'true');
  assert.equal(form.get('line_items[0][price]'), 'price_123');
  assert.equal(stripeModeFromKey('sk_live_abc'), 'live');
  assert.equal(stripeModeFromKey('sk_test_abc'), 'test');
  assert.equal(stripeModeFromKey('bad_key'), null);

  assert.equal(isFreeShippingActive({}, Date.parse('2026-12-24T17:00:00-05:00')).active, true);
  assert.equal(isFreeShippingActive({}, Date.parse('2026-12-31T23:59:00-05:00')).active, true);
  assert.equal(isFreeShippingActive({}, Date.parse('2027-01-01T00:00:01-05:00')).active, false);

  const env = { SITE_URL: 'https://steadwell-shop-v3.pages.dev' };
  assert.equal(
    resolveAllowedOrigin(new Request('https://steadwell-shop-v3.pages.dev/api/checkout', { headers: { origin: 'https://shop.steadwell.solutions' } }), env),
    'https://shop.steadwell.solutions'
  );
  assert.equal(
    resolveAllowedOrigin(new Request('https://steadwell-shop-v3.pages.dev/api/checkout', { headers: { origin: 'https://evil.example' } }), env),
    'https://steadwell-shop-v3.pages.dev'
  );
});

test('Stripe webhook signature verification checks HMAC, rotation, tampering, and timestamp tolerance', async () => {
  const body = '{"id":"evt_1","type":"checkout.session.completed"}';
  const secret = 'whsec_test_secret';
  const now = 1798150000;
  const sig = await computeStripeSignature(secret, String(now), body);

  assert.equal((await verifyStripeSignature(body, `t=${now},v1=${sig}`, secret, { nowSeconds: now })).ok, true);
  assert.equal((await verifyStripeSignature(body, `t=${now},v1=deadbeef,v1=${sig}`, secret, { nowSeconds: now })).ok, true);
  assert.equal((await verifyStripeSignature(body + ' ', `t=${now},v1=${sig}`, secret, { nowSeconds: now })).ok, false);
  assert.equal((await verifyStripeSignature(body, `t=${now - 400},v1=${sig}`, secret, { nowSeconds: now })).ok, false);
  assert.equal((await verifyStripeSignature(body, null, secret, { nowSeconds: now })).ok, false);
});

test('POST /api/checkout ignores client prices, applies $49 flat US shipping over $299, and persists order', async () => {
  const db = createMockDb();
  let capturedBody = null;
  const fetchImpl = async (url, init) => {
    assert.equal(url, 'https://api.stripe.com/v1/checkout/sessions');
    capturedBody = new URLSearchParams(init.body);
    return new Response(JSON.stringify({ id: 'cs_live_123456', url: 'https://checkout.stripe.com/c/pay/cs_live_123456' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_live_fake_for_unit_test',
    ALLOWED_SHIPPING_COUNTRIES: 'US',
    FLAT_SHIPPING_THRESHOLD_CENTS: '29900',
    FLAT_SHIPPING_AMOUNT_CENTS: '4900',
    SITE_URL: 'https://shop.steadwell.solutions',
  };
  const req = new Request('https://shop.steadwell.solutions/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions' },
    body: JSON.stringify({
      build: { main: 'sight', brain: 'smol', extras: ['terminal', 'sound'], price: 1 },
    }),
  });
  const res = await handleCreateCheckout({
    request: req,
    env,
    fetchImpl,
    nowMs: Date.parse('2027-02-01T12:00:00-05:00'),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.sessionId, 'cs_live_123456');
  assert.equal(data.stripeMode, 'live');
  assert.equal(data.shippingCents, 4900);
  assert.equal(data.totalCents, 129600);
  assert.equal(data.freeShippingApplied, false);
  assert.equal(capturedBody.get('automatic_tax[enabled]'), 'true');
  assert.equal(capturedBody.get('shipping_address_collection[allowed_countries][0]'), 'US');
  assert.equal(capturedBody.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '4900');
  assert.equal(capturedBody.get('shipping_options[0][shipping_rate_data][display_name]'), 'Flat-Rate US Shipping');
  assert.equal(capturedBody.get('shipping_options[0][shipping_rate_data][tax_behavior]'), 'exclusive');
  assert.equal(capturedBody.get('shipping_options[0][shipping_rate_data][tax_code]'), 'txcd_92010001');
  assert.equal(capturedBody.get('line_items[0][price]'), 'price_1UYF1vEXI0uHuSUFAifG5QmY');
  assert.equal(capturedBody.get('line_items[1][price]'), 'price_1UXPLiEXI0uHuSUFTXGXNtsz');
  assert.equal(capturedBody.get('line_items[2][price]'), null);
  assert.equal(capturedBody.get('line_items[2][price_data][product]'), 'prod_Vs5EJ82FrdHthN');
  assert.equal(capturedBody.get('line_items[2][price_data][unit_amount]'), '24900');
  assert.equal(capturedBody.get('line_items[2][price_data][product_data][name]'), null);

  const stored = db.orders.get(data.orderId);
  assert.equal(stored.subtotal_cents, 124700);
  assert.equal(stored.shipping_cents, 4900);
  assert.equal(stored.total_cents, 129600);
  assert.equal(stored.status, 'pending');

  // Verify shipping policy helper for boundary values ($299 free, $299.01+ $49)
  assert.equal(resolveShippingPolicy(env).flatRateCents, 4900);
  assert.equal(computeShippingQuote({ netSubtotalCents: 29900, hasShippable: true, env }).amountCents, 0);
  assert.equal(computeShippingQuote({ netSubtotalCents: 29901, hasShippable: true, env }).amountCents, 4900);
  assert.equal(computeShippingQuote({ netSubtotalCents: 49900, hasShippable: false, env }).amountCents, 0);
});

test('POST /api/checkout uses price_data in test mode and webhook + order endpoints handle full lifecycle', async () => {
  const db = createMockDb();
  let capturedBody = null;
  const fetchImpl = async (_url, init) => {
    capturedBody = new URLSearchParams(init.body);
    return new Response(JSON.stringify({ id: 'cs_test_999', url: 'https://checkout.stripe.com/c/pay/cs_test_999' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_test_fake_for_unit_test',
    STRIPE_WEBHOOK_SECRET: 'whsec_test_123',
    SITE_URL: 'https://steadwell-shop-v3.pages.dev',
  };
  const createRes = await handleCreateCheckout({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ build: { main: 'terminal', brain: 'smol', extras: [] } }),
    }),
    env,
    fetchImpl,
    nowMs: Date.parse('2026-12-24T17:00:00-05:00'),
  });
  const created = await createRes.json();
  assert.equal(created.stripeMode, 'test');
  assert.equal(capturedBody.get('line_items[0][price_data][unit_amount]'), '49900');
  assert.equal(capturedBody.get('line_items[0][price_data][product_data][tax_code]'), 'txcd_10000000');

  const now = 1798150000;
  const completedEvent = JSON.stringify({
    id: 'evt_completed_1',
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: 'cs_test_999',
        payment_intent: 'pi_test_999',
        payment_status: 'paid',
        amount_total: 52894,
        total_details: { amount_shipping: 0, amount_tax: 2994 },
        customer_details: { email: 'buyer@example.com', name: 'Test Buyer', phone: '+15550100' },
        collected_information: {
          shipping_details: {
            name: 'Test Buyer',
            address: { country: 'US', state: 'PA', city: 'King of Prussia', postal_code: '19406' },
          },
        },
        metadata: { order_id: created.orderId },
      },
    },
  });
  const sig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(now), completedEvent);
  const whRes = await handleStripeWebhook({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${sig}` },
      body: completedEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal(whRes.status, 200);
  assert.equal(db.orders.get(created.orderId).status, 'paid');
  assert.equal(db.orders.get(created.orderId).customer_phone, '+15550100');
  assert.equal(db.customers.size, 1);
  const [customer] = [...db.customers.values()];
  assert.equal(customer.email, 'buyer@example.com');
  assert.equal(customer.order_count, 1);
  assert.equal(customer.lifetime_spent_cents, 52894);
  assert.ok(db.orderEvents.some((e) => e.event_type === 'checkout_session_created'));
  assert.ok(db.orderEvents.some((e) => e.event_type === 'checkout.session.completed'));

  // Duplicate event is safely ignored
  const dupRes = await handleStripeWebhook({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${sig}` },
      body: completedEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal((await dupRes.json()).duplicate, true);

  // Unrelated account event does not violate foreign keys
  const unrelatedEvent = JSON.stringify({
    id: 'evt_other_1',
    type: 'checkout.session.completed',
    livemode: false,
    data: { object: { id: 'cs_test_other', metadata: { order_id: 'nonexistent-order' } } },
  });
  const sigOther = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(now), unrelatedEvent);
  const otherRes = await handleStripeWebhook({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${sigOther}` },
      body: unrelatedEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal(otherRes.status, 200);

  // Public receipt endpoint returns order totals without leaking PII
  const orderRes = await handleGetOrder({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/order?session_id=cs_test_999'),
    env,
  });
  assert.equal(orderRes.status, 200);
  const { order } = await orderRes.json();
  assert.equal(order.status, 'paid');
  assert.equal(order.taxCents, 2994);
  assert.equal(order.totalCents, 52894);
  assert.equal(order.customerEmail, undefined);
  assert.equal(order.shippingAddress, undefined);
});

test('Admin CRM auth fails closed, enforces HeartBadge allowlist (tank), and rejects unsafe tracking URLs', async () => {
  const db = createMockDb();
  const baseUrl = 'https://shop.steadwell.solutions/api/admin/overview';

  assert.equal((await requireAdmin(new Request(baseUrl), { DB: db })).status, 503);
  assert.equal((await requireAdmin(new Request(baseUrl), { DB: db, ADMIN_API_TOKEN: 'secret-tok' })).status, 401);
  assert.equal(
    (await requireAdmin(new Request(baseUrl, { headers: { Authorization: 'Bearer wrong' } }), { DB: db, ADMIN_API_TOKEN: 'secret-tok' })).status,
    401
  );
  assert.equal(
    await requireAdmin(new Request(baseUrl, { headers: { Authorization: 'Bearer secret-tok' } }), { DB: db, ADMIN_API_TOKEN: 'secret-tok' }),
    null
  );

  // HeartBadge admin gating: ONLY user 'tank' (default ADMIN_HEARTBADGE_USERS) is allowed
  const hbEnv = { DB: db, HEARTBADGE_SESSION_SECRET: 'unit-test-hb-secret-32chars-minimum' };
  const [, tankCookie] = await mintHeartCodeSessionCookie(new Request(baseUrl), hbEnv, {
    sessionToken: 'hcs_tank',
    memberRef: 'mr_tank0001',
    displayId: 'tank',
    badgeTier: 'founder',
    founder: true,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const tankHeader = tankCookie.split(';')[0];
  assert.equal(await requireAdmin(new Request(baseUrl, { headers: { Cookie: tankHeader } }), hbEnv), null);

  // Non-admin member 'alice' gets 403 Forbidden
  const [, aliceCookie] = await mintHeartCodeSessionCookie(new Request(baseUrl), hbEnv, {
    sessionToken: 'hcs_alice',
    memberRef: 'mr_alice0002',
    displayId: 'alice',
    badgeTier: 'full',
    founder: false,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const aliceHeader = aliceCookie.split(';')[0];
  const aliceDenied = await requireAdmin(new Request(baseUrl, { headers: { Cookie: aliceHeader } }), hbEnv);
  assert.equal(aliceDenied.status, 403);

  // Test pass codes can NEVER escalate to admin
  const { cookieHeader: [, testCookie] } = await mintTestPassSessionCookie(new Request(baseUrl), { ...hbEnv, HEARTBADGE_TEST_CODES: '23456789' }, '23456789');
  assert.equal(isHeartBadgeAdmin({ method: 'test_pass', displayId: 'tank', handle: 'tank' }, hbEnv), false);
  const testDenied = await requireAdmin(new Request(baseUrl, { headers: { Cookie: testCookie.split(';')[0] } }), { ...hbEnv, HEARTBADGE_TEST_CODES: '23456789' });
  assert.equal(testDenied.status, 403);

  // Tampered cookie is rejected with 401
  const badCookieRes = await requireAdmin(new Request(baseUrl, { headers: { Cookie: tankHeader + 'tampered' } }), hbEnv);
  assert.equal(badCookieRes.status, 401);

  // Dynamic HeartBadge handle -> memberRef resolution unlocks HeartCode logins where session.handle is displayId/null
  const dynFetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === '/api/rp/heartcode/resolve-referrer') {
      const body = JSON.parse(init.body || '{}');
      if (body.input === 'aipros') {
        return Response.json({ ok: true, found: true, memberRef: 'mr_aipros_ref_01', username: 'aipros', displayId: null, referralCode: 'HBRKKNAZXR' });
      }
      if (body.input === 'joinwamb') {
        return Response.json({ ok: true, found: true, memberRef: 'mr_joinwamb_ref_02', username: 'joinwamb', displayId: 'HB-F-000000018-IND-ST-I', referralCode: 'HBKL2NUMJG' });
      }
      return Response.json({ ok: true, found: false });
    }
    throw new Error('Unexpected fetch URL in admin auth test: ' + url);
  };
  const dynEnv = {
    DB: db,
    HEARTBADGE_SESSION_SECRET: 'unit-test-hb-secret-32chars-minimum',
    HEARTBADGE_RP_KEY: 'test-rp-key',
    HEARTBADGE_API_BASE: 'https://heartbadge.com',
    ADMIN_HEARTBADGE_USERS: 'tank,aipros,joinwamb',
  };
  const [, joinwambCookie] = await mintHeartCodeSessionCookie(new Request(baseUrl), dynEnv, {
    memberRef: 'mr_joinwamb_ref_02',
    displayId: 'HB-F-000000018-IND-ST-I',
    badgeTier: 'full',
    founder: false,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const joinwambHeader = joinwambCookie.split(';')[0];
  assert.equal(await requireAdmin(new Request(baseUrl, { headers: { Cookie: joinwambHeader } }), dynEnv, { fetchImpl: dynFetchImpl }), null);

  const [, aiprosCookie] = await mintHeartCodeSessionCookie(new Request(baseUrl), dynEnv, {
    memberRef: 'mr_aipros_ref_01',
    displayId: null,
    badgeTier: null,
    founder: false,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  assert.equal(await requireAdmin(new Request(baseUrl, { headers: { Cookie: aiprosCookie.split(';')[0] } }), dynEnv, { fetchImpl: dynFetchImpl }), null);

  assert.equal(sanitizeTrackingUrl('https://tools.usps.com/go/TrackConfirmAction?tLabels=123'), 'https://tools.usps.com/go/TrackConfirmAction?tLabels=123');
  assert.equal(sanitizeTrackingUrl('javascript:alert(1)'), null);
});

test('Per-product promo FOUNDER37 reduces CoRA TH-01 from $499 to $299 and rejects wrong products', async () => {
  const db = createMockDb();
  const env = { DB: db, STRIPE_SECRET_KEY: 'sk_live_fake_for_unit_test', SITE_URL: 'https://shop.steadwell.solutions' };

  // Valid on terminal (case-insensitive)
  const okRes = await handleValidatePromo({
    request: new Request('https://shop.steadwell.solutions/api/promo/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemKey: 'terminal', code: ' founder37 ' }),
    }),
    env,
  });
  assert.equal(okRes.status, 200);
  const okData = await okRes.json();
  assert.equal(okData.valid, true);
  assert.equal(okData.promo.code, 'FOUNDER37');
  assert.equal(okData.promo.discountCents, 20000);
  assert.equal(okData.promo.finalPriceCents, 29900);

  // Rejected on Sight
  const badProdRes = await handleValidatePromo({
    request: new Request('https://shop.steadwell.solutions/api/promo/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemKey: 'sight', code: 'FOUNDER37' }),
    }),
    env,
  });
  assert.equal(badProdRes.status, 400);

  // Checkout passes Stripe promotion_code directly and records $200 discount
  let capturedBody = null;
  const fetchImpl = async (_url, init) => {
    capturedBody = new URLSearchParams(init.body);
    return new Response(JSON.stringify({ id: 'cs_live_founder', url: 'https://checkout.stripe.com/c/pay/cs_live_founder' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const checkoutRes = await handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        build: { main: 'terminal', brain: 'smol', extras: ['mic'] },
        promos: { terminal: 'FOUNDER37' },
      }),
    }),
    env,
    fetchImpl,
    nowMs: Date.parse('2026-12-24T18:00:00-05:00'),
  });
  assert.equal(checkoutRes.status, 200);
  const created = await checkoutRes.json();
  assert.equal(capturedBody.get('discounts[0][promotion_code]'), 'promo_1UqLBOEXI0uHuSUF2pQXbLHG');
  assert.equal(capturedBody.get('allow_promotion_codes'), null);
  const orderRow = db.orders.get(created.orderId);
  assert.equal(orderRow.subtotal_cents, 53400);
  assert.equal(orderRow.discount_cents, 20000);
  assert.equal(orderRow.shipping_cents, 4900); // $334 net > $299 threshold -> $49 flat shipping
  assert.equal(orderRow.total_cents, 38300);
  assert.equal(orderRow.promo_code, 'FOUNDER37');

  // TH-01 ($499) + FOUNDER37 -> $299 net (not over $299) -> Free shipping
  const freeRes = await handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        build: { main: 'terminal', brain: 'smol', extras: [] },
        promos: { terminal: 'FOUNDER37' },
      }),
    }),
    env,
    fetchImpl,
    nowMs: Date.parse('2026-12-24T18:00:00-05:00'),
  });
  assert.equal(freeRes.status, 200);
  const freeData = await freeRes.json();
  assert.equal(freeData.shippingCents, 0);
  assert.equal(freeData.freeShippingApplied, true);
  assert.equal(capturedBody.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '0');
  assert.equal(capturedBody.get('shipping_options[0][shipping_rate_data][display_name]'), 'Free US Shipping');
});

test('Robotics RP1 & RP1 Pro support $2,500/unit slot deposits, full turnkey Stripe Checkout (even post-holiday), and PO inquiries', async () => {
  const db = createMockDb();
  let capturedBody = null;
  const fetchImpl = async (_url, init) => {
    capturedBody = new URLSearchParams(init.body);
    return new Response(JSON.stringify({ id: 'cs_live_rp1', url: 'https://checkout.stripe.com/c/pay/cs_live_rp1' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_live_fake_for_unit_test',
    ALLOWED_SHIPPING_COUNTRIES: 'US',
    FREE_SHIPPING_UNTIL: '2026-12-31T23:59:59-05:00',
    SITE_URL: 'https://shop.steadwell.solutions',
  };

  // 1) Deposit reservation for 3-unit mixed fleet (2x RP1 + 1x RP1 Pro), ignoring spoofed client price
  const depRes = await handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions' },
      body: JSON.stringify({
        paymentPlan: 'deposit',
        robotBuild: { id: 'rp1', paint: 'Graphite', trim: 'Cobalt', head: 'simple', hands: 'standard', qty: 3, proQty: 1, total: 1 },
      }),
    }),
    env,
    fetchImpl,
    nowMs: Date.parse('2027-01-15T12:00:00-05:00'), // Post-holiday date still succeeds with consolidated crated freight!
  });
  assert.equal(depRes.status, 200);
  const depData = await depRes.json();
  assert.equal(capturedBody.get('line_items[0][price_data][unit_amount]'), '250000');
  assert.equal(capturedBody.get('line_items[0][quantity]'), '3');
  assert.equal(capturedBody.get('metadata[order_kind]'), 'robotics');
  assert.equal(capturedBody.get('metadata[payment_plan]'), 'deposit');
  assert.ok(capturedBody.get('success_url').endsWith('#robotics'));
  const depStored = db.orders.get(depData.orderId);
  assert.equal(depStored.subtotal_cents, 750000);
  const depBuild = JSON.parse(depStored.build_json);
  assert.equal(depBuild.configuredTotalCents, 13630000);
  assert.equal(depBuild.balanceDueCents, 12880000);

  // 2) Full turnkey checkout for customized RP1 Pro ($55,000 + $900 perception head + $4,299 Foundry GX1 = $60,199)
  const fullRes = await handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions' },
      body: JSON.stringify({
        paymentPlan: 'full',
        robotBuild: { id: 'rp1-pro', paint: 'Pearl', trim: 'Forest', head: 'perception', hands: 'rphand', brain: 'foundry', callsign: 'MIT-01' },
      }),
    }),
    env,
    fetchImpl,
    nowMs: Date.parse('2027-01-15T12:00:00-05:00'),
  });
  assert.equal(fullRes.status, 200);
  assert.equal(capturedBody.get('line_items[0][price_data][unit_amount]'), '6019900');
  assert.equal(capturedBody.get('line_items[0][quantity]'), '1');
  assert.ok(capturedBody.get('line_items[0][price_data][product_data][name]').includes('MIT-01'));

  // 3) Rejects non-commercial concept robots on live checkout
  assert.throws(() => resolveRoboticsOrderFromBuild({ id: 'rover' }, 'full', 'live'));

  // 4) Institutional PO / Wire quotation persists to D1 orders & customers
  const poRes = await handleCreateRoboticsInquiry({
    request: new Request('https://shop.steadwell.solutions/api/robotics/inquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Dr. Maya Lin',
        email: 'mlin@csail.mit.edu',
        organization: 'MIT Embodied AI Lab',
        targetDate: 'ICRA May 2027',
        notes: 'Consolidated DAP door freight',
        robotBuild: { id: 'rp1', qty: 2, proQty: 1 },
      }),
    }),
    env,
  });
  assert.equal(poRes.status, 200);
  const poData = await poRes.json();
  assert.equal(poData.ok, true);
  assert.equal(poData.persisted, true);
  // 1x RP1 ($45,000) + 1x RP1 Pro ($55,000) = $100,000 gross -> -4% ($4,000) = $96,000 -> 9600000 cents
  assert.equal(poData.configuredTotalCents, 9600000);
  assert.ok(poData.orderNumber.startsWith('SW-RP-'));
});

test('Steadwell Sight custom lenses price server-side, bundle into one package, persist agent JSON, and keep Rx private from Stripe metadata', async () => {
  const db = createMockDb();
  let capturedBody = null;
  const fetchImpl = async (url, init) => {
    assert.equal(url, 'https://api.stripe.com/v1/checkout/sessions');
    capturedBody = new URLSearchParams(init.body);
    return new Response(
      JSON.stringify({ id: 'cs_live_sight_lens', url: 'https://checkout.stripe.com/c/pay/cs_live_sight_lens' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_live_mock_key',
    STRIPE_WEBHOOK_SECRET: 'whsec_lens_test',
    SITE_URL: 'https://shop.steadwell.solutions',
  };

  const res = await handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions' },
      body: JSON.stringify({
        build: {
          main: 'sight',
          brain: 'smol',
          extras: [],
          sightLens: {
            usage: 'distance',
            rxMode: 'manual',
            birthYear: '1988',
            gender: 'Male',
            od: { sph: '-0.25', cyl: '+0.75', axis: '2', add: 'None' },
            os: { sph: '-0.50', cyl: 'None', axis: 'None', add: 'None' },
            pd: '63',
            prism: true,
            prismOd: { v: '0.75', baseV: 'Up', h: '0.75', baseH: 'In' },
            packageId: 'bronze',
            addonId: 'clear',
            totalCents: 100, // tampered client price must be ignored!
          },
        },
      }),
    }),
    env,
    fetchImpl,
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  // Sight $499 + Bronze ($29) + Prism ($19) = $547 subtotal + $49 flat US shipping = $596
  assert.equal(data.shippingCents, 4900);
  assert.equal(data.totalCents, 59600);
  assert.equal(capturedBody.get('line_items[0][price]'), 'price_1UYF1vEXI0uHuSUFAifG5QmY');
  assert.equal(capturedBody.get('line_items[1][price_data][unit_amount]'), '4800');
  assert.ok(capturedBody.get('line_items[1][price_data][product_data][name]').includes('Bronze 1.50'));
  assert.ok(capturedBody.get('metadata[sight_lens]').includes('Distance'));
  // Privacy: birth year and raw Rx diopters must NOT leak into Stripe metadata
  const rawStripeForm = capturedBody.toString();
  assert.ok(!rawStripeForm.includes('1988'));
  assert.ok(!rawStripeForm.includes('-0.25'));

  // Persisted D1 order contains full structured agent payload
  const stored = db.orders.get(data.orderId);
  const persistedBuild = JSON.parse(stored.build_json);
  assert.equal(persistedBuild.opticalAgentOrder.partner, 'smartbuyglasses.com');
  assert.equal(persistedBuild.opticalAgentOrder.prescription.od.axis, '2');
  assert.equal(persistedBuild.opticalAgentOrder.prescription.prism.od.baseH, 'In');
  assert.equal(persistedBuild.opticalAgentOrder.totalCents, 4800);

  // Webhook logs automatic optical_lens_queued event for autonomous fulfillment agent
  const webhookPayload = JSON.stringify({
    id: 'evt_sight_lens_paid',
    type: 'checkout.session.completed',
    livemode: true,
    data: {
      object: {
        id: 'cs_live_sight_lens',
        status: 'complete',
        payment_status: 'paid',
        payment_intent: 'pi_lens_1',
        amount_total: 63200,
        total_details: { amount_shipping: 4900, amount_tax: 3600, amount_discount: 0 },
        customer_details: { email: 'member@steadwell.org', name: 'Alex Optical', phone: '+15550001234' },
        shipping_details: { name: 'Alex Optical', address: { line1: '100 Main St', city: 'Boston', state: 'MA', postal_code: '02108', country: 'US' } },
        metadata: { order_id: data.orderId },
      },
    },
  });
  const ts = 1798175000;
  const sig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(ts), webhookPayload);
  const whRes = await handleStripeWebhook({
    request: new Request('https://shop.steadwell.solutions/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${ts},v1=${sig}` },
      body: webhookPayload,
    }),
    env,
    nowSeconds: ts,
  });
  assert.equal(whRes.status, 200);
  const queuedEvent = db.orderEvents.find((e) => e.order_id === data.orderId && e.event_type === 'optical_lens_queued');
  assert.ok(queuedEvent, 'Expected optical_lens_queued audit event');
  assert.equal(queuedEvent.actor, 'optical_agent');

  // Public receipt returns non-sensitive sightLensSummary (no raw Rx values)
  const ordRes = await handleGetOrder({
    request: new Request('https://shop.steadwell.solutions/api/order?session_id=cs_live_sight_lens'),
    env,
    fetchImpl,
  });
  assert.equal(ordRes.status, 200);
  const ordData = await ordRes.json();
  assert.equal(ordData.order.sightLensSummary.totalCents, 4800);
  assert.equal(ordData.order.sightLensSummary.singlePackage, true);
  assert.ok(!JSON.stringify(ordData).includes('1988'));
});

test('Steadwell Access ($6.99/mo & $69.99/yr) creates valid Stripe subscription Checkout sessions and preserves shipping/webhook activation', async () => {
  const db = createMockDb();
  let capturedBody = null;
  const fetchImpl = async (url, init) => {
    assert.equal(url, 'https://api.stripe.com/v1/checkout/sessions');
    capturedBody = new URLSearchParams(init.body);
    return new Response(
      JSON.stringify({ id: 'cs_live_access_mix', url: 'https://checkout.stripe.com/c/pay/cs_live_access_mix' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_live_mock_key',
    STRIPE_WEBHOOK_SECRET: 'whsec_access_test',
    SITE_URL: 'https://shop.steadwell.solutions',
  };

  // 1) Sight ($499) + Steadwell Access Monthly ($6.99/mo) -> mode=subscription, $49 shipping as one-time line item
  const mixRes = await handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions' },
      body: JSON.stringify({
        build: { main: 'sight', brain: 'access', accessPlan: 'monthly', extras: [] },
      }),
    }),
    env,
    fetchImpl,
  });
  assert.equal(mixRes.status, 200);
  const mixData = await mixRes.json();
  assert.equal(mixData.shippingCents, 4900);
  assert.equal(mixData.totalCents, 55499); // $499 + $6.99 + $49 shipping
  assert.equal(capturedBody.get('mode'), 'subscription');
  assert.equal(capturedBody.get('customer_creation'), null); // Forbidden in subscription mode
  assert.equal(capturedBody.get('payment_intent_data[metadata][order_id]'), null); // Forbidden in subscription mode
  assert.equal(capturedBody.get('shipping_options[0][shipping_rate_data][type]'), null); // Forbidden in subscription mode
  assert.equal(capturedBody.get('subscription_data[metadata][access_plan]'), 'monthly');
  assert.equal(capturedBody.get('line_items[0][price]'), 'price_1UYF1vEXI0uHuSUFAifG5QmY');
  assert.equal(capturedBody.get('line_items[1][price_data][unit_amount]'), '699');
  assert.equal(capturedBody.get('line_items[1][price_data][recurring][interval]'), 'month');
  assert.equal(capturedBody.get('line_items[2][price_data][unit_amount]'), '4900'); // One-time flat US shipping
  assert.equal(capturedBody.get('line_items[2][price_data][recurring][interval]'), null);

  // Webhook confirms subscription & preserves D1 shipping_cents (4900)
  const whPayload = JSON.stringify({
    id: 'evt_access_paid',
    type: 'checkout.session.completed',
    livemode: true,
    data: {
      object: {
        id: 'cs_live_access_mix',
        mode: 'subscription',
        status: 'complete',
        payment_status: 'paid',
        subscription: 'sub_live_access_1',
        amount_total: 59000,
        total_details: { amount_shipping: 0, amount_tax: 3501, amount_discount: 0 },
        customer_details: { email: 'cloud@steadwell.org', name: 'Sam Cloud' },
        metadata: { order_id: mixData.orderId },
      },
    },
  });
  const ts = 1798180000;
  const sig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(ts), whPayload);
  const whRes = await handleStripeWebhook({
    request: new Request('https://shop.steadwell.solutions/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${ts},v1=${sig}` },
      body: whPayload,
    }),
    env,
    nowSeconds: ts,
  });
  assert.equal(whRes.status, 200);
  assert.equal(db.orders.get(mixData.orderId).shipping_cents, 4900);
  const cloudEvent = db.orderEvents.find((e) => e.order_id === mixData.orderId && e.event_type === 'access_subscription_activated');
  assert.ok(cloudEvent, 'Expected access_subscription_activated audit event');

  // 2) Sound Pocket ($249) + Steadwell Access Yearly ($69.99/yr) -> physical subtotal is $249, so $0 shipping!
  const soundRes = await handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions' },
      body: JSON.stringify({
        build: { main: 'sound', brain: 'access', accessPlan: 'yearly', extras: [] },
      }),
    }),
    env,
    fetchImpl,
  });
  assert.equal(soundRes.status, 200);
  const soundData = await soundRes.json();
  assert.equal(soundData.shippingCents, 0);
  assert.equal(soundData.totalCents, 31899); // $249 + $69.99
  assert.equal(capturedBody.get('line_items[0][price_data][unit_amount]'), '24900');
  assert.equal(capturedBody.get('line_items[1][price_data][unit_amount]'), '6999');
  assert.equal(capturedBody.get('line_items[1][price_data][recurring][interval]'), 'year');
  assert.equal(capturedBody.get('line_items[2][price_data][unit_amount]'), null); // No shipping line item!
});

test('Transactional email templates render HTML & plain text and support Cloudflare Email Sending binding', async () => {
  const previews = listEmailTemplatePreviews();
  assert.equal(previews.length, 8);
  for (const tpl of previews) {
    assert.ok(tpl.subject.length > 10);
    assert.ok(tpl.html.includes('Steadwell'));
    assert.ok(tpl.text.length > 40);
  }
  const rxSendLater = renderEmailTemplate('sight_lens_concierge', { rxMode: 'send_later', orderNumber: 'SW-2026-RX1' });
  assert.ok(rxSendLater.subject.includes('Reply with your prescription'));
  assert.ok(rxSendLater.html.includes('Send later'));

  // Dry-run when no email provider is bound
  const dry = await sendSteadwellEmail({ env: {}, to: 'member@example.com', templateId: 'access_welcome' });
  assert.equal(dry.sent, false);
  assert.equal(dry.provider, 'none');

  // Cloudflare Email Sending Workers binding shape
  let sentPayload = null;
  const cf = await sendSteadwellEmail({
    env: { EMAIL: { async send(msg) { sentPayload = msg; return { messageId: 'cf-msg-1' }; } } },
    to: 'member@example.com',
    templateId: 'order_confirmation',
  });
  assert.equal(cf.sent, true);
  assert.equal(cf.provider, 'cloudflare_email_sending');
  assert.equal(sentPayload.to, 'member@example.com');
  assert.equal(sentPayload.from.email, 'no-reply@steadwell.solutions');
  assert.ok(sentPayload.html && sentPayload.text);
});

test('HeartBadge Connect pairs members, auto-links orders, isolates member data, and supports claiming, notes, Rx upload, and cancel requests', async () => {
  const db = createMockDb();
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_live_mock_key',
    HEARTBADGE_RP_KEY: 'rp_live_mock_key',
    HEARTBADGE_SESSION_SECRET: 'test-session-secret-hb-shop-v3',
    ADMIN_HEARTBADGE_USERS: 'tank',
    SITE_URL: 'https://shop.steadwell.solutions',
  };

  // 1) Simulate HeartBadge QR poll approval returning member 'alice'
  const hbFetch = async (url) => {
    if (String(url).includes('/api/rp/heartcode/pair/poll')) {
      return new Response(JSON.stringify({
        ok: true,
        state: 'redeemed',
        session: {
          sessionToken: 'hcs_live_alice',
          memberRef: 'mr_alice1234567890abcdef12345678',
          displayId: 'alice',
          badgeTier: 'full',
          founder: false,
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true, valid: true }), { status: 200 });
  };

  const pollRes = await handleHeartBadgeRequest({
    request: new Request('https://shop.steadwell.solutions/api/heartbadge/pair/poll?claimId=c1&fingerprint=fp1&code=2345-6789'),
    env,
    subPath: 'pair/poll',
    fetchImpl: hbFetch,
  });
  assert.equal(pollRes.status, 200);
  const pollData = await pollRes.json();
  assert.equal(pollData.session.displayId, 'alice');
  assert.equal(pollData.session.isAdmin, false);
  const aliceCookie = pollRes.headers.get('set-cookie').split(';')[0];

  // 2) Checkout as Alice with Sight + Send-later custom lenses -> auto-linked to Alice's HeartBadge!
  const stripeFetch = async () => new Response(JSON.stringify({ id: 'cs_live_alice1', url: 'https://checkout.stripe.com/pay/alice1' }), { status: 200 });
  const coRes = await handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions', Cookie: aliceCookie },
      body: JSON.stringify({
        build: {
          main: 'sight',
          brain: 'access',
          accessPlan: 'monthly',
          extras: [],
          sightLens: { usage: 'distance', rxMode: 'send_later', packageId: 'gold', addonId: 'clear' },
        },
      }),
    }),
    env,
    fetchImpl: stripeFetch,
  });
  assert.equal(coRes.status, 200);
  const coData = await coRes.json();

  // 3) Alice lists her orders -> sees Sight + Send-later lens status + Steadwell Access
  const listRes = await handleListMemberOrders({
    request: new Request('https://shop.steadwell.solutions/api/member/orders', { headers: { Cookie: aliceCookie } }),
    env,
  });
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  assert.equal(listData.orders.length, 1);
  assert.equal(listData.orders[0].orderNumber, coData.orderNumber);
  assert.equal(listData.orders[0].sightLensSummary.needsRx, true);
  assert.equal(listData.orders[0].accessSummary.planId, 'monthly');

  // 4) Another HeartBadge member (bob) sees ZERO of Alice's orders & cannot edit Alice's order
  const [, bobCookieRaw] = await mintHeartCodeSessionCookie(new Request('https://shop.steadwell.solutions/'), env, {
    sessionToken: 'hcs_bob',
    memberRef: 'mr_bob0000000000000000000000000000',
    displayId: 'bob',
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const bobCookie = bobCookieRaw.split(';')[0];
  const bobList = await (await handleListMemberOrders({
    request: new Request('https://shop.steadwell.solutions/api/member/orders', { headers: { Cookie: bobCookie } }),
    env,
  })).json();
  assert.equal(bobList.orders.length, 0);
  const bobEdit = await handleUpdateMemberOrder({
    request: new Request(`https://shop.steadwell.solutions/api/member/orders/${coData.orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ note: 'hijack attempt' }),
    }),
    env,
    orderId: coData.orderId,
  });
  assert.equal(bobEdit.status, 404);

  // 5) Alice adds a delivery note, uploads her Sight prescription, and requests hold/cancel
  const patchRes = await handleUpdateMemberOrder({
    request: new Request(`https://shop.steadwell.solutions/api/member/orders/${coData.orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({
        note: 'Leave with building concierge',
        rxFile: { name: 'alice-rx.jpg', type: 'image/jpeg', size: 12000, dataUrl: 'data:image/jpeg;base64,AAAA' },
        action: 'request_cancel',
        reason: 'Switching frame size',
      }),
    }),
    env,
    orderId: coData.orderId,
  });
  assert.equal(patchRes.status, 200);
  const patchData = await patchRes.json();
  assert.equal(patchData.order.sightLensSummary.needsRx, false);
  assert.equal(patchData.order.sightLensSummary.rxFileName, 'alice-rx.jpg');
  assert.equal(patchData.order.cancelRequested, true);

  // 6) Guest order claimed by Alice via orderNumber + email; Bob gets 409 Conflict
  const guestOrder = db.orders.get(coData.orderId);
  const guestId = 'guest-ord-1';
  db.orders.set(guestId, {
    ...guestOrder,
    id: guestId,
    order_number: 'SW-2026-GUEST01',
    customer_email: 'alice@example.com',
    heartbadge_member_ref: null,
    heartbadge_handle: null,
    build_json: JSON.stringify({ main: 'sound', brain: 'smol', extras: [] }),
  });
  const claimRes = await handleClaimMemberOrder({
    request: new Request('https://shop.steadwell.solutions/api/member/orders/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({ orderNumber: 'SW-2026-GUEST01', email: 'alice@example.com' }),
    }),
    env,
  });
  assert.equal(claimRes.status, 200);
  const bobClaim = await handleClaimMemberOrder({
    request: new Request('https://shop.steadwell.solutions/api/member/orders/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ orderNumber: 'SW-2026-GUEST01', email: 'alice@example.com' }),
    }),
    env,
  });
  assert.equal(bobClaim.status, 409);

  // 7) Once shipped, self-service edits return 409 Conflict
  db.orders.get(coData.orderId).fulfillment_status = 'shipped';
  const afterShip = await handleUpdateMemberOrder({
    request: new Request(`https://shop.steadwell.solutions/api/member/orders/${coData.orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({ note: 'too late' }),
    }),
    env,
    orderId: coData.orderId,
  });
  assert.equal(afterShip.status, 409);
});

test('Admin overview, orders projection, and fulfillment patch handle optical Rx, robotics PO, HeartBadge actor, and tracking email', async () => {
  const db = createMockDb();
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_live_test_placeholder',
    STRIPE_WEBHOOK_SECRET: 'whsec_test_placeholder',
    HEARTBADGE_SESSION_SECRET: 'admin-unit-test-secret-32chars-ok',
    ADMIN_HEARTBADGE_USERS: 'tank,mr_admin_tank',
  };
  const baseUrl = 'https://shop.steadwell.solutions/api/admin/overview';
  const [, tankCookie] = await mintHeartCodeSessionCookie(new Request(baseUrl), env, {
    sessionToken: 'hcs_admin_test',
    memberRef: 'mr_admin_tank',
    displayId: 'HB-F-000000016-IND-ST-I',
    badgeTier: 'full',
    founder: false,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const cookie = tankCookie.split(';')[0];

  db.orders.set('ord-opt', {
    id: 'ord-opt',
    order_number: 'SW-2026-OPT01',
    status: 'paid',
    fulfillment_status: 'unfulfilled',
    stripe_mode: 'live',
    customer_email: 'buyer@example.com',
    customer_name: 'Jordan Buyer',
    items_json: JSON.stringify([{ key: 'sight', name: 'Steadwell Sight', quantity: 1, unitAmountCents: 49900 }, { key: 'sight-lens', name: 'Cut Lenses', quantity: 1, unitAmountCents: 9800 }]),
    later_items_json: '[]',
    build_json: JSON.stringify({ sightLens: { rxMode: 'send_later' }, accessSubscription: { planId: 'monthly', interval: 'month', label: 'Monthly · $6.99/mo' }, heartbadge: { handle: 'HB-L-000000022-IND-ST-I' } }),
    subtotal_cents: 59700,
    discount_cents: 0,
    shipping_cents: 4900,
    tax_cents: 4000,
    total_cents: 68600,
    amount_refunded_cents: 0,
    created_at: '2026-12-25T12:00:00Z',
  });
  db.orders.set('ord-po', {
    id: 'ord-po',
    order_number: 'SW-RP-2026-PO01',
    status: 'po_requested',
    fulfillment_status: 'unfulfilled',
    stripe_mode: 'live',
    customer_email: 'lab@uni.edu',
    customer_name: 'Robotics Lab',
    items_json: JSON.stringify([{ key: 'rp1-pro', name: 'RP1 Pro', quantity: 2, unitAmountCents: 5500000 }]),
    later_items_json: '[]',
    build_json: JSON.stringify({ kind: 'robotics', paymentPlan: 'po', configuredTotalCents: 11000000, balanceDueCents: 11000000 }),
    subtotal_cents: 11000000,
    discount_cents: 0,
    shipping_cents: 0,
    tax_cents: 0,
    total_cents: 11000000,
    amount_refunded_cents: 0,
    created_at: '2026-12-25T12:05:00Z',
  });

  const ovRes = await handleAdminOverview({ request: new Request(baseUrl, { headers: { Cookie: cookie } }), env });
  assert.equal(ovRes.status, 200);
  const ov = await ovRes.json();
  assert.equal(ov.summary.paidOrders, 1);
  assert.equal(ov.summary.poRequestedOrders, 1);
  assert.equal(ov.summary.rxAwaitingOrders, 1);
  assert.equal(ov.summary.opticalOrders, 1);
  assert.equal(ov.summary.roboticsOrders, 1);
  assert.equal(ov.summary.accessOrders, 1);
  assert.equal(ov.summary.shippingCents, 4900);
  assert.equal(ov.readiness.heartbadge.sessionSecretConfigured, true);
  assert.equal(ov.readiness.email.configured, false);

  const listRes = await handleAdminOrders({ request: new Request('https://shop.steadwell.solutions/api/admin/orders', { headers: { Cookie: cookie } }), env });
  assert.equal(listRes.status, 200);
  const list = await listRes.json();
  assert.equal(list.orders.length, 2);
  const opt = list.orders.find((o) => o.id === 'ord-opt');
  assert.equal('build_json' in opt, false);
  assert.equal(opt.meta.hasSightLens, true);
  assert.equal(opt.meta.rxMode, 'send_later');
  assert.equal(opt.meta.hasAccess, true);
  assert.equal(opt.meta.heartbadgeHandle, 'HB-L-000000022-IND-ST-I');

  const patchRes = await handleAdminOrderPatch({
    request: new Request('https://shop.steadwell.solutions/api/admin/orders/ord-opt', {
      method: 'PATCH',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fulfillmentStatus: 'shipped',
        trackingCarrier: 'UPS',
        trackingNumber: '1Z999AA101',
        trackingUrl: 'https://www.ups.com/track?tracknum=1Z999AA101',
        sendTrackingEmail: true,
      }),
    }),
    env,
    params: { id: 'ord-opt' },
  });
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  assert.equal(patched.order.fulfillment_status, 'shipped');
  assert.equal(patched.emailResult.sent, false);
  assert.equal(patched.events.some((e) => e.actor === 'hb:HB-F-000000016-IND-ST-I'), true);
  assert.equal(patched.events.some((e) => e.event_type === 'shipping_email_skipped'), true);
});

test('Trellis order threads, shipping edits, no-reply emails, visibility boundaries, and CoRA member context work end to end', async () => {
  const db = createMockDb();
  const env = {
    DB: db,
    RESEND_API_KEY: 're_test_key_placeholder',
    HEARTBADGE_SESSION_SECRET: 'trellis-unit-test-secret-32chars-ok',
    ADMIN_HEARTBADGE_USERS: 'tank,mr_admin_tank',
    SITE_URL: 'https://shop.steadwell.solutions',
  };
  const origin = 'https://shop.steadwell.solutions';
  const mintCookie = async (memberRef, displayId) => {
    const [, raw] = await mintHeartCodeSessionCookie(new Request(origin), env, {
      sessionToken: `hcs_${memberRef}`,
      memberRef,
      displayId,
      badgeTier: 'full',
      founder: false,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    return raw.split(';')[0];
  };
  const aliceCookie = await mintCookie('mr_alice', 'HB-F-000000101-IND-ST-I');
  const bobCookie = await mintCookie('mr_bob', 'HB-F-000000202-IND-ST-I');
  const adminCookie = await mintCookie('mr_admin_tank', 'HB-F-000000016-IND-ST-I');

  db.orders.set('ord-alice', {
    id: 'ord-alice',
    order_number: 'SW-2026-ALICE9',
    status: 'paid',
    fulfillment_status: 'unfulfilled',
    stripe_mode: 'live',
    stripe_session_id: 'cs_live_secret_session',
    stripe_payment_intent_id: 'pi_live_secret_intent',
    customer_email: 'alice@example.com',
    customer_name: 'Alice Buyer',
    customer_phone: '512-555-0100',
    shipping_name: 'Alice Buyer',
    shipping_address_json: JSON.stringify({ line1: '100 Main St', city: 'Austin', state: 'TX', postal_code: '78701', country: 'US' }),
    shipping_country: 'US',
    heartbadge_member_ref: 'mr_alice',
    heartbadge_handle: 'HB-F-000000101-IND-ST-I',
    items_json: JSON.stringify([{ key: 'sight', name: 'Steadwell Sight', quantity: 1, unitAmountCents: 49900 }]),
    later_items_json: '[]',
    build_json: JSON.stringify({ sightLens: { rxMode: 'send_later', rxFile: { name: 'rx.png', dataUrl: 'data:image/png;base64,SECRETRAW' } }, heartbadge: { memberRef: 'mr_alice', handle: 'HB-F-000000101-IND-ST-I' } }),
    purpose: '',
    purpose_note: '',
    subtotal_cents: 49900,
    discount_cents: 0,
    shipping_cents: 4900,
    tax_cents: 4000,
    total_cents: 58800,
    amount_refunded_cents: 0,
    internal_notes: 'SECRET_INTERNAL_BENCH_NOTE',
    created_at: '2026-12-25T13:00:00Z',
  });

  // 1) Alice updates shipping details prior to dispatch
  const shipRes = await handleUpdateMemberOrder({
    request: new Request(`${origin}/api/member/orders/ord-alice`, {
      method: 'PATCH',
      headers: { Cookie: aliceCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shippingName: 'Alice B.',
        customerPhone: '512-555-0199',
        shippingAddress: { line1: '200 Congress Ave', line2: 'Apt 9C', city: 'Austin', state: 'TX', postal_code: '78701', country: 'US' },
      }),
    }),
    env,
    orderId: 'ord-alice',
  });
  assert.equal(shipRes.status, 200);
  const shipJson = await shipRes.json();
  assert.equal(shipJson.order.shippingAddress.line1, '200 Congress Ave');
  assert.equal(shipJson.order.openLoop.awaiting, 'steadwell');

  // 2) Alice sends a threaded order message -> chained sha256 provenance
  const msgRes = await handleMemberOrderMessagesPost({
    request: new Request(`${origin}/api/member/orders/ord-alice/messages`, {
      method: 'POST',
      headers: { Cookie: aliceCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'shipping', subject: 'Buzz code', body: 'Gate code is 4412.' }),
    }),
    env,
    orderId: 'ord-alice',
  });
  assert.equal(msgRes.status, 201);
  const msgJson = await msgRes.json();
  assert.ok(msgJson.message.contentHash.startsWith('sha256:'));
  assert.ok(msgJson.message.prevHash.startsWith('sha256:'));

  // 3) Cross-member isolation: Bob cannot read or post to Alice's thread
  const bobGet = await handleMemberOrderMessagesGet({
    request: new Request(`${origin}/api/member/orders/ord-alice/messages`, { headers: { Cookie: bobCookie } }),
    env,
    orderId: 'ord-alice',
  });
  assert.equal(bobGet.status, 404);
  const bobPost = await handleMemberOrderMessagesPost({
    request: new Request(`${origin}/api/member/orders/ord-alice/messages`, {
      method: 'POST',
      headers: { Cookie: bobCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'shipping', body: 'hijack attempt' }),
    }),
    env,
    orderId: 'ord-alice',
  });
  assert.equal(bobPost.status, 404);

  // 4) Admin sends shared email from no-reply@steadwell.solutions via Resend
  let sentResend = null;
  const mockFetch = async (url, init) => {
    sentResend = { url, body: JSON.parse(init.body) };
    return new Response(JSON.stringify({ id: 're_msg_123' }), { status: 200 });
  };
  const adminSend = await handleAdminOrderMessagesPost({
    request: new Request(`${origin}/api/admin/orders/ord-alice/messages`, {
      method: 'POST',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visibility: 'shared',
        sendEmail: true,
        includeShipping: true,
        topic: 'shipping',
        loopStatus: 'open_they_owe',
        subject: 'Address confirmed — need Rx',
        body: 'Got your Apt 9C update and gate code. Please confirm your Rx upload.',
      }),
    }),
    env,
    orderId: 'ord-alice',
    fetchImpl: mockFetch,
  });
  assert.equal(adminSend.status, 201);
  const adminSendJson = await adminSend.json();
  assert.equal(adminSendJson.emailResult.sent, true);
  assert.equal(sentResend.url, 'https://api.resend.com/emails');
  assert.equal(sentResend.body.from, 'Steadwell Solutions <no-reply@steadwell.solutions>');
  assert.equal(sentResend.body.to[0], 'alice@example.com');

  // 5) Admin logs internal-only note (must stay hidden from member & CoRA!)
  const internalRes = await handleAdminOrderMessagesPost({
    request: new Request(`${origin}/api/admin/orders/ord-alice/messages`, {
      method: 'POST',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'internal', topic: 'optical_rx', body: 'PRIVATE_VENDOR_NOTE_XYZ' }),
    }),
    env,
    orderId: 'ord-alice',
  });
  assert.equal(internalRes.status, 201);

  // 6) Admin Messages inbox sees Alice's thread
  const inboxRes = await handleAdminMessages({
    request: new Request(`${origin}/api/admin/messages`, { headers: { Cookie: adminCookie } }),
    env,
  });
  assert.equal(inboxRes.status, 200);
  const inboxJson = await inboxRes.json();
  assert.equal(inboxJson.counts.awaitingMember, 1);

  // 7) CoRA member context is strictly scoped & redacted
  const coraRes = await handleGetCoraMemberContext({
    request: new Request(`${origin}/api/member/cora-context`, { headers: { Cookie: aliceCookie } }),
    env,
  });
  assert.equal(coraRes.status, 200);
  const coraText = await coraRes.text();
  assert.equal(coraText.includes('PRIVATE_VENDOR_NOTE_XYZ'), false);
  assert.equal(coraText.includes('SECRET_INTERNAL_BENCH_NOTE'), false);
  assert.equal(coraText.includes('SECRETRAW'), false);
  assert.equal(coraText.includes('cs_live_secret_session'), false);
  assert.equal(coraText.includes('pi_live_secret_intent'), false);
  const cora = JSON.parse(coraText).context;
  assert.equal(cora.schema, 'steadwell.cora.shop_context.v1');
  assert.equal(cora.audience, 'member');
  assert.equal(cora.member.memberRef, 'mr_alice');
  assert.equal(cora.metrics.matterCount, 1);
  assert.equal(cora.matters[0].threadSummary.sharedMessageCount, 3);
  assert.ok(cora.matters[0].threadSummary.headHash.startsWith('sha256:'));

  // Bob's CoRA context contains zero of Alice's orders
  const bobCoraRes = await handleGetCoraMemberContext({
    request: new Request(`${origin}/api/member/cora-context`, { headers: { Cookie: bobCookie } }),
    env,
  });
  const bobCora = (await bobCoraRes.json()).context;
  assert.equal(bobCora.metrics.matterCount, 0);
});

test('Shipping address capture, normalization, webhook preservation, and shipped lock work for both admin and member', async () => {
  // 1) extractSessionDetails falls back to customer_details.address and captures shipping.phone
  const details = extractSessionDetails({
    mode: 'subscription',
    customer_details: {
      email: 'wallet@example.com',
      name: 'Sam Wallet',
      address: { line1: '500 Oak St', city: 'Denver', state: 'CO', postal_code: '80202', country: 'US' },
    },
    shipping_details: { phone: '303-555-0144' },
  });
  assert.equal(details.shippingName, 'Sam Wallet');
  assert.equal(details.customerPhone, '303-555-0144');
  assert.equal(JSON.parse(details.shippingAddressJson).city, 'Denver');

  // 2) sanitizeShippingAddress uppercases US state/postal & inspectShippingAddress / label JSON
  const cleanAddr = sanitizeShippingAddress({ line1: ' 12  Elm Rd ', city: 'Austin', state: 'tx', postal_code: '78701 ', country: 'us' });
  assert.deepEqual(cleanAddr, { line1: '12 Elm Rd', city: 'Austin', state: 'TX', postal_code: '78701', country: 'US' });
  assert.equal(inspectShippingAddress(cleanAddr, 'Sam', '512-555-0100').complete, true);
  assert.equal(inspectShippingAddress({ line1: '12 Elm Rd' }, '', '').complete, false);
  const label = buildShippingLabelPayload({ order_number: 'SW-2026-LBL1', shipping_name: 'Sam', customer_phone: '512-555-0100', customer_email: 'sam@example.com', items: [{ sku: 'steadwell-sight', name: 'Sight', quantity: 1 }] }, cleanAddr);
  assert.equal(label.to_address.zip, '78701');
  assert.equal(label.to_address.state, 'TX');

  // 3) Admin can edit shipping address before shipped, gets 409 after shipped (tracking still editable)
  const db = createMockDb();
  const env = { DB: db, HEARTBADGE_SESSION_SECRET: 'ship-lock-test-secret-32chars-ok', ADMIN_HEARTBADGE_USERS: 'tank,mr_admin_tank' };
  const origin = 'https://shop.steadwell.solutions';
  const [, rawCookie] = await mintHeartCodeSessionCookie(new Request(origin), env, {
    sessionToken: 'hcs_admin_ship',
    memberRef: 'mr_admin_tank',
    displayId: 'HB-F-000000016-IND-ST-I',
    badgeTier: 'full',
    founder: false,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const adminCookie = rawCookie.split(';')[0];

  db.orders.set('ord-ship', {
    id: 'ord-ship',
    order_number: 'SW-2026-SHIP1',
    status: 'paid',
    fulfillment_status: 'unfulfilled',
    stripe_mode: 'live',
    stripe_session_id: 'cs_live_ship_1',
    customer_email: 'sam@example.com',
    customer_name: 'Sam',
    shipping_name: 'Sam',
    customer_phone: '512-555-0100',
    shipping_address_json: JSON.stringify(cleanAddr),
    shipping_country: 'US',
    items_json: JSON.stringify([{ key: 'sound', name: 'Sound Pocket', quantity: 1, unitAmountCents: 29900, shippable: true }]),
    later_items_json: '[]',
    build_json: '{}',
    subtotal_cents: 29900,
    discount_cents: 0,
    shipping_cents: 0,
    tax_cents: 2000,
    total_cents: 31900,
    amount_refunded_cents: 0,
    created_at: '2026-12-25T14:00:00Z',
  });

  // Update address while unfulfilled + mark shipped in same request -> succeeds
  const preShip = await handleAdminOrderPatch({
    request: new Request(`${origin}/api/admin/orders/ord-ship`, {
      method: 'PATCH',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fulfillmentStatus: 'shipped',
        shippingAddress: { line1: '77 Final Ave', city: 'Austin', state: 'TX', postal_code: '78702', country: 'US' },
        trackingCarrier: 'UPS',
        trackingNumber: '1Z001',
      }),
    }),
    env,
    params: { id: 'ord-ship' },
  });
  assert.equal(preShip.status, 200);
  const preShipJson = await preShip.json();
  assert.equal(preShipJson.order.shippingAddress.line1, '77 Final Ave');
  assert.equal(preShipJson.order.shippingEditable, false);

  // Attempting to edit address AFTER marked shipped -> 409 Conflict
  const postShipAddr = await handleAdminOrderPatch({
    request: new Request(`${origin}/api/admin/orders/ord-ship`, {
      method: 'PATCH',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shippingAddress: { line1: '99 Wrong Ave', city: 'Austin', state: 'TX', postal_code: '78703', country: 'US' },
      }),
    }),
    env,
    params: { id: 'ord-ship' },
  });
  assert.equal(postShipAddr.status, 409);

  // Tracking number can still be updated post-shipment
  const postShipTrack = await handleAdminOrderPatch({
    request: new Request(`${origin}/api/admin/orders/ord-ship`, {
      method: 'PATCH',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackingNumber: '1Z002-CORRECTED' }),
    }),
    env,
    params: { id: 'ord-ship' },
  });
  assert.equal(postShipTrack.status, 200);
  assert.equal((await postShipTrack.json()).order.tracking_number, '1Z002-CORRECTED');

  // Webhook retry does NOT overwrite the edited address
  const whPayload = JSON.stringify({
    id: 'evt_retry_ship_1',
    type: 'checkout.session.async_payment_succeeded',
    livemode: true,
    data: {
      object: {
        id: 'cs_live_ship_1',
        payment_status: 'paid',
        mode: 'payment',
        customer_details: { email: 'sam@example.com', name: 'Sam' },
        shipping_details: { name: 'Sam Old', address: { line1: '12 Old St', city: 'Austin', state: 'TX', postal_code: '78701', country: 'US' } },
        total_details: { amount_shipping: 0, amount_tax: 2000, amount_discount: 0 },
        amount_total: 31900,
      },
    },
  });
  const ts = Math.floor(Date.now() / 1000);
  const sig = await computeStripeSignature('whsec_test_ship', ts, whPayload);
  const whRes = await handleStripeWebhook({
    request: new Request(`${origin}/api/stripe/webhook`, {
      method: 'POST',
      headers: { 'stripe-signature': `t=${ts},v1=${sig}` },
      body: whPayload,
    }),
    env: { ...env, STRIPE_WEBHOOK_SECRET: 'whsec_test_ship' },
    nowSeconds: ts,
  });
  assert.equal(whRes.status, 200);
  assert.equal(JSON.parse(db.orders.get('ord-ship').shipping_address_json).line1, '77 Final Ave');
});

test('Light address verification validates format + US ZIP/city/state without sending street PII', async () => {
  const badState = validateShippingAddressFormat({ line1: '83 Finlay Rd', city: 'Orleans', state: 'XX', postal_code: '02653', country: 'US' }, 'Frank');
  assert.equal(badState.ok, false);
  const badZip = validateShippingAddressFormat({ line1: '83 Finlay Rd', city: 'Orleans', state: 'MA', postal_code: '123', country: 'US' }, 'Frank');
  assert.equal(badZip.ok, false);
  const poBox = validateShippingAddressFormat({ line1: 'PO Box 44', city: 'Orleans', state: 'MA', postal_code: '02653', country: 'US' }, 'Frank');
  assert.equal(poBox.ok, true);
  assert.ok(poBox.warnings.some((w) => /PO Box/i.test(w)));

  let requestedUrl = '';
  const mockZipFetch = async (url) => {
    requestedUrl = String(url);
    return new Response(JSON.stringify({ places: [{ 'place name': 'Orleans', 'state abbreviation': 'MA' }] }), { status: 200 });
  };
  const okRes = await handleVerifyShippingAddress({
    request: new Request('https://shop.steadwell.solutions/api/shipping/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shippingName: 'Frank Re', shippingAddress: { line1: '83 Finlay Rd', city: 'Orleans', state: 'ma', postal_code: '02653', country: 'US' } }),
    }),
    fetchImpl: mockZipFetch,
  });
  const okJson = await okRes.json();
  assert.equal(requestedUrl, 'https://api.zippopotam.us/us/02653');
  assert.equal(okJson.ok, true);
  assert.equal(okJson.verified, true);
  assert.equal(okJson.normalized.state, 'MA');

  // Mismatched state suggests Orleans, MA
  const mismatchRes = await handleVerifyShippingAddress({
    request: new Request('https://shop.steadwell.solutions/api/shipping/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shippingName: 'Frank Re', shippingAddress: { line1: '83 Finlay Rd', city: 'Reno', state: 'NV', postal_code: '02653', country: 'US' } }),
    }),
    fetchImpl: mockZipFetch,
  });
  const mismatchJson = await mismatchRes.json();
  assert.equal(mismatchJson.ok, false);
  assert.equal(mismatchJson.suggested.city, 'Orleans');
  assert.equal(mismatchJson.suggested.state, 'MA');
});

test('Steadwell Academy training reserves limited first-come seats, releases them, and awards the Steadwell Heart Badge on completion', async () => {
  const db = createMockDb();
  db.trainingPackages.set('studio', { id: 'studio', name: 'Studio', price_cents: 100000, seats_total: 1, active: 1 });
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_live_fake_for_unit_test',
    STRIPE_WEBHOOK_SECRET: 'whsec_training_123',
    HEARTBADGE_RP_KEY: 'rp_live_mock_key',
    HEARTBADGE_SESSION_SECRET: 'test-session-secret-hb-shop-v3',
    ADMIN_API_TOKEN: 'test-admin-token',
    ALLOWED_SHIPPING_COUNTRIES: 'US',
    FLAT_SHIPPING_THRESHOLD_CENTS: '29900',
    FLAT_SHIPPING_AMOUNT_CENTS: '4900',
    SITE_URL: 'https://shop.steadwell.solutions',
  };

  // Server-side resolution: training is priced by the server, non-shippable, and taxed as training.
  const resolved = resolveOrderFromBuild({ ...seed(), training: 'workshop' }, 'live');
  assert.deepEqual(resolved.items.map((i) => i.key), ['terminal', 'training']);
  assert.equal(resolved.items[1].unitAmountCents, 50000);
  assert.equal(resolved.items[1].shippable, false);
  assert.equal(resolved.items[1].taxCode, 'txcd_20060045');
  assert.equal(resolved.training.priceCents, 50000);
  assert.equal(resolved.subtotalCents, 99900);

  // Robotics orders accept one training package too, charged with today's payment.
  const robotResolved = resolveRoboticsOrderFromBuild({ id: 'rp1', training: 'workshop' }, 'deposit', 'live');
  assert.deepEqual(robotResolved.items.map((i) => i.key), ['rp1', 'training']);
  assert.equal(robotResolved.subtotalCents, 250000 + 50000);
  assert.equal(robotResolved.balanceDueCents, robotResolved.configuredTotalCents - 250000);
  assert.equal(robotResolved.training.id, 'workshop');

  // Public catalog exposes live seat availability.
  const catalog = await (await handleCatalogGet({ env })).json();
  const studioCat = catalog.training.packages.find((p) => p.id === 'studio');
  assert.equal(studioCat.seatsTotal, 1);
  assert.equal(studioCat.seatsRemaining, 1);

  // Pair Alice with HeartBadge so the enrollment and badge attach to her member account.
  const hbFetch = async (url) => {
    if (String(url).includes('/api/rp/heartcode/pair/poll')) {
      return new Response(JSON.stringify({
        ok: true,
        state: 'redeemed',
        session: {
          sessionToken: 'hcs_live_alice_train',
          memberRef: 'mr_alice1234567890abcdef12345678',
          displayId: 'alice',
          badgeTier: 'full',
          founder: false,
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true, valid: true }), { status: 200 });
  };
  const pollRes = await handleHeartBadgeRequest({
    request: new Request('https://shop.steadwell.solutions/api/heartbadge/pair/poll?claimId=c1&fingerprint=fp1&code=2345-6789'),
    env,
    subPath: 'pair/poll',
    fetchImpl: hbFetch,
  });
  const aliceCookie = pollRes.headers.get('set-cookie').split(';')[0];

  let sessionCounter = 0;
  const stripeBodies = [];
  const stripeFetch = async (url, init) => {
    if (String(url).includes('/api/rp/heartcode/')) {
      return new Response(JSON.stringify({ ok: true, found: false, valid: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    sessionCounter += 1;
    stripeBodies.push(new URLSearchParams(init.body));
    return new Response(
      JSON.stringify({ id: `cs_live_train${sessionCounter}`, url: `https://checkout.stripe.com/pay/train${sessionCounter}` }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  const checkout = (build, cookie = aliceCookie) => handleCreateCheckout({
    request: new Request('https://shop.steadwell.solutions/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions', ...(cookie ? { Cookie: cookie } : {}) },
      body: JSON.stringify({ build }),
    }),
    env,
    fetchImpl: stripeFetch,
    nowMs: Date.parse('2027-02-01T12:00:00-05:00'),
  });

  // 1) First buyer holds the only Studio seat.
  const first = await checkout({ main: 'terminal', brain: 'smol', training: 'studio' });
  assert.equal(first.status, 200);
  const firstData = await first.json();
  assert.equal(firstData.training.packageId, 'studio');
  assert.equal(db.trainingEnrollments.get(firstData.orderId).status, 'held');
  assert.equal(db.trainingEnrollments.get(firstData.orderId).member_ref, 'mr_alice1234567890abcdef12345678');
  // Training goes to Stripe as a dynamic-priced, training-taxed line item.
  const firstStripe = stripeBodies.at(-1);
  assert.equal(firstStripe.get('line_items[1][price_data][unit_amount]'), '100000');
  assert.equal(firstStripe.get('line_items[1][price_data][product_data][tax_code]'), 'txcd_20060045');
  // $499 TH-01 + $1,000 Studio + $49 flat shipping (training is non-shippable; hardware crosses $299)
  assert.equal(firstData.totalCents, 49900 + 100000 + 4900);
  assert.ok(db.orderEvents.some((e) => e.event_type === 'training_seat_reserved'));

  // 2) Second buyer is refused — first come, first served.
  const second = await checkout({ main: 'terminal', brain: 'smol', training: 'studio' });
  assert.equal(second.status, 409);
  const secondData = await second.json();
  assert.equal(secondData.code, 'training_sold_out');
  assert.match(secondData.error, /sold out/i);

  // 3) Expiring checkout 1 releases the seat back to inventory.
  const now = 1798150000;
  const expireEvent = JSON.stringify({
    id: 'evt_train_expire_1',
    type: 'checkout.session.expired',
    livemode: true,
    data: { object: { id: 'cs_live_train1', metadata: { order_id: firstData.orderId } } },
  });
  const expireSig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(now), expireEvent);
  const expireRes = await handleStripeWebhook({
    request: new Request('https://shop.steadwell.solutions/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${expireSig}` },
      body: expireEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal(expireRes.status, 200);
  assert.equal(db.trainingEnrollments.get(firstData.orderId).status, 'released');
  assert.ok(db.orderEvents.some((e) => e.event_type === 'training_seat_released'));
  const afterRelease = await (await handleCatalogGet({ env })).json();
  assert.equal(afterRelease.training.packages.find((p) => p.id === 'studio').seatsRemaining, 1);

  // 4) Seat is free again — the next buyer checks out and pays.
  const third = await checkout({ main: 'terminal', brain: 'smol', training: 'studio' });
  assert.equal(third.status, 200);
  const thirdData = await third.json();
  assert.equal(db.trainingEnrollments.get(thirdData.orderId).status, 'held');

  const paidEvent = JSON.stringify({
    id: 'evt_train_paid_1',
    type: 'checkout.session.completed',
    livemode: true,
    data: {
      object: {
        id: 'cs_live_train3',
        payment_intent: 'pi_train_3',
        payment_status: 'paid',
        amount_total: 154800,
        total_details: { amount_shipping: 4900, amount_tax: 0 },
        customer_details: { email: 'alice@example.com', name: 'Alice' },
        collected_information: {
          shipping_details: { name: 'Alice', address: { country: 'US', state: 'PA', city: 'King of Prussia', postal_code: '19406' } },
        },
        metadata: { order_id: thirdData.orderId },
      },
    },
  });
  const paidSig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(now), paidEvent);
  const paidRes = await handleStripeWebhook({
    request: new Request('https://shop.steadwell.solutions/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${paidSig}` },
      body: paidEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal(paidRes.status, 200);
  assert.equal(db.trainingEnrollments.get(thirdData.orderId).status, 'enrolled');
  assert.ok(db.orderEvents.some((e) => e.event_type === 'training_enrolled'));

  // 5) Admin marks the training complete → Steadwell Heart Badge issued with a SHA-256 receipt.
  const completeRequest = () => new Request(`https://shop.steadwell.solutions/api/admin/orders/${thirdData.orderId}/training`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-admin-token' },
    body: JSON.stringify({ action: 'complete' }),
  });
  const completeRes = await handleOrderTrainingComplete({ request: completeRequest(), env, orderId: thirdData.orderId });
  assert.equal(completeRes.status, 200);
  const completeData = await completeRes.json();
  assert.equal(completeData.training.status, 'completed');
  assert.equal(completeData.badge.name, 'Steadwell Heart Badge');
  assert.match(completeData.badge.credentialId, /^SW-HB-[0-9A-F]{12}$/);
  assert.match(completeData.badge.badgeHash, /^sha256:[0-9a-f]{64}$/);
  assert.ok(db.orderEvents.some((e) => e.event_type === 'training_completed'));

  // Repeating completion is idempotent and never reissues a different credential.
  const repeatData = await (await handleOrderTrainingComplete({ request: completeRequest(), env, orderId: thirdData.orderId })).json();
  assert.equal(repeatData.alreadyCompleted, true);
  assert.equal(repeatData.badge.credentialId, completeData.badge.credentialId);

  // 6) Alice sees her Steadwell Heart Badge in My Orders.
  const memberRes = await handleListMemberOrders({
    request: new Request('https://shop.steadwell.solutions/api/member/orders', { headers: { Cookie: aliceCookie } }),
    env,
    fetchImpl: async () => new Response(JSON.stringify({ ok: true, valid: true }), { status: 200 }),
  });
  assert.equal(memberRes.status, 200);
  const memberData = await memberRes.json();
  const trainedOrder = memberData.orders.find((o) => o.id === thirdData.orderId);
  assert.equal(trainedOrder.trainingSummary.name, 'Studio');
  assert.equal(trainedOrder.trainingSummary.status, 'completed');
  assert.equal(trainedOrder.trainingSummary.badge.credentialId, completeData.badge.credentialId);
  assert.equal(trainedOrder.trainingSummary.badge.name, 'Steadwell Heart Badge');

  // 7) Completed trainings keep their seat and badge even after a full refund.
  const refundEvent = JSON.stringify({
    id: 'evt_train_refund_1',
    type: 'charge.refunded',
    livemode: true,
    data: { object: { id: 'ch_train_3', payment_intent: 'pi_train_3', amount: 154800, amount_refunded: 154800, refunded: true } },
  });
  const refundSig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(now), refundEvent);
  const refundRes = await handleStripeWebhook({
    request: new Request('https://shop.steadwell.solutions/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${refundSig}` },
      body: refundEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal(refundRes.status, 200);
  assert.equal(db.trainingEnrollments.get(thirdData.orderId).status, 'completed');
});



test('Server order resolution supports builds with multiple selected brains', () => {
  const resolved = resolveOrderFromBuild(
    {
      main: 'terminal',
      brains: ['smol', 'access', 'edge', 'studio', 'foundry'],
      accessPlan: 'yearly',
      extras: ['pocket'],
    },
    'live'
  );
  assert.equal(resolved.checkoutMode, 'subscription');
  assert.equal(resolved.hasShippable, true);
  assert.deepEqual(
    resolved.items.map((i) => i.sku),
    ['cora-th-01', 'steadwell-access-yearly', 'vita-edge', 'vita-studio', 'foundry-gx1', 'steadwell-pocket']
  );
  assert.equal(
    resolved.subtotalCents,
    49900 + 6999 + 249900 + 419900 + 429900 + 49900
  );
});
