// Initial Access invoice and first 12 billing months of the same subscription.
// No transfer of funds; each paid invoice produces at most one reviewable ledger entry.
import { readAmbassadorSale, readAmbassadorRenewal } from './ambassadors.mjs';
import { stripeRequest } from './stripe.mjs';

const idOf = v => typeof v==='string'?v:v?.id||null;
const stripeId = (v,prefix) => { const id=idOf(v);return typeof id==='string'&&id.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(id)?id:null; };
const subscriptionOf = invoice => stripeId(invoice?.parent?.subscription_details?.subscription || invoice?.subscription,'sub_');
const itemOf = line => stripeId(line?.parent?.subscription_item_details?.subscription_item || line?.subscription_item,'si_');
const isProration = line => Boolean(line?.parent?.subscription_item_details?.proration || line?.proration);
const paidAt = invoice => Number.isInteger(invoice.status_transitions?.paid_at)?invoice.status_transitions.paid_at:null;
const yearAfter = sec => {
  const d=new Date(sec*1000),month=d.getUTCMonth();
  d.setUTCFullYear(d.getUTCFullYear()+1);
  if(d.getUTCMonth()!==month)d.setUTCDate(0);
  return Math.floor(d.getTime()/1000);
};
const hasDiscount = invoice => (invoice.total_discount_amounts||[]).some(v=>Number(v.amount)>0)
  || (invoice.lines?.data||[]).some(l=>(l.discount_amounts||[]).some(v=>Number(v.amount)>0));

async function getInvoice(env, invoiceId, fetchImpl) {
  return stripeRequest(env.STRIPE_SECRET_KEY, '/invoices/'+encodeURIComponent(invoiceId), {fetchImpl});
}
async function getVerifiedPayment(env, invoice, fetchImpl) {
  if(invoice.status!=='paid' || invoice.livemode!==true || invoice.currency!=='usd' ||
     !Number.isSafeInteger(invoice.amount_paid) || invoice.amount_paid<=0 || invoice.amount_paid!==invoice.total ||
     invoice.paid_out_of_band===true || !paidAt(invoice))return null;
  let paymentIntentId=stripeId(invoice.payment_intent,'pi_');
  if(!paymentIntentId){
    const payments=await stripeRequest(env.STRIPE_SECRET_KEY,'/invoice_payments?invoice='+encodeURIComponent(invoice.id)+'&status=paid&limit=10',{fetchImpl});
    const rows=(payments.data||[]).filter(p=>p.status==='paid'&&idOf(p.invoice)===invoice.id&&p.livemode===true);
    if(payments.has_more||rows.length!==1||rows[0].amount_paid!==invoice.amount_paid)return null;
    paymentIntentId=stripeId(rows[0].payment?.payment_intent,'pi_');
  }
  if(!paymentIntentId)return null;
  const intent=await stripeRequest(env.STRIPE_SECRET_KEY,'/payment_intents/'+encodeURIComponent(paymentIntentId)+'?expand%5B%5D=latest_charge',{fetchImpl});
  const charge=intent.latest_charge;
  if(intent.id!==paymentIntentId || intent.livemode!==true || intent.status!=='succeeded' || intent.currency!=='usd' ||
     intent.amount_received!==invoice.amount_paid || !charge || typeof charge!=='object' || charge.paid!==true ||
     charge.livemode!==true || charge.currency!=='usd' || charge.amount!==invoice.amount_paid)return null;
  return {paymentIntentId, amountRefunded:Number(charge.amount_refunded)||0, disputed:charge.disputed===true,
    fullyRefunded:charge.refunded===true||Number(charge.amount_refunded)>=charge.amount};
}
function recurringLine(invoice, sale) {
  const lines=invoice.lines?.data||[];
  if(invoice.lines?.has_more)return null;
  const matches=lines.filter(l=>itemOf(l)&&!isProration(l)&&l.amount===sale.access_price_cents
    && l.quantity===1 && Number.isInteger(l.period?.start)&&Number.isInteger(l.period?.end));
  return matches.length===1?matches[0]:null;
}
export async function reconcileInitialAccess({env,orderId,session=null,fetchImpl=fetch}) {
  let sale=await readAmbassadorSale(env.DB,orderId);
  if(!sale?.requires_invoice||sale.stripe_mode!=='live'||sale.order_status!=='paid')return false;
  if(!session&&!sale.first_invoice_id){
    if(!stripeId(sale.stripe_session_id,'cs_'))return false;
    session=await stripeRequest(env.STRIPE_SECRET_KEY,'/checkout/sessions/'+encodeURIComponent(sale.stripe_session_id),{fetchImpl});
    if(session.id!==sale.stripe_session_id||session.livemode!==true||session.mode!=='subscription'||session.payment_status!=='paid')return false;
  }
  const invoiceId=sale.first_invoice_id||stripeId(session?.invoice,'in_');
  const subscriptionId=sale.subscription_id||stripeId(session?.subscription,'sub_');
  if(!invoiceId||!subscriptionId)return false;
  if((session?.invoice&&stripeId(session.invoice,'in_')!==invoiceId)||(session?.subscription&&stripeId(session.subscription,'sub_')!==subscriptionId))return false;
  await env.DB.prepare(`UPDATE ambassador_sales SET first_invoice_id=COALESCE(first_invoice_id,?),subscription_id=COALESCE(subscription_id,?) WHERE order_id=?`).bind(invoiceId,subscriptionId,orderId).run();
  const invoice=await getInvoice(env,invoiceId,fetchImpl);
  if(invoice.id!==invoiceId||subscriptionOf(invoice)!==subscriptionId||invoice.billing_reason!=='subscription_create'||invoice.amount_paid!==sale.total_cents||hasDiscount(invoice))return false;
  const payment=await getVerifiedPayment(env,invoice,fetchImpl);
  if(!payment)return false;
  const access=sale.access_rate_bps>0?recurringLine(invoice,sale):null;
  if(sale.access_rate_bps>0&&!access)return false;
  await env.DB.prepare(`UPDATE orders SET stripe_payment_intent_id=COALESCE(stripe_payment_intent_id,?),
      amount_refunded_cents=MAX(COALESCE(amount_refunded_cents,0),?),
      status=CASE WHEN ? THEN 'refunded' ELSE status END WHERE id=? AND stripe_mode='live'`)
    .bind(payment.paymentIntentId,payment.amountRefunded,Number(payment.fullyRefunded),orderId).run();
  const linked=await env.DB.prepare('SELECT stripe_payment_intent_id FROM orders WHERE id=?').bind(orderId).first();
  if(linked?.stripe_payment_intent_id!==payment.paymentIntentId)return false;
  await env.DB.prepare(`UPDATE ambassador_sales SET subscription_item_id=COALESCE(subscription_item_id,?),access_start=COALESCE(access_start,?),
      access_end=COALESCE(access_end,?),initial_invoice_verified=1,payment_review_required=MAX(payment_review_required,?) WHERE order_id=?`)
    .bind(itemOf(access),access?.period.start??null,access?yearAfter(access.period.start):null,Number(payment.disputed),orderId).run();
  return true;
}

export async function recordAccessRenewal({env,invoice:hint,fetchImpl=fetch}) {
  if(hint.billing_reason!=='subscription_cycle')return null;
  const subscriptionId=subscriptionOf(hint),invoiceId=stripeId(hint.id,'in_');
  if(!subscriptionId||!invoiceId)return null;
  let record=await env.DB.prepare('SELECT order_id FROM ambassador_sales WHERE subscription_id=? AND access_rate_bps>0').bind(subscriptionId).first();
  if(!record){
    const hintedOrder=hint.parent?.subscription_details?.metadata?.order_id||hint.subscription_details?.metadata?.order_id;
    if(hintedOrder){
      const candidate=await readAmbassadorSale(env.DB,hintedOrder);
      if(candidate?.access_rate_bps>0&&candidate.requires_invoice&&candidate.stripe_mode==='live'){
        if(!await reconcileInitialAccess({env,orderId:candidate.order_id,fetchImpl}))throw new Error('Initial Access payment has not been verified yet.');
        record=await env.DB.prepare('SELECT order_id FROM ambassador_sales WHERE subscription_id=? AND access_rate_bps>0').bind(subscriptionId).first();
      }
    }
  }
  if(!record)return null;
  let sale=await readAmbassadorSale(env.DB,record.order_id);
  if(!sale.initial_invoice_verified){
    if(!await reconcileInitialAccess({env,orderId:sale.order_id,fetchImpl}))throw new Error('Initial Access payment has not been verified yet.');
    sale=await readAmbassadorSale(env.DB,sale.order_id);
  }
  // Annually billed Access covers the whole first year in its initial invoice.
  if(sale.access_sku!=='steadwell-access-monthly'||sale.order_status!=='paid'||sale.amount_refunded_cents>0||
    sale.payment_review_required||sale.review_state==='rejected'||sale.buyer_ref===sale.member_ref)return null;
  const invoice=await getInvoice(env,invoiceId,fetchImpl);
  if(invoice.id!==invoiceId||invoice.id===sale.first_invoice_id||subscriptionOf(invoice)!==subscriptionId||
     invoice.billing_reason!=='subscription_cycle'||hasDiscount(invoice)||invoice.amount_paid<=0||invoice.lines?.data?.length!==1)return null;
  const line=recurringLine(invoice,sale);
  if(!line||itemOf(line)!==sale.subscription_item_id||line.period.start<=sale.access_start||line.period.start>=sale.access_end)return null;
  const payment=await getVerifiedPayment(env,invoice,fetchImpl);
  if(!payment)throw new Error('Renewal payment verification is incomplete.');
  // Count at most eleven monthly renewals in addition to the first invoice.
  const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM ambassador_access_renewals WHERE order_id=?').bind(sale.order_id).first();
  if(count.n>=11)return null;
  const commission=Math.round(sale.access_price_cents*sale.access_rate_bps/10000);
  await env.DB.prepare(`INSERT OR IGNORE INTO ambassador_access_renewals
      (invoice_id,order_id,payment_intent_id,period_start,eligible_cents,rate_bps,commission_cents,paid_at,amount_refunded_cents,payment_review_required)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM ambassador_access_renewals WHERE order_id=?)<11`)
    .bind(invoiceId,sale.order_id,payment.paymentIntentId,line.period.start,sale.access_price_cents,sale.access_rate_bps,commission,
      new Date(paidAt(invoice)*1000).toISOString(),payment.amountRefunded,Number(payment.disputed),sale.order_id).run();
  return sale.order_id;
}
export async function applyAmbassadorPaymentReview(db, { paymentIntentId, amountRefunded=0, disputed=false }) {
  if(!stripeId(paymentIntentId,'pi_'))return null;
  const renewal=await db.prepare('SELECT order_id FROM ambassador_access_renewals WHERE payment_intent_id=?').bind(paymentIntentId).first();
  if(renewal){
    await db.prepare(`UPDATE ambassador_access_renewals SET amount_refunded_cents=MAX(amount_refunded_cents,?),payment_review_required=MAX(payment_review_required,?) WHERE payment_intent_id=?`).bind(amountRefunded,Number(disputed),paymentIntentId).run();
    return renewal.order_id;
  }
  if(disputed)await db.prepare(`UPDATE ambassador_sales SET payment_review_required=1 WHERE order_id IN (SELECT id FROM orders WHERE stripe_payment_intent_id=? AND stripe_mode='live')`).bind(paymentIntentId).run();
  return null;
}

// Recheck refunds and disputes against Stripe immediately before approving or recording settlement.
export async function refreshRenewalPayment({env,invoiceId,fetchImpl=fetch}){
  const row=await readAmbassadorRenewal(env.DB,invoiceId);
  if(!row)return false;
  const invoice=await getInvoice(env,invoiceId,fetchImpl);
  if(invoice.id!==invoiceId||invoice.billing_reason!=='subscription_cycle'||hasDiscount(invoice))return false;
  const payment=await getVerifiedPayment(env,invoice,fetchImpl);
  if(!payment||payment.paymentIntentId!==row.payment_intent_id)return false;
  await applyAmbassadorPaymentReview(env.DB,payment);
  return true;
}
