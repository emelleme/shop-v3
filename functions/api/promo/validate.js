import { products } from '../../../dist/model.mjs';
import { validatePromoForItem } from '../../_lib/promos.mjs';

export async function handleValidatePromo({ request, env, nowMs = Date.now() }) {
  if (!env?.DB) {
    return Response.json({ error: 'Database is not configured.' }, { status: 503 });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const itemKey = typeof body?.itemKey === 'string' ? body.itemKey.trim() : '';
  const code = typeof body?.code === 'string' ? body.code : '';
  const product = products[itemKey];
  if (!product || typeof product.price !== 'number' || product.price <= 0) {
    return Response.json({ error: 'This product is not eligible for a coupon code.' }, { status: 400 });
  }

  const result = await validatePromoForItem(env.DB, {
    itemKey,
    code,
    unitAmountCents: product.price,
    nowMs,
  });

  if (!result.ok) {
    return Response.json({ valid: false, error: result.error }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const { stripeCouponId: _c, stripePromotionCodeId: _p, ...publicPromo } = result.promo;
  return Response.json({ valid: true, promo: publicPromo }, { headers: { 'Cache-Control': 'no-store' } });
}

export function onRequestPost(context) {
  return handleValidatePromo(context);
}
