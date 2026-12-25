import { adminHeaders, requireAdmin, getAdminActor } from '../../_lib/admin.mjs';
import { ambassadorPolicy, commissionStatus, listAmbassadorSales, readAmbassadorSale } from '../../_lib/ambassadors.mjs';
const json = (body, status = 200) => Response.json(body, { status, headers: adminHeaders() });
export async function handleAdminAmbassadors({ request, env, nowMs = Date.now(), fetchImpl = fetch }) {
  const denied = await requireAdmin(request, env, { fetchImpl });
  if (denied) return denied;
  try {
    if (request.method === 'PATCH') {
      if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'Invalid request origin.' }, 403);
      const body = await request.json().catch(() => null);
      if (!body?.orderId || !['approve','reject','record_paid'].includes(body.action)) return json({ error: 'Invalid review.' }, 400);
      const row = await readAmbassadorSale(env.DB, body.orderId);
      if (!row) return json({ error: 'Referral sale not found.' }, 404);
      const status = commissionStatus(row, nowMs);
      const actor = await getAdminActor(request, env);
      if (body.action === 'record_paid') {
        const ref = String(body.settlementRef || '').trim();
        if (status !== 'approved' || body.confirmReviewed !== true || !ref || ref.length > 120) return json({ error: 'Approved, reviewed sale and external USD settlement reference required.' }, 409);
        // Nothing is transferred: this records a payout already completed outside the shop.
        const result = await env.DB.prepare(`UPDATE ambassador_sales SET review_state='paid', settlement_ref=?, settled_at=datetime('now'), reviewed_by=?, reviewed_at=datetime('now')
          WHERE order_id=? AND review_state='approved' AND EXISTS (SELECT 1 FROM orders o WHERE o.id=ambassador_sales.order_id AND o.stripe_mode='live' AND o.status='paid' AND o.fulfillment_status='delivered' AND COALESCE(o.amount_refunded_cents,0)=0 AND COALESCE(o.discount_cents,0)=0 AND o.total_cents-o.shipping_cents-o.tax_cents>=o.subtotal_cents AND (o.heartbadge_member_ref IS NULL OR o.heartbadge_member_ref!=ambassador_sales.member_ref))`).bind(ref, actor, row.order_id).run();
        if (!result.meta?.changes) return json({ error: 'Sale changed; refresh before reviewing.' }, 409);
      } else {
        const approve = body.action === 'approve';
        if ((approve && (status !== 'pending_review' || body.confirmReviewed !== true)) || (!approve && !['pending','approved'].includes(row.review_state))) return json({ error: 'Sale is not eligible for this review action.' }, 409);
        const result = await env.DB.prepare(`UPDATE ambassador_sales SET review_state=?, reviewed_by=?, reviewed_at=datetime('now')
          WHERE order_id=? AND review_state=? AND (?=0 OR EXISTS (SELECT 1 FROM orders o WHERE o.id=ambassador_sales.order_id AND o.stripe_mode='live' AND o.status='paid' AND o.fulfillment_status='delivered' AND COALESCE(o.amount_refunded_cents,0)=0 AND COALESCE(o.discount_cents,0)=0 AND o.total_cents-o.shipping_cents-o.tax_cents>=o.subtotal_cents AND (o.heartbadge_member_ref IS NULL OR o.heartbadge_member_ref!=ambassador_sales.member_ref)))`).bind(approve ? 'approved' : 'rejected', actor, row.order_id, row.review_state, approve ? 1 : 0).run();
        if (!result.meta?.changes) return json({ error: 'Sale changed; refresh before reviewing.' }, 409);
      }
    }
    return json({ ok: true, policy: ambassadorPolicy(env, nowMs), sales: await listAmbassadorSales(env.DB, { nowMs }) });
  } catch (err) {
    console.error('ambassador_admin_unavailable', err.message);
    return json({ error: 'Ambassador review is temporarily unavailable.' }, 503);
  }
}
export const onRequestGet = handleAdminAmbassadors;
export const onRequestPatch = handleAdminAmbassadors;
