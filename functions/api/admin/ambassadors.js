import { adminHeaders, requireAdmin, getAdminActor } from '../../_lib/admin.mjs';
import { ambassadorPolicy, commissionStatus, listAmbassadorSales, readAmbassadorSale, readAmbassadorRenewal } from '../../_lib/ambassadors.mjs';
import { reconcileInitialAccess, refreshRenewalPayment } from '../../_lib/ambassador-access.mjs';
const json = (body, status = 200) => Response.json(body, { status, headers: adminHeaders() });
// A conditional guard also rechecks payment/refund and buyer identity at write time.
const SALE_GUARD=`EXISTS (SELECT 1 FROM orders o WHERE o.id=ambassador_sales.order_id AND o.stripe_mode='live' AND o.status='paid' AND o.fulfillment_status!='canceled'
  AND (ambassador_sales.requires_delivery=0 OR o.fulfillment_status='delivered')
  AND (ambassador_sales.requires_invoice=0 OR ambassador_sales.initial_invoice_verified=1)
  AND ambassador_sales.payment_review_required=0 AND COALESCE(o.amount_refunded_cents,0)=0 AND COALESCE(o.discount_cents,0)=0
  AND o.total_cents-o.shipping_cents-o.tax_cents>=o.subtotal_cents
  AND (o.heartbadge_member_ref IS NULL OR o.heartbadge_member_ref!=ambassador_sales.member_ref))`;
const RENEWAL_GUARD=`ambassador_access_renewals.payment_review_required=0 AND ambassador_access_renewals.amount_refunded_cents=0
  AND EXISTS (SELECT 1 FROM ambassador_sales a JOIN orders o ON o.id=a.order_id WHERE a.order_id=ambassador_access_renewals.order_id
  AND a.initial_invoice_verified=1 AND a.review_state!='rejected' AND a.payment_review_required=0
  AND o.status='paid' AND o.stripe_mode='live' AND COALESCE(o.amount_refunded_cents,0)=0
  AND (o.heartbadge_member_ref IS NULL OR o.heartbadge_member_ref!=a.member_ref))`;
export async function handleAdminAmbassadors({ request, env, nowMs = Date.now(), fetchImpl = fetch }) {
  const denied = await requireAdmin(request, env, { fetchImpl });
  if (denied) return denied;
  try {
    if (request.method === 'PATCH') {
      if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'Invalid request origin.' }, 403);
      const body = await request.json().catch(() => null);
      const entryId=body?.entryId||body?.orderId;
      if (typeof entryId!=='string'||!['approve','reject','record_paid','verify_payment'].includes(body.action)) return json({ error: 'Invalid review.' }, 400);
      const renewal=body.kind==='access_renewal';
      const read=()=>renewal?readAmbassadorRenewal(env.DB,entryId):readAmbassadorSale(env.DB,entryId);
      let row=await read();
      if(!row)return json({error:'Referral sale not found.'},404);
      // Stripe subscriptions lack the ordinary Checkout PaymentIntent. Resolve the specific first invoice,
      // or recheck the specific renewal invoice immediately before approval/settlement.
      if(body.action==='verify_payment'||['approve','record_paid'].includes(body.action)&&(renewal||row.requires_invoice)){
        const ok=renewal?await refreshRenewalPayment({env,invoiceId:entryId,fetchImpl})
          :await reconcileInitialAccess({env,orderId:entryId,fetchImpl});
        if(!ok)return json({error:'Stripe invoice payment could not be verified; commission is on hold.'},409);
        row=await read();
        if(body.action==='verify_payment')return json({ok:true,policy:ambassadorPolicy(env,nowMs),sales:await listAmbassadorSales(env.DB,{nowMs})});
      }
      const status=commissionStatus(row,nowMs),actor=await getAdminActor(request,env);
      const table=renewal?'ambassador_access_renewals':'ambassador_sales';
      const key=renewal?'invoice_id':'order_id';
      const guard=renewal?RENEWAL_GUARD:SALE_GUARD;
      if(body.action==='record_paid'){
        const ref=String(body.settlementRef||'').trim();
        if(status!=='approved'||body.confirmReviewed!==true||!ref||ref.length>120)return json({error:'Approved, reviewed sale and external USD settlement reference required.'},409);
        const result=await env.DB.prepare(`UPDATE ${table} SET review_state='paid',settlement_ref=?,settled_at=datetime('now'),reviewed_by=?,reviewed_at=datetime('now')
          WHERE ${key}=? AND review_state='approved' AND ${guard}`).bind(ref,actor,entryId).run();
        if(!result.meta?.changes)return json({error:'Sale changed; refresh before reviewing.'},409);
      }else{
        const approve=body.action==='approve';
        if((approve&&(status!=='pending_review'||body.confirmReviewed!==true))||(!approve&&!['pending','approved'].includes(row.review_state)))return json({error:'Sale is not eligible for this review action.'},409);
        const result=await env.DB.prepare(`UPDATE ${table} SET review_state=?,reviewed_by=?,reviewed_at=datetime('now')
          WHERE ${key}=? AND review_state=? AND (?=0 OR (${guard}))`).bind(approve?'approved':'rejected',actor,entryId,row.review_state,Number(approve)).run();
        if(!result.meta?.changes)return json({error:'Sale changed; refresh before reviewing.'},409);
      }
    }
    return json({ok:true,policy:ambassadorPolicy(env,nowMs),sales:await listAmbassadorSales(env.DB,{nowMs})});
  }catch(err){
    console.error('ambassador_admin_unavailable',err.message);
    return json({error:'Ambassador review is temporarily unavailable.'},503);
  }
}
export const onRequestGet=handleAdminAmbassadors;
export const onRequestPatch=handleAdminAmbassadors;
