import { adminHeaders, requireAdmin } from '../../../_lib/admin.mjs';
import { normalizePromoCode } from '../../../_lib/promos.mjs';
import { stripeModeFromKey, stripeRequest } from '../../../_lib/stripe.mjs';

export async function onRequestPatch({ request, env, params, fetchImpl = fetch }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const code = normalizePromoCode(params?.code || '');
  const existing = await env.DB.prepare(`SELECT * FROM promo_codes WHERE code = ? LIMIT 1`).bind(code).first();
  if (!existing) {
    return Response.json({ error: 'Promo code not found.' }, { status: 404, headers: adminHeaders() });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: adminHeaders() });
  }

  const nextActive = body.active !== undefined ? (body.active ? 1 : 0) : existing.active;
  const nextLabel = body.label !== undefined ? String(body.label || '').trim().slice(0, 120) : existing.label;

  const secretKey = typeof env?.STRIPE_SECRET_KEY === 'string' ? env.STRIPE_SECRET_KEY.trim() : '';
  const mode = stripeModeFromKey(secretKey);
  if (mode === 'live' && existing.stripe_promotion_code_id && body.active !== undefined) {
    try {
      await stripeRequest(secretKey, `/promotion_codes/${encodeURIComponent(existing.stripe_promotion_code_id)}`, {
        method: 'POST',
        form: { active: Boolean(nextActive) },
        fetchImpl,
      });
    } catch (err) {
      return Response.json({ error: `Stripe promotion code update failed: ${err.message}` }, { status: 502, headers: adminHeaders() });
    }
  }

  await env.DB.prepare(`UPDATE promo_codes SET active = ?, label = ?, updated_at = datetime('now') WHERE code = ?`)
    .bind(nextActive, nextLabel, code)
    .run();

  const updated = await env.DB.prepare(`SELECT * FROM promo_codes WHERE code = ? LIMIT 1`).bind(code).first();
  return Response.json({ promo: updated }, { headers: adminHeaders() });
}
