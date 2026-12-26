import { stripeModeFromKey } from './stripe.mjs';
import { stripeCatalog } from './catalog.mjs';
import { logOrderEvent } from './crm.mjs';

const PROMO_START = Date.parse('2026-12-26T05:00:00Z'); // Dec 26, 2026 00:00:00 ET
const PROMO_END = Date.parse('2027-01-01T05:00:00Z'); // Dec 31, 2026 11:59:59 PM ET

// All retail hardware + Access are eligible at 25% through Dec 31, 2026 ET.
// Steadwell Sight (frame + custom lenses) and Robotics (RP1 / RP1 Pro) are excluded (0%).
const EXCLUDED_SKUS = new Set([
  'steadwell-sight',
  'steadwell-sight-lens',
  'roboparty-rp1',
  'roboparty-rp1-pro',
]);

const DEFAULT_APPROVED_SKUS = Object.values(stripeCatalog)
  .filter((p) => !EXCLUDED_SKUS.has(p.sku))
  .map((p) => p.sku);

const RETAIL = Object.values(stripeCatalog).filter((p) => !EXCLUDED_SKUS.has(p.sku));

const validRate = (value, fallback) => {
  const n = value == null || value === '' ? fallback : Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 3500 ? n : 0;
};

const canonicalSku = (sku) =>
  ['steadwell-access-monthly', 'steadwell-access-yearly'].includes(sku) ? 'steadwell-access' : sku;

export const referralCode = (value) =>
  typeof value === 'string' && /^[0-9a-f]{32}$/.test(value.trim()) ? value.trim() : null;

export function normalizeReferrerQuery(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.includes('?') || /^https?:\/\//i.test(s) || /^shop\.steadwell\.solutions/i.test(s)) {
    try {
      const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
      const q = u.searchParams.get('ref') || u.searchParams.get('referral') || u.searchParams.get('code');
      if (q) s = q.trim();
    } catch {}
  }
  return s.replace(/^@+/, '').slice(0, 80);
}

export function ambassadorPolicy(env, nowMs = Date.now()) {
  const rawApproved = env?.AMBASSADOR_APPROVED_SKUS;
  const approvedList =
    rawApproved != null && String(rawApproved).trim() !== ''
      ? String(rawApproved).split(',').map((s) => canonicalSku(s.trim())).filter(Boolean)
      : DEFAULT_APPROVED_SKUS;
  const approved = new Set(approvedList.filter((sku) => !EXCLUDED_SKUS.has(sku)));

  const promoRateBps = validRate(env?.AMBASSADOR_PROMO_RATE_BPS, 2500);
  const standardRateBps = validRate(env?.AMBASSADOR_STANDARD_RATE_BPS, 0);
  const promo = nowMs >= PROMO_START && nowMs < PROMO_END;
  const baseRate = promo ? promoRateBps : nowMs >= PROMO_END ? standardRateBps : 0;
  const sightRate = validRate(env?.AMBASSADOR_SIGHT_RATE_BPS, 0);

  const eligibleProducts = RETAIL
    .filter((p) => approved.has(p.sku))
    .map((p) => ({
      sku: p.sku,
      name: p.name,
      rateBps: p.sku === 'steadwell-sight' ? Math.min(sightRate, baseRate) : baseRate,
    }))
    .filter((p) => p.rateBps > 0);

  const enabled =
    env?.AMBASSADOR_PROGRAM_ENABLED === 'true' &&
    stripeModeFromKey(env?.STRIPE_SECRET_KEY) === 'live' &&
    eligibleProducts.length > 0;

  return {
    enabled,
    promo,
    rateBps: enabled ? baseRate : 0,
    promoRateBps,
    standardRateBps,
    promoEndsAt: new Date(PROMO_END).toISOString(),
    eligibleProducts,
    excludedProducts: [
      { sku: 'steadwell-sight', name: 'Steadwell Sight: Halo Edition & Custom Lenses' },
      { sku: 'roboparty-rp1', name: 'Robotics (RP1 / RP1 Pro)' },
    ],
    accessTermMonths: 12,
    payoutRail: 'heartbadge_draw',
    immediateAfterPayment: true,
  };
}

// Per-line commission snapshot computed server-side only (never trusted from client).
export function quoteAmbassadorCommission(order, policy, { ignorePromoDiscount = false } = {}) {
  if (
    !policy.enabled ||
    !['payment', 'subscription'].includes(order.checkoutMode) ||
    order.kind === 'robotics'
  ) {
    return null;
  }
  const hasPromo =
    !ignorePromoDiscount &&
    (order.items || []).some(
      (item) =>
        item.promoCode ||
        item.discountCents ||
        (item.finalUnitAmountCents ?? item.unitAmountCents) !== item.unitAmountCents
    );
  if (hasPromo) return null;

  const rates = new Map(policy.eligibleProducts.map((p) => [p.sku, p]));
  const lines = [];
  for (const item of order.items || []) {
    const sku = canonicalSku(item.sku);
    if (EXCLUDED_SKUS.has(item.sku) || EXCLUDED_SKUS.has(sku)) continue;
    const product = rates.get(sku);
    if (
      !product ||
      !Number.isSafeInteger(item.unitAmountCents) ||
      item.unitAmountCents <= 0 ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0
    ) {
      continue;
    }
    const eligibleCents = item.unitAmountCents * item.quantity;
    const commissionCents = Math.round((eligibleCents * product.rateBps) / 10000);
    if (Number.isSafeInteger(commissionCents) && commissionCents > 0) {
      lines.push({
        sku: item.sku,
        name: item.name || product.name,
        eligibleCents,
        rateBps: product.rateBps,
        commissionCents,
      });
    }
  }
  if (!lines.length) return null;

  const eligibleCents = lines.reduce((n, l) => n + l.eligibleCents, 0);
  const commissionCents = lines.reduce((n, l) => n + l.commissionCents, 0);
  const access = lines.find((l) => canonicalSku(l.sku) === 'steadwell-access');
  const rateBps = lines.every((l) => l.rateBps === lines[0].rateBps)
    ? lines[0].rateBps
    : Math.min(3500, Math.round((commissionCents * 10000) / eligibleCents));

  return {
    eligibleCents,
    rateBps,
    commissionCents,
    lines,
    requiresDelivery: order.hasShippable ?? (order.items || []).some((i) => i.shippable !== false),
    requiresInvoice: order.checkoutMode === 'subscription',
    accessSku: access?.sku || null,
    accessPriceCents: access?.eligibleCents || null,
    accessRateBps: access?.rateBps || 0,
  };
}

// ── HeartBadge RP bridge helpers ─────────────────────────────────────────────

export async function callHeartBadgeRp(env, path, payload, fetchImpl = fetch) {
  const base = String(env?.HEARTBADGE_API_BASE || 'https://heartbadge.com').replace(/\/+$/, '');
  const key = typeof env?.HEARTBADGE_RP_KEY === 'string' ? env.HEARTBADGE_RP_KEY.trim() : '';
  if (!key) {
    throw new Error('HEARTBADGE_RP_KEY is not configured.');
  }
  const res = await fetchImpl(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
    },
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `HeartBadge bridge request failed (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function resolveReferrerIdentity(db, env, rawInput, { fetchImpl = fetch, upsert = true } = {}) {
  const cleaned = normalizeReferrerQuery(rawInput);
  if (!cleaned) return { found: false, reason: 'empty' };

  // 1. Check local opaque 32-hex link code first (works offline in tests too).
  const hexCode = referralCode(cleaned.toLowerCase());
  if (hexCode) {
    const local = await db
      .prepare('SELECT member_ref, referral_code, handle, hb_referral_code, display_id FROM ambassador_members WHERE referral_code = ? LIMIT 1')
      .bind(hexCode)
      .first();
    if (local?.member_ref) {
      return {
        found: true,
        memberRef: local.member_ref,
        referralCode: local.referral_code,
        handle: local.handle || local.display_id || null,
        hbReferralCode: local.hb_referral_code || null,
        displayId: local.display_id || null,
        source: 'shop_code',
      };
    }
  }

  // 2. Check cached HeartBadge handle / referral code locally ONLY if no RP key is configured.
  const hasRpKey = typeof env?.HEARTBADGE_RP_KEY === 'string' && env.HEARTBADGE_RP_KEY.trim().length > 0;
  if (!hasRpKey) {
    const local = await db
      .prepare(
        `SELECT member_ref, referral_code, handle, hb_referral_code, display_id
         FROM ambassador_members
         WHERE lower(COALESCE(handle, '')) = lower(?)
            OR upper(COALESCE(hb_referral_code, '')) = upper(?)
            OR upper(COALESCE(display_id, '')) = upper(?)
         LIMIT 1`
      )
      .bind(cleaned, cleaned, cleaned)
      .first();
    if (local?.member_ref) {
      return {
        found: true,
        memberRef: local.member_ref,
        referralCode: local.referral_code,
        handle: local.handle || local.display_id || null,
        hbReferralCode: local.hb_referral_code || null,
        displayId: local.display_id || null,
        source: 'local_cache',
      };
    }
    return { found: false, reason: 'not_found' };
  }

  // 3. Authoritative lookup via HeartBadge RP bridge (profile name first, then referral code).
  const data = await callHeartBadgeRp(env, '/api/rp/heartcode/resolve-referrer', { input: cleaned }, fetchImpl);
  if (!data?.found || !data?.memberRef) {
    return { found: false, reason: data?.reason || 'not_found' };
  }

  let storedCode = null;
  if (upsert) {
    const generated = crypto.randomUUID().replaceAll('-', '');
    const handle = data.username || data.displayId || null;
    await db
      .prepare(
        `INSERT INTO ambassador_members (member_ref, referral_code, handle, hb_referral_code, display_id)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(member_ref) DO UPDATE SET
           handle = COALESCE(excluded.handle, ambassador_members.handle),
           hb_referral_code = COALESCE(excluded.hb_referral_code, ambassador_members.hb_referral_code),
           display_id = COALESCE(excluded.display_id, ambassador_members.display_id)`
      )
      .bind(data.memberRef, generated, handle, data.referralCode || null, data.displayId || null)
      .run();
    const row = await db
      .prepare('SELECT referral_code FROM ambassador_members WHERE member_ref = ? LIMIT 1')
      .bind(data.memberRef)
      .first();
    storedCode = row?.referral_code || generated;
  }

  return {
    found: true,
    memberRef: data.memberRef,
    referralCode: storedCode,
    handle: data.username || data.displayId || null,
    hbReferralCode: data.referralCode || null,
    displayId: data.displayId || null,
    source: 'heartbadge',
  };
}

export async function creditCommissionToHeartBadge(env, payload, fetchImpl = fetch) {
  return callHeartBadgeRp(env, '/api/rp/heartcode/commission-credit', payload, fetchImpl);
}

export async function reverseCommissionOnHeartBadge(env, payload, fetchImpl = fetch) {
  return callHeartBadgeRp(env, '/api/rp/heartcode/commission-reverse', payload, fetchImpl);
}

export async function resolveAmbassadorAttribution(
  db,
  { code, referrer, buyerRef, order, policy, env = null, fetchImpl = fetch, source = 'url' }
) {
  const rawInput = normalizeReferrerQuery(referrer ?? code);
  if (!rawInput) return { attribution: null, found: false, reason: 'empty' };

  const resolved = await resolveReferrerIdentity(db, env, rawInput, { fetchImpl, upsert: true });
  if (!resolved.found || !resolved.memberRef) {
    return { attribution: null, found: false, reason: resolved.reason || 'not_found' };
  }
  if (buyerRef && resolved.memberRef === buyerRef) {
    return { attribution: null, found: true, selfReferral: true, reason: 'self_referral' };
  }

  const quote = quoteAmbassadorCommission(order, policy);
  if (!quote) {
    return {
      attribution: null,
      found: true,
      ineligible: true,
      label: resolved.handle ? `@${resolved.handle}` : resolved.displayId || resolved.hbReferralCode || '',
      reason: 'order_ineligible',
    };
  }

  return {
    found: true,
    attribution: {
      memberRef: resolved.memberRef,
      referrerInput: rawInput,
      referrerLabel: resolved.handle || resolved.displayId || resolved.hbReferralCode || resolved.memberRef,
      referrerHbCode: resolved.hbReferralCode || null,
      attributionSource: source,
      ...quote,
    },
  };
}

export async function recordAmbassadorAttribution(db, orderId, attribution) {
  if (!attribution) return;
  await db
    .prepare(
      `INSERT INTO ambassador_sales (
        order_id, member_ref, eligible_cents, rate_bps, commission_cents,
        lines_json, requires_delivery, requires_invoice,
        access_sku, access_price_cents, access_rate_bps,
        referrer_input, referrer_label, referrer_hb_code, attribution_source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      orderId,
      attribution.memberRef,
      attribution.eligibleCents,
      attribution.rateBps,
      attribution.commissionCents,
      JSON.stringify(attribution.lines),
      Number(attribution.requiresDelivery),
      Number(attribution.requiresInvoice),
      attribution.accessSku,
      attribution.accessPriceCents,
      attribution.accessRateBps,
      attribution.referrerInput || null,
      attribution.referrerLabel || null,
      attribution.referrerHbCode || null,
      attribution.attributionSource || 'url'
    )
    .run();
}

export async function attachReferrerToOrder(
  db,
  env,
  { orderId, rawReferrer, actor = 'admin', fetchImpl = fetch, nowMs = Date.now() }
) {
  const orderRow = await db
    .prepare('SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1')
    .bind(orderId, orderId)
    .first();
  if (!orderRow) return { ok: false, status: 404, error: 'Order not found.' };

  const existingSale = await db
    .prepare('SELECT * FROM ambassador_sales WHERE order_id = ? LIMIT 1')
    .bind(orderRow.id)
    .first();
  if (
    existingSale &&
    (existingSale.hb_credit_status === 'credited' || existingSale.review_state === 'paid')
  ) {
    return {
      ok: false,
      status: 409,
      error: 'Commission has already been credited/paid. Reverse it before changing the referrer.',
    };
  }

  const cleaned = normalizeReferrerQuery(rawReferrer);
  if (!cleaned) {
    if (existingSale) {
      await db.prepare('DELETE FROM ambassador_sales WHERE order_id = ?').bind(orderRow.id).run();
      await logOrderEvent(db, {
        orderId: orderRow.id,
        actor,
        eventType: 'referrer_cleared',
        summary: `Cleared referrer (${existingSale.referrer_label || existingSale.member_ref}).`,
        data: { previousMemberRef: existingSale.member_ref },
      });
    }
    return { ok: true, cleared: true, orderId: orderRow.id };
  }

  const resolved = await resolveReferrerIdentity(db, env, cleaned, { fetchImpl, upsert: true });
  if (!resolved.found || !resolved.memberRef) {
    return {
      ok: false,
      status: 404,
      error: `Could not find HeartBadge member or referral code "${cleaned}".`,
    };
  }
  if (orderRow.heartbadge_member_ref && orderRow.heartbadge_member_ref === resolved.memberRef) {
    return { ok: false, status: 409, error: 'Self-referrals are not eligible for commission.' };
  }

  let items = [];
  let build = null;
  try { items = JSON.parse(orderRow.items_json || '[]'); } catch {}
  try { build = JSON.parse(orderRow.build_json || 'null'); } catch {}

  const isSubscription = items.some((i) => canonicalSku(i.sku) === 'steadwell-access');
  const syntheticOrder = {
    checkoutMode: isSubscription ? 'subscription' : 'payment',
    kind: build?.kind === 'robotics' ? 'robotics' : 'hardware',
    hasShippable: items.some((i) => i.shippable !== false),
    items: items.map((i) => ({
      sku: i.sku,
      name: i.name,
      unitAmountCents: i.unitAmountCents,
      finalUnitAmountCents: i.finalUnitAmountCents ?? i.unitAmountCents,
      discountCents: i.discountCents || 0,
      promoCode: i.promoCode || null,
      quantity: i.quantity || 1,
      shippable: i.shippable !== false,
    })),
  };

  // Use order creation time when evaluating promo window so retroactive backfills
  // for orders placed during the year-end promo still get the 25% rate.
  const orderTimeMs = Date.parse(String(orderRow.created_at || '').replace(' ', 'T') + (String(orderRow.created_at || '').includes('T') ? '' : 'Z'));
  const evalMs = Number.isFinite(orderTimeMs) ? orderTimeMs : nowMs;
  const policy = ambassadorPolicy({ ...env, AMBASSADOR_PROGRAM_ENABLED: 'true' }, evalMs);
  if (Number(orderRow.discount_cents || 0) > 0) {
    return { ok: false, status: 409, error: 'Promo-discounted orders are not eligible for commission.' };
  }
  const quote = quoteAmbassadorCommission(syntheticOrder, policy);
  if (!quote) {
    return {
      ok: false,
      status: 409,
      error: 'This order has no commission-eligible items (Steadwell Sight, Sight lenses, and Robotics are excluded).',
    };
  }

  const label = resolved.handle || resolved.displayId || resolved.hbReferralCode || resolved.memberRef;
  if (existingSale) {
    await db
      .prepare(
        `UPDATE ambassador_sales
         SET member_ref = ?, eligible_cents = ?, rate_bps = ?, commission_cents = ?,
             lines_json = ?, requires_delivery = ?, requires_invoice = ?,
             access_sku = ?, access_price_cents = ?, access_rate_bps = ?,
             referrer_input = ?, referrer_label = ?, referrer_hb_code = ?,
             attribution_source = 'admin', review_state = 'pending',
             reviewed_by = ?, reviewed_at = datetime('now')
         WHERE order_id = ?`
      )
      .bind(
        resolved.memberRef,
        quote.eligibleCents,
        quote.rateBps,
        quote.commissionCents,
        JSON.stringify(quote.lines),
        Number(quote.requiresDelivery),
        Number(quote.requiresInvoice),
        quote.accessSku,
        quote.accessPriceCents,
        quote.accessRateBps,
        cleaned,
        label,
        resolved.hbReferralCode || null,
        actor,
        orderRow.id
      )
      .run();
  } else {
    await recordAmbassadorAttribution(db, orderRow.id, {
      memberRef: resolved.memberRef,
      referrerInput: cleaned,
      referrerLabel: label,
      referrerHbCode: resolved.hbReferralCode || null,
      attributionSource: 'admin',
      ...quote,
    });
  }

  await logOrderEvent(db, {
    orderId: orderRow.id,
    actor,
    eventType: existingSale ? 'referrer_updated' : 'referrer_assigned',
    summary: `Referrer set to @${label} ($${(quote.commissionCents / 100).toFixed(2)} commission on $${(quote.eligibleCents / 100).toFixed(2)} eligible).`,
    data: {
      memberRef: resolved.memberRef,
      label,
      hbReferralCode: resolved.hbReferralCode || null,
      eligibleCents: quote.eligibleCents,
      commissionCents: quote.commissionCents,
    },
  });

  return { ok: true, orderId: orderRow.id, sale: await readAmbassadorSale(db, orderRow.id) };
}

export async function getAmbassador(db, memberRef) {
  return db
    .prepare('SELECT referral_code, handle, hb_referral_code, display_id, joined_at FROM ambassador_members WHERE member_ref = ?')
    .bind(memberRef)
    .first();
}

export async function joinAmbassador(db, session) {
  const code = crypto.randomUUID().replaceAll('-', '');
  const handle = session.handle || session.displayId || null;
  await db
    .prepare(
      `INSERT INTO ambassador_members (member_ref, referral_code, handle, display_id)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(member_ref) DO UPDATE SET
         handle = COALESCE(excluded.handle, ambassador_members.handle),
         display_id = COALESCE(excluded.display_id, ambassador_members.display_id)`
    )
    .bind(session.memberRef, code, handle, session.displayId || null)
    .run();
  return getAmbassador(db, session.memberRef);
}

const SALE_SELECT = `SELECT a.*, m.handle, m.hb_referral_code, m.display_id,
  o.order_number, o.status AS order_status, o.stripe_mode, o.paid_at,
  o.fulfillment_status, o.amount_refunded_cents, o.discount_cents, o.total_cents,
  o.shipping_cents, o.tax_cents, o.subtotal_cents, o.heartbadge_member_ref AS buyer_ref,
  o.stripe_session_id, o.stripe_payment_intent_id
  FROM ambassador_sales a
  JOIN orders o ON o.id = a.order_id
  JOIN ambassador_members m ON m.member_ref = a.member_ref`;

export const readAmbassadorSale = (db, orderId) =>
  db.prepare(SALE_SELECT + ' WHERE a.order_id = ?').bind(orderId).first();

export function commissionStatus(row) {
  const invalid =
    row.stripe_mode !== 'live' ||
    (row.buyer_ref && row.buyer_ref === row.member_ref) ||
    ['refunded', 'expired', 'payment_failed', 'canceled'].includes(row.order_status) ||
    row.fulfillment_status === 'canceled' ||
    Number(row.payment_review_required) > 0 ||
    Number(row.amount_refunded_cents) > 0 ||
    Number(row.discount_cents) > 0 ||
    (row.order_status === 'paid' &&
      Number(row.total_cents) - Number(row.shipping_cents) - Number(row.tax_cents) <
        Number(row.subtotal_cents));

  if (row.hb_credit_status === 'reversed') return 'reversed';
  if (row.hb_credit_status === 'credited') {
    return invalid || row.order_status !== 'paid' ? 'needs_clawback' : 'credited';
  }
  if (row.review_state === 'paid') {
    return invalid || row.order_status !== 'paid' ? 'settlement_review' : 'paid';
  }
  if (invalid || row.review_state === 'rejected') return 'ineligible';
  if (row.order_status !== 'paid') return 'awaiting_payment';
  if (row.requires_invoice && !row.initial_invoice_verified) return 'payment_verification';
  // Immediate eligibility once Stripe payment settles (no 14-day/delivery wait).
  return row.review_state === 'approved' ? 'approved' : 'ready_to_credit';
}

const RENEWAL_SELECT = `SELECT r.*, a.member_ref, m.handle, m.hb_referral_code, m.display_id,
  a.referrer_label, a.referrer_hb_code, a.attribution_source,
  o.order_number, o.stripe_mode, o.heartbadge_member_ref AS buyer_ref,
  CASE WHEN o.status='paid' AND COALESCE(o.amount_refunded_cents,0)=0 AND a.review_state!='rejected' AND a.payment_review_required=0 THEN 'paid' ELSE 'refunded' END AS order_status,
  'delivered' AS fulfillment_status, 0 AS requires_delivery, 0 AS requires_invoice,
  0 AS discount_cents, r.eligible_cents AS subtotal_cents, r.eligible_cents AS total_cents,
  0 AS shipping_cents, 0 AS tax_cents, a.access_sku
  FROM ambassador_access_renewals r
  JOIN ambassador_sales a ON a.order_id = r.order_id
  JOIN orders o ON o.id = a.order_id
  JOIN ambassador_members m ON m.member_ref = a.member_ref`;

export const readAmbassadorRenewal = (db, invoiceId) =>
  db.prepare(RENEWAL_SELECT + ' WHERE r.invoice_id = ?').bind(invoiceId).first();

export function serializeSale(row, nowMs = Date.now(), admin = false) {
  const renewal = Boolean(row.invoice_id);
  let lines = [];
  if (renewal) {
    lines = [
      {
        sku: row.access_sku,
        name: 'Steadwell Access renewal',
        eligibleCents: row.eligible_cents,
        rateBps: row.rate_bps,
        commissionCents: row.commission_cents,
      },
    ];
  } else {
    try { lines = JSON.parse(row.lines_json || '[]'); } catch {}
  }
  const status = commissionStatus(row, nowMs);
  return {
    orderNumber: row.order_number,
    eligibleCents: row.eligible_cents,
    commissionCents: row.commission_cents,
    rateBps: row.rate_bps,
    lines,
    kind: renewal ? 'access_renewal' : 'checkout',
    ...(renewal ? { periodStart: new Date(row.period_start * 1000).toISOString() } : {}),
    status,
    attributedAt: row.attributed_at,
    hbCreditStatus: row.hb_credit_status || 'none',
    hbCreditedAt: row.hb_credited_at || null,
    hbReversedAt: row.hb_reversed_at || null,
    hbReclaimedCents: Number(row.hb_reclaimed_cents || 0),
    hbDebtCents: Number(row.hb_debt_cents || 0),
    ...(admin
      ? {
          orderId: row.order_id,
          entryId: row.invoice_id || row.order_id,
          memberRef: row.member_ref,
          handle: row.handle || row.referrer_label || null,
          hbReferralCode: row.hb_referral_code || row.referrer_hb_code || null,
          displayId: row.display_id || null,
          referrerInput: row.referrer_input || null,
          attributionSource: row.attribution_source || 'url',
          settlementRef: row.settlement_ref || null,
          hbLotId: row.hb_lot_id || null,
          reviewState: row.review_state,
        }
      : {}),
  };
}

export async function listAmbassadorSales(db, { memberRef = null, nowMs = Date.now() } = {}) {
  const select = async (sql, alias) =>
    memberRef
      ? await db.prepare(sql + ' WHERE ' + alias + '.member_ref = ?').bind(memberRef).all()
      : await db.prepare(sql).all();
  const [sales, renewals] = await Promise.all([
    select(SALE_SELECT, 'a'),
    select(RENEWAL_SELECT, 'a'),
  ]);
  return [...(sales.results || []), ...(renewals.results || [])]
    .sort(
      (a, b) =>
        String(b.attributed_at).localeCompare(String(a.attributed_at)) ||
        String(b.invoice_id || b.order_id).localeCompare(String(a.invoice_id || a.order_id))
    )
    .map((r) => serializeSale(r, nowMs, !memberRef));
}

export function summarizeSales(sales) {
  return sales.reduce(
    (out, sale) => {
      if (['awaiting_payment', 'payment_verification'].includes(sale.status)) {
        out.pendingCents += sale.commissionCents;
      } else if (['ready_to_credit', 'approved'].includes(sale.status)) {
        out.approvedCents += sale.commissionCents;
        out.readyCents += sale.commissionCents;
      } else if (['credited', 'paid'].includes(sale.status)) {
        out.paidCents += sale.commissionCents;
        out.creditedCents += sale.commissionCents;
      } else if (['needs_clawback', 'settlement_review'].includes(sale.status)) {
        out.clawbackCents += sale.commissionCents;
      }
      return out;
    },
    { pendingCents: 0, readyCents: 0, approvedCents: 0, creditedCents: 0, paidCents: 0, clawbackCents: 0 }
  );
}
