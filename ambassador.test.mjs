import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { ambassadorPolicy, quoteAmbassadorCommission, commissionStatus, joinAmbassador, readAmbassadorSale } from './functions/_lib/ambassadors.mjs';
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
  AMBASSADOR_APPROVED_SKUS:'cora-th-01,steadwell-sight,steadwell-sound,roboparty-rp1',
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
  assert.equal(p.rateBps,3500);
  assert.equal(ambassadorPolicy(config,Date.parse('2027-01-01T04:59:59Z')).rateBps,3500);
  assert.equal(ambassadorPolicy(config,Date.parse('2027-01-01T05:00:00Z')).rateBps,2500);
  assert.equal(ambassadorPolicy({...config,AMBASSADOR_STANDARD_RATE_BPS:'0'},afterHold).enabled,false);
  assert.equal(ambassadorPolicy({...config,STRIPE_SECRET_KEY:'sk_test_mock'},date).enabled,false);
  const order={checkoutMode:'payment',items:[item('cora-th-01',49900),item('steadwell-sound',29900),item('roboparty-rp1',4500000),item('steadwell-sight-lens',6000)]};
  assert.deepEqual(quoteAmbassadorCommission(order,p),{eligibleCents:79800,rateBps:3500,commissionCents:27930});
  assert.equal(quoteAmbassadorCommission({...order,items:[item('cora-th-01',49900,{promoCode:'FOUNDER37',discountCents:20000})]},p),null);
  assert.equal(quoteAmbassadorCommission({...order,checkoutMode:'subscription'},p),null);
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
  assert.equal(sale.commission_cents,17465);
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
  assert.equal(aliceView.totals.pendingCents,17465);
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
