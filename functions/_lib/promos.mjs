import { stripeCatalog } from './catalog.mjs';

export function normalizePromoCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
}

export function computePromoDiscount(promo, unitAmountCents) {
  if (!promo || !Number.isInteger(unitAmountCents) || unitAmountCents <= 0) return 0;
  if (promo.discount_type === 'percent_off' && typeof promo.percent_off === 'number' && promo.percent_off > 0) {
    const pct = Math.min(100, promo.percent_off);
    return Math.min(unitAmountCents, Math.round((unitAmountCents * pct) / 100));
  }
  if (Number.isInteger(promo.amount_off_cents) && promo.amount_off_cents > 0) {
    return Math.min(unitAmountCents, promo.amount_off_cents);
  }
  return 0;
}

export async function validatePromoForItem(db, { itemKey, code, unitAmountCents, nowMs = Date.now() }) {
  const normalized = normalizePromoCode(code);
  if (!normalized) {
    return { ok: false, error: 'Enter a coupon code.' };
  }
  if (!itemKey || !Object.hasOwn(stripeCatalog, itemKey)) {
    return { ok: false, error: 'Invalid product.' };
  }
  if (!Number.isInteger(unitAmountCents) || unitAmountCents <= 0) {
    return { ok: false, error: 'This item cannot accept a coupon code.' };
  }
  if (!db) {
    return { ok: false, error: 'Promo lookup is not available right now.' };
  }

  const row = await db
    .prepare(`SELECT * FROM promo_codes WHERE code = ? LIMIT 1`)
    .bind(normalized)
    .first();

  if (!row || !row.active) {
    return { ok: false, error: `Coupon code "${normalized}" is not valid or has expired.` };
  }
  if (row.item_key !== itemKey) {
    const targetName = stripeCatalog[row.item_key]?.name || row.item_key;
    return { ok: false, error: `Code ${normalized} applies to ${targetName} only.` };
  }
  if (row.expires_at) {
    const expMs = Date.parse(row.expires_at);
    if (Number.isFinite(expMs) && nowMs > expMs) {
      return { ok: false, error: `Coupon code "${normalized}" has expired.` };
    }
  }
  if (Number.isInteger(row.max_redemptions) && row.max_redemptions > 0 && (row.times_redeemed || 0) >= row.max_redemptions) {
    return { ok: false, error: `Coupon code "${normalized}" has reached its redemption limit.` };
  }

  const discountCents = computePromoDiscount(row, unitAmountCents);
  if (discountCents <= 0) {
    return { ok: false, error: `Coupon code "${normalized}" has no discount configured.` };
  }

  return {
    ok: true,
    promo: {
      code: row.code,
      itemKey: row.item_key,
      label: row.label || row.code,
      discountType: row.discount_type,
      amountOffCents: row.amount_off_cents || null,
      percentOff: row.percent_off || null,
      discountCents,
      originalPriceCents: unitAmountCents,
      finalPriceCents: Math.max(0, unitAmountCents - discountCents),
      stripeCouponId: row.stripe_coupon_id || null,
      stripePromotionCodeId: row.stripe_promotion_code_id || null,
    },
  };
}

export async function resolvePromosForOrder(db, items, rawPromos, nowMs = Date.now()) {
  if (!rawPromos || typeof rawPromos !== 'object' || Array.isArray(rawPromos)) {
    return { ok: true, applied: [], totalDiscountCents: 0, items };
  }

  const applied = [];
  const appliedByItem = new Map();
  const itemByKey = new Map(items.map((item) => [item.key, item]));

  for (const [itemKey, rawCode] of Object.entries(rawPromos)) {
    const code = normalizePromoCode(rawCode);
    if (!code) continue;
    const item = itemByKey.get(itemKey);
    if (!item) continue;
    const result = await validatePromoForItem(db, {
      itemKey,
      code,
      unitAmountCents: item.unitAmountCents,
      nowMs,
    });
    if (!result.ok) {
      return { ok: false, error: result.error, itemKey };
    }
    applied.push(result.promo);
    appliedByItem.set(itemKey, result.promo);
  }

  const discountedItems = items.map((item) => {
    const promo = appliedByItem.get(item.key) || null;
    return {
      ...item,
      promoCode: promo?.code || null,
      discountCents: promo?.discountCents || 0,
      finalUnitAmountCents: promo ? promo.finalPriceCents : item.unitAmountCents,
    };
  });
  const totalDiscountCents = applied.reduce((sum, p) => sum + p.discountCents, 0);

  return {
    ok: true,
    applied,
    totalDiscountCents,
    items: discountedItems,
  };
}
