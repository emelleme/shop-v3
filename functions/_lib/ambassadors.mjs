import { stripeModeFromKey } from './stripe.mjs';

const PROMO_START = Date.parse('2026-12-25T05:00:00Z');
const PROMO_END = Date.parse('2027-01-01T05:00:00Z');
const RETAIL = ['cora-th-01', 'steadwell-sight', 'steadwell-sound'];
const LABELS = {'cora-th-01':'CoRA TH-01','steadwell-sight':'Steadwell Sight','steadwell-sound':'Steadwell Sound Pocket'};
const HOLD_MS = 14 * 86400000;
const validRate = (value, fallback) => {
  const n = value == null || value === '' ? fallback : Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 3500 ? n : 0;
};
export const referralCode = value => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value) ? value : null;
export function ambassadorPolicy(env, nowMs = Date.now()) {
  const approved = new Set(String(env?.AMBASSADOR_APPROVED_SKUS || '').split(',').map(s => s.trim()));
  const skus = RETAIL.filter(s => approved.has(s));
  const promoRateBps = validRate(env?.AMBASSADOR_PROMO_RATE_BPS, 3500);
  const standardRateBps = validRate(env?.AMBASSADOR_STANDARD_RATE_BPS, 0);
  const promo = nowMs >= PROMO_START && nowMs < PROMO_END;
  const rateBps = promo ? promoRateBps : nowMs >= PROMO_END ? standardRateBps : 0;
  const enabled = env?.AMBASSADOR_PROGRAM_ENABLED === 'true' && stripeModeFromKey(env?.STRIPE_SECRET_KEY) === 'live' && skus.length > 0 && rateBps > 0;
  return { enabled, promo, rateBps: enabled ? rateBps : 0, promoRateBps, standardRateBps, promoEndsAt: new Date(PROMO_END).toISOString(), eligibleProducts: skus.map(sku => ({ sku, name: LABELS[sku] })) };
}

// Only approved full-price core retail items; no subscription-mode checkout,
// deposits, robots, discounted items, tax, shipping, lenses or accessories.
export function quoteAmbassadorCommission(order, policy) {
  if (!policy.enabled || order.checkoutMode !== 'payment' ||
      order.items.some(item => item.promoCode || item.discountCents || (item.finalUnitAmountCents ?? item.unitAmountCents) !== item.unitAmountCents)) return null;
  const skus = new Set(policy.eligibleProducts.map(p => p.sku));
  const eligibleCents = order.items.reduce((sum, item) => {
    if (!skus.has(item.sku) || item.promoCode || item.discountCents ||
        (item.finalUnitAmountCents ?? item.unitAmountCents) !== item.unitAmountCents) return sum;
    if (!Number.isSafeInteger(item.unitAmountCents) || item.unitAmountCents <= 0 ||
        !Number.isSafeInteger(item.quantity) || item.quantity <= 0) return sum;
    return sum + item.unitAmountCents * item.quantity;
  }, 0);
  const commissionCents = Math.floor(eligibleCents * policy.rateBps / 10000);
  return Number.isSafeInteger(commissionCents) && commissionCents > 0
    ? { eligibleCents, rateBps: policy.rateBps, commissionCents } : null;
}
export async function resolveAmbassadorAttribution(db, { code, buyerRef, order, policy }) {
  const key = referralCode(code);
  const quote = key && quoteAmbassadorCommission(order, policy);
  if (!quote) return null;
  const row = await db.prepare('SELECT member_ref FROM ambassador_members WHERE referral_code = ?').bind(key).first();
  if (!row || row.member_ref === buyerRef) return null;
  return { memberRef: row.member_ref, ...quote };
}
export async function recordAmbassadorAttribution(db, orderId, attribution) {
  if (!attribution) return;
  await db.prepare(`INSERT INTO ambassador_sales (order_id, member_ref, eligible_cents, rate_bps, commission_cents)
    VALUES (?, ?, ?, ?, ?)`).bind(orderId, attribution.memberRef, attribution.eligibleCents, attribution.rateBps, attribution.commissionCents).run();
}
export async function getAmbassador(db, memberRef) {
  return db.prepare('SELECT referral_code, joined_at FROM ambassador_members WHERE member_ref = ?').bind(memberRef).first();
}
export async function joinAmbassador(db, session) {
  const code = crypto.randomUUID().replaceAll('-', '');
  await db.prepare('INSERT INTO ambassador_members (member_ref, referral_code, handle) VALUES (?, ?, ?) ON CONFLICT(member_ref) DO NOTHING')
    .bind(session.memberRef, code, session.handle || session.displayId || null).run();
  return getAmbassador(db, session.memberRef);
}
const SALE_SELECT = `SELECT a.*, m.handle, o.order_number, o.status AS order_status, o.stripe_mode, o.paid_at,
  o.fulfillment_status, o.amount_refunded_cents, o.discount_cents, o.total_cents, o.shipping_cents, o.tax_cents, o.subtotal_cents, o.heartbadge_member_ref AS buyer_ref
  FROM ambassador_sales a JOIN orders o ON o.id = a.order_id JOIN ambassador_members m ON m.member_ref = a.member_ref`;
export const readAmbassadorSale = (db, orderId) => db.prepare(SALE_SELECT + ' WHERE a.order_id = ?').bind(orderId).first();
const paidTime = value => Date.parse(String(value || '').replace(' ', 'T') + (String(value || '').includes('T') ? '' : 'Z'));
export function commissionStatus(row, nowMs = Date.now()) {
  const invalid = row.stripe_mode !== 'live' || (row.buyer_ref && row.buyer_ref === row.member_ref)
    || ['refunded', 'expired', 'payment_failed', 'canceled'].includes(row.order_status)
    || row.fulfillment_status === 'canceled' || Number(row.amount_refunded_cents) > 0 || Number(row.discount_cents) > 0 ||
    (row.order_status === 'paid' && Number(row.total_cents) - Number(row.shipping_cents) - Number(row.tax_cents) < Number(row.subtotal_cents));
  if (row.review_state === 'paid') return invalid || row.order_status !== 'paid' ? 'settlement_review' : 'paid';
  if (invalid || row.review_state === 'rejected') return 'ineligible';
  if (row.order_status !== 'paid') return 'awaiting_payment';
  if (row.fulfillment_status !== 'delivered' || !(nowMs >= paidTime(row.paid_at) + HOLD_MS)) return 'on_hold';
  return row.review_state === 'approved' ? 'approved' : 'pending_review';
}
export function serializeSale(row, nowMs = Date.now(), admin = false) {
  return { orderNumber: row.order_number, eligibleCents: row.eligible_cents,
    commissionCents: row.commission_cents, rateBps: row.rate_bps,
    status: commissionStatus(row, nowMs), attributedAt: row.attributed_at,
    ...(admin ? { orderId: row.order_id, memberRef: row.member_ref, handle: row.handle,
      settlementRef: row.settlement_ref, reviewState: row.review_state } : {}) };
}
export async function listAmbassadorSales(db, { memberRef = null, nowMs = Date.now() } = {}) {
  const result = memberRef
    ? await db.prepare(SALE_SELECT + ' WHERE a.member_ref = ? ORDER BY a.attributed_at DESC, a.order_id').bind(memberRef).all()
    : await db.prepare(SALE_SELECT + ' ORDER BY a.attributed_at DESC, a.order_id').all();
  return (result.results || []).map(r => serializeSale(r, nowMs, !memberRef));
}
export function summarizeSales(sales) {
  return sales.reduce((out, sale) => {
    if (['on_hold','pending_review'].includes(sale.status)) out.pendingCents += sale.commissionCents;
    else if (sale.status === 'approved') out.approvedCents += sale.commissionCents;
    else if (sale.status === 'paid' || sale.status === 'settlement_review') out.paidCents += sale.commissionCents;
    return out;
  }, { pendingCents: 0, approvedCents: 0, paidCents: 0 });
}
