import { stripeModeFromKey } from './stripe.mjs';
import { stripeCatalog } from './catalog.mjs';

const PROMO_START = Date.parse('2026-12-25T05:00:00Z');
const PROMO_END = Date.parse('2027-01-01T05:00:00Z');
// Core rates explicitly approved; every other retail SKU needs an explicit margin allowlist entry.
const CORE = ['cora-th-01','steadwell-sight','steadwell-sound','steadwell-access'];
const RETAIL = Object.values(stripeCatalog).filter(p => p.stripePriceId || p.sku==='steadwell-access').filter(p => !p.sku.startsWith('roboparty-'));
const LABELS = Object.fromEntries(RETAIL.map(p => [p.sku,p.name]));
const HOLD_MS = 14 * 86400000;
const validRate = (value, fallback) => {
  const n = value == null || value === '' ? fallback : Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 3500 ? n : 0;
};
const canonicalSku = sku => ['steadwell-access-monthly','steadwell-access-yearly'].includes(sku) ? 'steadwell-access' : sku;
export const referralCode = value => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value) ? value : null;
export function ambassadorPolicy(env, nowMs = Date.now()) {
  // Explicitly approved four core products are defaults; a configured allowlist can narrow them.
  const approved = new Set(String(env?.AMBASSADOR_APPROVED_SKUS ?? CORE.join(',')).split(',').map(s => canonicalSku(s.trim())));
  const promoRateBps = validRate(env?.AMBASSADOR_PROMO_RATE_BPS, 2500);
  const standardRateBps = validRate(env?.AMBASSADOR_STANDARD_RATE_BPS, 0);
  const promo = nowMs >= PROMO_START && nowMs < PROMO_END;
  const baseRate = promo ? promoRateBps : nowMs >= PROMO_END ? standardRateBps : 0;
  const sightRate = validRate(env?.AMBASSADOR_SIGHT_RATE_BPS, 1000);
  const eligibleProducts = RETAIL.filter(p => approved.has(p.sku))
    .map(p => ({ sku:p.sku, name:p.name, rateBps:p.sku==='steadwell-sight'?Math.min(sightRate,baseRate):baseRate }))
    .filter(p => p.rateBps > 0);
  const enabled = env?.AMBASSADOR_PROGRAM_ENABLED === 'true' && stripeModeFromKey(env?.STRIPE_SECRET_KEY) === 'live' && eligibleProducts.length > 0;
  return { enabled, promo, rateBps: enabled ? baseRate : 0, promoRateBps, standardRateBps,
    promoEndsAt: new Date(PROMO_END).toISOString(), eligibleProducts, accessTermMonths:12 };
}

// The rates and cents are snapshotted per checkout line, never supplied by the client.
export function quoteAmbassadorCommission(order, policy) {
  if (!policy.enabled || !['payment','subscription'].includes(order.checkoutMode) || order.kind==='robotics' ||
      order.items.some(item => item.promoCode || item.discountCents || (item.finalUnitAmountCents ?? item.unitAmountCents) !== item.unitAmountCents)) return null;
  const rates = new Map(policy.eligibleProducts.map(p => [p.sku,p]));
  const lines = [];
  for (const item of order.items) {
    const product=rates.get(canonicalSku(item.sku));
    if (!product || !Number.isSafeInteger(item.unitAmountCents) || item.unitAmountCents<=0 ||
        !Number.isSafeInteger(item.quantity) || item.quantity<=0) continue;
    const eligibleCents=item.unitAmountCents*item.quantity;
    const commissionCents=Math.round(eligibleCents*product.rateBps/10000);
    if (Number.isSafeInteger(commissionCents)&&commissionCents>0) lines.push({sku:item.sku,name:item.name||product.name,eligibleCents,rateBps:product.rateBps,commissionCents});
  }
  if (!lines.length) return null;
  const eligibleCents=lines.reduce((n,l)=>n+l.eligibleCents,0);
  const commissionCents=lines.reduce((n,l)=>n+l.commissionCents,0);
  const access=lines.find(l=>canonicalSku(l.sku)==='steadwell-access');
  // Preserve rate_bps as a legacy summary only; mixed-rate orders expose the actual lines.
  const rateBps=lines.every(l=>l.rateBps===lines[0].rateBps)?lines[0].rateBps:Math.min(3500,Math.round(commissionCents*10000/eligibleCents));
  return {eligibleCents,rateBps,commissionCents,lines,requiresDelivery:order.hasShippable??order.items.some(i=>i.shippable!==false),
    requiresInvoice:order.checkoutMode==='subscription',accessSku:access?.sku||null,
    accessPriceCents:access?.eligibleCents||null,accessRateBps:access?.rateBps||0};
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
  await db.prepare(`INSERT INTO ambassador_sales (order_id, member_ref, eligible_cents, rate_bps, commission_cents, lines_json, requires_delivery, requires_invoice, access_sku, access_price_cents, access_rate_bps)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(orderId, attribution.memberRef, attribution.eligibleCents, attribution.rateBps, attribution.commissionCents, JSON.stringify(attribution.lines), Number(attribution.requiresDelivery), Number(attribution.requiresInvoice), attribution.accessSku, attribution.accessPriceCents, attribution.accessRateBps).run();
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
  o.fulfillment_status, o.amount_refunded_cents, o.discount_cents, o.total_cents, o.shipping_cents, o.tax_cents, o.subtotal_cents, o.heartbadge_member_ref AS buyer_ref, o.stripe_session_id, o.stripe_payment_intent_id
  FROM ambassador_sales a JOIN orders o ON o.id = a.order_id JOIN ambassador_members m ON m.member_ref = a.member_ref`;
export const readAmbassadorSale = (db, orderId) => db.prepare(SALE_SELECT + ' WHERE a.order_id = ?').bind(orderId).first();
const paidTime = value => Date.parse(String(value || '').replace(' ', 'T') + (String(value || '').includes('T') ? '' : 'Z'));
export function commissionStatus(row, nowMs = Date.now()) {
  const invalid = row.stripe_mode !== 'live' || (row.buyer_ref && row.buyer_ref === row.member_ref)
    || ['refunded', 'expired', 'payment_failed', 'canceled'].includes(row.order_status)
    || row.fulfillment_status === 'canceled' || Number(row.payment_review_required)>0 || Number(row.amount_refunded_cents) > 0 || Number(row.discount_cents) > 0 ||
    (row.order_status === 'paid' && Number(row.total_cents) - Number(row.shipping_cents) - Number(row.tax_cents) < Number(row.subtotal_cents));
  if (row.review_state === 'paid') return invalid || row.order_status !== 'paid' ? 'settlement_review' : 'paid';
  if (invalid || row.review_state === 'rejected') return 'ineligible';
  if (row.order_status !== 'paid') return 'awaiting_payment';
  if (row.requires_invoice && !row.initial_invoice_verified) return 'payment_verification';
  if ((row.requires_delivery !== 0 && row.fulfillment_status !== 'delivered') || !(nowMs >= paidTime(row.paid_at) + HOLD_MS)) return 'on_hold';
  return row.review_state === 'approved' ? 'approved' : 'pending_review';
}
const RENEWAL_SELECT = `SELECT r.*, a.member_ref, m.handle, o.order_number, o.stripe_mode, o.heartbadge_member_ref AS buyer_ref,
  CASE WHEN o.status='paid' AND COALESCE(o.amount_refunded_cents,0)=0 AND a.review_state!='rejected' AND a.payment_review_required=0 THEN 'paid' ELSE 'refunded' END AS order_status,
  'delivered' AS fulfillment_status, 0 AS requires_delivery, 0 AS requires_invoice,
  0 AS discount_cents, r.eligible_cents AS subtotal_cents, r.eligible_cents AS total_cents, 0 AS shipping_cents, 0 AS tax_cents,
  a.access_sku
  FROM ambassador_access_renewals r JOIN ambassador_sales a ON a.order_id=r.order_id JOIN orders o ON o.id=a.order_id JOIN ambassador_members m ON m.member_ref=a.member_ref`;
export const readAmbassadorRenewal=(db,invoiceId)=>db.prepare(RENEWAL_SELECT+' WHERE r.invoice_id=?').bind(invoiceId).first();
export function serializeSale(row, nowMs = Date.now(), admin = false) {
  const renewal=Boolean(row.invoice_id);
  let lines=[];
  if(renewal)lines=[{sku:row.access_sku,name:'Steadwell Access renewal',eligibleCents:row.eligible_cents,rateBps:row.rate_bps,commissionCents:row.commission_cents}];
  else try{lines=JSON.parse(row.lines_json||'[]');}catch{}
  return { orderNumber: row.order_number, eligibleCents: row.eligible_cents, commissionCents: row.commission_cents,
    rateBps: row.rate_bps, lines, kind:renewal?'access_renewal':'checkout',
    ...(renewal?{periodStart:new Date(row.period_start*1000).toISOString()}:{}),
    status: commissionStatus(row, nowMs), attributedAt: row.attributed_at,
    ...(admin ? { orderId: row.order_id, entryId:row.invoice_id||row.order_id, memberRef: row.member_ref, handle: row.handle,
      settlementRef: row.settlement_ref, reviewState: row.review_state } : {}) };
}
export async function listAmbassadorSales(db, { memberRef = null, nowMs = Date.now() } = {}) {
  const select=async(sql,alias)=>memberRef
    ? await db.prepare(sql+' WHERE '+alias+'.member_ref = ?').bind(memberRef).all()
    : await db.prepare(sql).all();
  const [sales,renewals]=await Promise.all([select(SALE_SELECT,'a'),select(RENEWAL_SELECT,'a')]);
  return [...(sales.results||[]),...(renewals.results||[])].sort((a,b)=>String(b.attributed_at).localeCompare(String(a.attributed_at))||String(b.invoice_id||b.order_id).localeCompare(String(a.invoice_id||a.order_id)))
    .map(r=>serializeSale(r,nowMs,!memberRef));
}
export function summarizeSales(sales) {
  return sales.reduce((out, sale) => {
    if (['on_hold','pending_review','payment_verification'].includes(sale.status)) out.pendingCents += sale.commissionCents;
    else if (sale.status === 'approved') out.approvedCents += sale.commissionCents;
    else if (sale.status === 'paid' || sale.status === 'settlement_review') out.paidCents += sale.commissionCents;
    return out;
  }, { pendingCents: 0, approvedCents: 0, paidCents: 0 });
}
