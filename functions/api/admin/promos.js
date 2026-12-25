import { products } from '../../../dist/model.mjs';
import { lookup as lookupRobot } from '../../../dist/robot-model.mjs';
import { adminHeaders, requireAdmin } from '../../_lib/admin.mjs';
import { stripeCatalog } from '../../_lib/catalog.mjs';
import { normalizePromoCode } from '../../_lib/promos.mjs';
import { stripeModeFromKey, stripeRequest } from '../../_lib/stripe.mjs';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const res = await env.DB.prepare(`SELECT * FROM promo_codes ORDER BY active DESC, item_key ASC, code ASC`).all();
  return Response.json({ promos: res.results || [] }, { headers: adminHeaders() });
}

export async function onRequestPost({ request, env, fetchImpl = fetch }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: adminHeaders() });
  }

  const code = normalizePromoCode(body.code);
  const itemKey = String(body.itemKey || '').trim();
  const discountType = body.discountType === 'percent_off' ? 'percent_off' : 'fixed_amount';
  const product = products[itemKey];
  const robot = !product ? lookupRobot(itemKey) : null;
  const basePriceCents = product && typeof product.price === 'number'
    ? product.price
    : robot?.forSale && typeof robot.base === 'number'
      ? robot.base * 100
      : null;
  const catalogEntry = stripeCatalog[itemKey];

  if (!code || code.length < 3) {
    return Response.json({ error: 'Code must be at least 3 letters/numbers.' }, { status: 400, headers: adminHeaders() });
  }
  if (!basePriceCents || !catalogEntry || basePriceCents <= 0) {
    return Response.json({ error: 'Select a priced product for this coupon code.' }, { status: 400, headers: adminHeaders() });
  }

  let amountOffCents = null;
  let percentOff = null;
  let targetPriceCents = null;

  if (discountType === 'percent_off') {
    const pct = Number(body.percentOff);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      return Response.json({ error: 'percentOff must be between 1 and 100.' }, { status: 400, headers: adminHeaders() });
    }
    percentOff = Math.round(pct * 100) / 100;
    targetPriceCents = Math.max(0, basePriceCents - Math.round((basePriceCents * percentOff) / 100));
  } else {
    let off = Number.isInteger(body.amountOffCents) ? body.amountOffCents : Math.round(Number(body.amountOffDollars || 0) * 100);
    if ((!off || off <= 0) && body.targetPriceDollars !== undefined && body.targetPriceDollars !== '') {
      const target = Math.round(Number(body.targetPriceDollars) * 100);
      if (Number.isFinite(target) && target >= 0 && target < basePriceCents) {
        off = basePriceCents - target;
      }
    }
    if (!Number.isInteger(off) || off <= 0 || off > basePriceCents) {
      return Response.json({ error: `Discount must be between $0.01 and $${(basePriceCents / 100).toFixed(2)}.` }, { status: 400, headers: adminHeaders() });
    }
    amountOffCents = off;
    targetPriceCents = basePriceCents - off;
  }

  const maxRedemptions = body.maxRedemptions ? parseInt(body.maxRedemptions, 10) : null;
  const label = String(body.label || '').trim().slice(0, 120) ||
    (discountType === 'percent_off' ? `${percentOff}% off ${catalogEntry.name}` : `${catalogEntry.name} — $${(targetPriceCents / 100).toFixed(targetPriceCents % 100 ? 2 : 0)}`);

  const existing = await env.DB.prepare(`SELECT code FROM promo_codes WHERE code = ? LIMIT 1`).bind(code).first();
  if (existing) {
    return Response.json({ error: `Code ${code} already exists.` }, { status: 409, headers: adminHeaders() });
  }

  let stripeCouponId = null;
  let stripePromotionCodeId = null;
  const secretKey = typeof env?.STRIPE_SECRET_KEY === 'string' ? env.STRIPE_SECRET_KEY.trim() : '';
  const mode = stripeModeFromKey(secretKey);
  if (mode === 'live' && catalogEntry.stripeProductId) {
    try {
      const couponParams = {
        duration: 'once',
        name: `${code} · ${catalogEntry.name}`,
        applies_to: { products: [catalogEntry.stripeProductId] },
        metadata: { source: 'shop-v3', item_key: itemKey, sku: catalogEntry.sku || '' },
      };
      if (discountType === 'percent_off') {
        couponParams.percent_off = percentOff;
      } else {
        couponParams.amount_off = amountOffCents;
        couponParams.currency = 'usd';
      }
      if (Number.isInteger(maxRedemptions) && maxRedemptions > 0) {
        couponParams.max_redemptions = maxRedemptions;
      }
      const coupon = await stripeRequest(secretKey, '/coupons', { method: 'POST', form: couponParams, fetchImpl });
      stripeCouponId = coupon.id;

      const promoParams = {
        code,
        active: true,
        promotion: { type: 'coupon', coupon: coupon.id },
        metadata: { source: 'shop-v3', item_key: itemKey, sku: catalogEntry.sku || '' },
      };
      if (Number.isInteger(maxRedemptions) && maxRedemptions > 0) {
        promoParams.max_redemptions = maxRedemptions;
      }
      const promo = await stripeRequest(secretKey, '/promotion_codes', { method: 'POST', form: promoParams, fetchImpl });
      stripePromotionCodeId = promo.id;
    } catch (err) {
      return Response.json({ error: `Stripe promo sync failed: ${err.message}` }, { status: 502, headers: adminHeaders() });
    }
  }

  await env.DB.prepare(
    `INSERT INTO promo_codes (
      code, item_key, stripe_coupon_id, stripe_promotion_code_id,
      discount_type, amount_off_cents, percent_off, target_price_cents,
      label, active, max_redemptions
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  )
    .bind(
      code, itemKey, stripeCouponId, stripePromotionCodeId,
      discountType, amountOffCents, percentOff, targetPriceCents,
      label, Number.isInteger(maxRedemptions) && maxRedemptions > 0 ? maxRedemptions : null
    )
    .run();

  const created = await env.DB.prepare(`SELECT * FROM promo_codes WHERE code = ? LIMIT 1`).bind(code).first();
  return Response.json({ promo: created }, { status: 201, headers: adminHeaders() });
}
