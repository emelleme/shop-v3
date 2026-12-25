import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { ambassadorPolicy, quoteAmbassadorCommission, commissionStatus, joinAmbassador, readAmbassadorSale, readAmbassadorRenewal } from './functions/_lib/ambassadors.mjs';
import { handleMemberAmbassador } from './functions/api/member/ambassador.js';
import { handleAdminAmbassadors } from './functions/api/admin/ambassadors.js';
import { handleCreateCheckout } from './functions/api/checkout.js';
import { handleStripeWebhook } from './functions/api/stripe/webhook.js';
import { mintHeartCodeSessionCookie } from './functions/_lib/heartbadge.mjs';
import { computeStripeSignature } from './functions/_lib/stripe.mjs';
import { seed } from './dist/model.mjs';

const date = Date.parse('2026-12-26T12:00:00Z');
const afterHold = Date.parse('2027-01-20T00:00:00Z');
const origin = 'https://shop.steadwell.solutions';
const config = { STRIPE_SECRET_KEY:'sk_live_mock', STRIPE_WEBHOOK_SECRET:'whsec_mock',
  HEARTBADGE_SESSION_SECRET:'test-session-secret-not-production', ADMIN_API_TOKEN:'test-admin-token',
  SITE_URL:origin, AMBASSADOR_PROGRAM_ENABLED:'true',
  AMBASSADOR_APPROVED_SKUS:'cora-th-01,steadwell-sight,steadwell-sound,steadwell-access,roboparty-rp1',
  AMBASSADOR_STANDARD_RATE_BPS:'2500' };
function realDb(){
  const raw=new DatabaseSync(':memory:');
  for(const name of readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort())raw.exec(readFileSync('migrations/'+name,'utf8'));
  const wrap=(sql,args=[])=>({bind:(...values)=>wrap(sql,values), first:async()=>raw.prepare(sql).get(...args)||null,
    all:async()=>({results:raw.prepare(sql).all(...args)}),run:async()=>({meta:raw.prepare(sql).run(...args)})});
  return { raw, prepare:sql=>wrap(sql) };
}
const item=(sku, unitAmountCents, extra={})=>({sku,unitAmountCents,quantity:1,...extra});
test('policy is fail closed, Eastern cutoff is exact, commission basis integer and approved only',()=>{
  assert.equal(ambassadorPolicy({},date).enabled,false);
  assert.equal(ambassadorPolicy({...config,AMBASSADOR_APPROVED_SKUS:''},date).enabled,false);
  const p=ambassadorPolicy(config,date);
  assert.equal(p.rateBps,2500);
  assert.equal(ambassadorPolicy(config,Date.parse('2027-01-01T04:59:59Z')).rateBps,2500);
  assert.equal(ambassadorPolicy(config,Date.parse('2027-01-01T05:00:00Z')).rateBps,2500);
  assert.equal(ambassadorPolicy({...config,AMBASSADOR_STANDARD_RATE_BPS:'0'},afterHold).enabled,false);
  assert.equal(ambassadorPolicy({...config,STRIPE_SECRET_KEY:'sk_test_mock'},date).enabled,false);
  const order={checkoutMode:'payment',items:[item('cora-th-01',49900),item('steadwell-sound',29900),item('roboparty-rp1',4500000),item('steadwell-sight-lens',6000)]};
  assert.equal(quoteAmbassadorCommission(order,p).commissionCents,19950);
  const mixed=quoteAmbassadorCommission({checkoutMode:'subscription',hasShippable:true,items:[item('steadwell-sight',49900),item('steadwell-sound',29900),item('steadwell-access-monthly',699,{shippable:false})]},p);
  assert.equal(mixed.commissionCents,4990+7475+175);
  assert.deepEqual(mixed.lines.map(l=>l.rateBps),[1000,2500,2500]);
  assert.equal(mixed.accessRateBps,2500);
  assert.equal(quoteAmbassadorCommission({checkoutMode:'subscription',hasShippable:false,items:[item('steadwell-access-yearly',6999,{shippable:false})]},p).commissionCents,1750);
  assert.equal(quoteAmbassadorCommission({checkoutMode:'payment',items:[item('roboparty-rp1',4500000)]},p),null);
  assert.equal(quoteAmbassadorCommission({...order,items:[item('cora-th-01',49900,{promoCode:'FOUNDER37',discountCents:20000})]},p),null);
  assert.equal(quoteAmbassadorCommission({...order,checkoutMode:'subscription'},p).requiresInvoice,true);
});
async function cookie(env,memberRef){
  const [,raw]=await mintHeartCodeSessionCookie(new Request(origin),env,{memberRef,displayId:memberRef.slice(0,14),expiresAt:new Date(Date.now()+3600000).toISOString()});
  return raw.split(';')[0];
}
const memberReq=(cookie,method='GET',body=null)=>new Request(origin+'/api/member/ambassador',{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
const adminReq=(method='GET',body=null)=>new Request(origin+'/api/admin/ambassadors',{method,headers:{Authorization:'Bearer test-admin-token',Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
test('real SQLite migration, referral enrollment, private member view, real checkout/webhook, review and manual settlement',async()=>{
  const DB=realDb(),env={...config,DB};
  const alice=await cookie(env,'mr_alice'),bob=await cookie(env,'mr_bob');
  const denied=await handleMemberAmbassador({request:memberReq(''),env,nowMs:date});
  assert.equal(denied.status,401);
  const joined=await handleMemberAmbassador({request:memberReq(alice,'POST',{accept:true}),env,nowMs:date});
  assert.equal(joined.status,200);
  const {referralCode}=await joined.json();assert.match(referralCode,/^[0-9a-f]{32}$/);
  const duplicate=await joinAmbassador(DB,{memberRef:'mr_alice'});
  assert.equal(duplicate.referral_code,referralCode);
  const checkout=async buyer=>{
    const request=new Request(origin+'/api/checkout',{method:'POST',headers:{'Content-Type':'application/json',Cookie:buyer||''},body:JSON.stringify({build:seed(),referralCode,commissionCents:999999,rateBps:9999})});
    const response=await handleCreateCheckout({request,env,nowMs:date,fetchImpl:async()=>Response.json({id:'cs_live_'+crypto.randomUUID(),url:'https://checkout.stripe.com/test'})});
    assert.equal(response.status,200);return response.json();
  };
  const self=await checkout(alice);assert.equal(await readAmbassadorSale(DB,self.orderId),null);
  const purchase=await checkout(bob);
  let sale=await readAmbassadorSale(DB,purchase.orderId);
  assert.equal(sale.commission_cents,12475);
  assert.equal(commissionStatus(sale,date),'awaiting_payment');
  const webhook=async(type,obj)=>{
    const body=JSON.stringify({id:'evt_'+crypto.randomUUID(),type,livemode:true,data:{object:obj}});
    const nowSeconds=Math.floor(Date.now()/1000);
    const sig=await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET,String(nowSeconds),body);
    const req=new Request(origin+'/api/stripe/webhook',{method:'POST',headers:{'stripe-signature':`t=${nowSeconds},v1=${sig}`},body});
    const res=await handleStripeWebhook({request:req,env,nowSeconds});
    assert.equal(res.status,200);
  };
  await webhook('checkout.session.completed',{id:purchase.sessionId,payment_status:'paid',mode:'payment',payment_intent:'pi_purchase',amount_total:54800,customer_details:{email:'private@example.com',name:'Private Customer'},total_details:{amount_discount:0,amount_tax:0,amount_shipping:4900}});
  DB.raw.prepare("UPDATE orders SET paid_at='2026-12-26 12:00:00',fulfillment_status='delivered' WHERE id=?").run(purchase.orderId);
  sale=await readAmbassadorSale(DB,purchase.orderId);
  assert.equal(commissionStatus(sale,date),'on_hold');
  assert.equal(commissionStatus(sale,afterHold),'pending_review');
  const aliceView=await (await handleMemberAmbassador({request:memberReq(alice),env,nowMs:afterHold})).json();
  assert.equal(aliceView.totals.pendingCents,12475);
  assert.equal(aliceView.sales.length,1);
  assert.equal(JSON.stringify(aliceView).includes('private@example.com'),false);
  const bobView=await (await handleMemberAmbassador({request:memberReq(bob),env,nowMs:afterHold})).json();
  assert.equal(bobView.sales.length,0);
  const noAdmin=await handleAdminAmbassadors({request:memberReq(bob),env,nowMs:afterHold});
  assert.equal(noAdmin.status,403);
  const approve=await handleAdminAmbassadors({request:adminReq('PATCH',{orderId:purchase.orderId,action:'approve',confirmReviewed:true}),env,nowMs:afterHold});
  assert.equal(approve.status,200,await approve.clone().text());
  assert.equal((await approve.json()).sales[0].status,'approved');
  const recorded=await handleAdminAmbassadors({request:adminReq('PATCH',{orderId:purchase.orderId,action:'record_paid',confirmReviewed:true,settlementRef:'ACH-001'}),env,nowMs:afterHold});
  assert.equal(recorded.status,200,await recorded.clone().text());
  assert.equal((await recorded.json()).sales[0].status,'paid');
  await webhook('charge.refunded',{id:'ch_refund',payment_intent:'pi_purchase',amount:54800,amount_refunded:1000,refunded:false});
  assert.equal(commissionStatus(await readAmbassadorSale(DB,purchase.orderId),afterHold),'settlement_review');
  DB.raw.close();
});

test('Access first invoice and twelve-month recurring ledger: no shipping hold, renewal idempotency, refunds, and expiration',async()=>{
  const DB=realDb(),env={...config,DB};
  const alice=await cookie(env,'mr_access_referrer'),bob=await cookie(env,'mr_access_buyer');
  const {referral_code:referralCode}=await joinAmbassador(DB,{memberRef:'mr_access_referrer'});
  const invoices=new Map(), intents=new Map();
  const start=Date.parse('2026-12-26T12:00:00Z')/1000;
  const sub='sub_access_monthly', subscriptionItem='si_access_monthly';
  const period=(n)=>Date.UTC(2026,11+n,26,12)/1000;
  function addInvoice(n,{annual=false,discount=0,refunded=0}={}){
    const invoiceId='in_access_'+(annual?'annual_':'monthly_')+n;
    const paymentIntentId='pi_'+invoiceId;
    const price=annual?6999:699, subId=annual?'sub_access_annual':sub, si=annual?'si_access_annual':subscriptionItem;
    const invoice={id:invoiceId,livemode:true,billing_reason:n===0?'subscription_create':'subscription_cycle',status:'paid',currency:'usd',
      subscription:subId,amount_paid:price-discount,total:price-discount,status_transitions:{paid_at:period(n)},
      total_discount_amounts:discount?[{amount:discount}]:[],
      lines:{has_more:false,data:[{amount:price,quantity:1,period:{start:period(n),end:period(n+(annual?12:1))},parent:{subscription_item_details:{subscription_item:si,proration:false}}}]}};
    invoices.set(invoiceId,invoice);
    intents.set(paymentIntentId,{id:paymentIntentId,livemode:true,status:'succeeded',currency:'usd',amount_received:price-discount,
      latest_charge:{id:'ch_'+invoiceId,livemode:true,paid:true,currency:'usd',amount:price-discount,amount_refunded:refunded,refunded:refunded===price,disputed:false}});
    return invoice;
  }
  const fetchImpl=async url=>{
    const u=new URL(url);
    if(u.pathname==='/v1/checkout/sessions')return Response.json({id:'cs_live_'+crypto.randomUUID().replaceAll('-',''),url:'https://checkout.stripe.com/test'});
    if(u.pathname.startsWith('/v1/invoices/'))return Response.json(invoices.get(u.pathname.split('/').at(-1))||{});
    if(u.pathname==='/v1/invoice_payments'){
      const invoice=invoices.get(u.searchParams.get('invoice'));
      return Response.json({has_more:false,data:[{invoice:invoice.id,livemode:true,status:'paid',amount_paid:invoice.amount_paid,payment:{payment_intent:'pi_'+invoice.id}}]});
    }
    if(u.pathname.startsWith('/v1/payment_intents/'))return Response.json(intents.get(u.pathname.split('/').at(-1))||{});
    throw Error('Unexpected mock URL '+u.pathname);
  };
  async function checkout(annual=false){
    const body={build:{main:'terminal',owned:true,brain:'access',accessPlan:annual?'yearly':'monthly',extras:[]},referralCode};
    const res=await handleCreateCheckout({request:new Request(origin+'/api/checkout',{method:'POST',headers:{'Content-Type':'application/json',Cookie:bob},body:JSON.stringify(body)}),env,nowMs:date,fetchImpl});
    assert.equal(res.status,200);return res.json();
  }
  async function webhook(type,obj,id='evt_'+crypto.randomUUID()){
    const payload=JSON.stringify({id,type,livemode:true,data:{object:obj}});
    const nowSeconds=Math.floor(Date.now()/1000);
    const sig=await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET,String(nowSeconds),payload);
    const res=await handleStripeWebhook({request:new Request(origin+'/api/stripe/webhook',{method:'POST',headers:{'stripe-signature':`t=${nowSeconds},v1=${sig}`},body:payload}),env,nowSeconds,fetchImpl});
    assert.equal(res.status,200,await res.clone().text());
  }
  const initial=addInvoice(0), purchase=await checkout();
  await webhook('checkout.session.completed',{id:purchase.sessionId,mode:'subscription',payment_status:'paid',subscription:sub,invoice:initial.id,amount_total:699,total_details:{amount_discount:0,amount_tax:0}});
  DB.raw.prepare("UPDATE orders SET paid_at='2026-12-26 12:00:00' WHERE id=?").run(purchase.orderId);
  let sale=await readAmbassadorSale(DB,purchase.orderId);
  assert.equal(sale.commission_cents,175);
  assert.equal(sale.initial_invoice_verified,1);
  assert.equal(sale.access_start,start);
  assert.equal(sale.access_end,period(12));
  assert.equal(sale.requires_delivery,0);
  assert.equal(commissionStatus(sale,afterHold),'pending_review');
  // Renewals continue at snapshotted rate even when new enrollment is paused.
  env.AMBASSADOR_PROGRAM_ENABLED='false';env.AMBASSADOR_STANDARD_RATE_BPS='0';
  const renewal=addInvoice(1), eventId='evt_renewal_1';
  await webhook('invoice.payment_succeeded',renewal,eventId);
  await webhook('invoice.payment_succeeded',renewal,eventId);
  await webhook('invoice.payment_succeeded',renewal); // differently identified Stripe event, same invoice
  let r=await readAmbassadorRenewal(DB,renewal.id);
  assert.equal(r.commission_cents,175);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) n FROM ambassador_access_renewals').get().n,1);
  const feb=Date.parse('2027-02-15T00:00:00Z');
  assert.equal(commissionStatus(r,feb),'pending_review');
  const approve=await handleAdminAmbassadors({request:adminReq('PATCH',{kind:'access_renewal',entryId:renewal.id,action:'approve',confirmReviewed:true}),env,nowMs:feb,fetchImpl});
  assert.equal(approve.status,200,await approve.clone().text());
  const pay=await handleAdminAmbassadors({request:adminReq('PATCH',{kind:'access_renewal',entryId:renewal.id,action:'record_paid',confirmReviewed:true,settlementRef:'USD-RENEWAL-1'}),env,nowMs:feb,fetchImpl});
  assert.equal(pay.status,200,await pay.clone().text());
  assert.equal(commissionStatus(await readAmbassadorRenewal(DB,renewal.id),feb),'paid');
  await webhook('charge.refunded',{id:'ch_'+renewal.id,payment_intent:'pi_'+renewal.id,amount:699,amount_refunded:100,refunded:false});
  assert.equal(commissionStatus(await readAmbassadorRenewal(DB,renewal.id),feb),'settlement_review');
  // A different cycle with a discount is ineligible.
  await webhook('invoice.payment_succeeded',addInvoice(2,{discount:100}));
  assert.equal(await readAmbassadorRenewal(DB,'in_access_monthly_2'),null);
  // Eleven cycles at most, period 12 is always excluded.
  for(let n=3;n<=12;n++)await webhook('invoice.payment_succeeded',addInvoice(n));
  assert.equal(await readAmbassadorRenewal(DB,'in_access_monthly_12'),null);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) n FROM ambassador_access_renewals').get().n,10);
  // Annual Access receives the initial year only.
  env.AMBASSADOR_PROGRAM_ENABLED='true';env.AMBASSADOR_STANDARD_RATE_BPS='2500';
  const annual=await checkout(true),a=addInvoice(0,{annual:true});
  await webhook('checkout.session.completed',{id:annual.sessionId,mode:'subscription',payment_status:'paid',subscription:'sub_access_annual',invoice:a.id,amount_total:6999,total_details:{amount_discount:0,amount_tax:0}});
  assert.equal((await readAmbassadorSale(DB,annual.orderId)).commission_cents,1750);
  await webhook('invoice.payment_succeeded',addInvoice(12,{annual:true}));
  assert.equal(await readAmbassadorRenewal(DB,'in_access_annual_12'),null);
  const member=await (await handleMemberAmbassador({request:memberReq(alice),env,nowMs:feb})).json();
  assert.equal(member.sales.filter(s=>s.kind==='access_renewal').length,10);
  assert.equal(JSON.stringify(member).includes('pi_in_access'),false);
  DB.raw.close();
});
