import {robotBuilders} from './robotics.mjs?v=20261230p5';
import {initTraining} from './training.mjs?v=20261230p5';
import {initPrivate} from './private.mjs?v=20261230p5';
import {products as P,interfaces,brains as ALL_BRAINS,extras,purposes,usd,seed,restore,getBrains,changeInterface,estimate,support,required,preset,calculateShipping,SHIPPING_THRESHOLD_CENTS,FLAT_SHIPPING_CENTS,sightLensQuote,ACCESS_PLANS,accessPlanInfo,trainingPackages as TP,TRAINING_BADGE_NAME} from './model.mjs';
import {createSightLensWizard} from './lens-wizard.mjs';
import {resolveProductLink,buildDeepLinkState,productPath} from './product-links.mjs';
import {HeartBadgeShopClient,formatHeartCode,renderHeartBadgeConnectMarkup} from './heartbadge-client.mjs';
import {icon} from './icons.mjs';
import {commissionLabels,referralLinks} from './ambassador/model.mjs';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colors=[['Mint','#a4d8a7'],['Glacier','#a9cfea'],['Apricot','#f2c49c'],['Iris','#c6b4e6'],['Stone','#d9d9d5']];
const sections=[['Interface','tablet'],['Brain','chip'],['Accessories','layers']];
const btn=(act,value,content,cl='',other='')=>`<button class="${cl}" data-act="${act}" data-value="${value}" ${other}>${content}</button>`;
const pressed=on=>`aria-pressed="${on}"`;
const check=()=>`<span class="checked">${icon('check',14)}</span>`;
const noteBox=txt=>`<p class="hint">${icon('info',17)}<span>${txt}</span></p>`;
const price=k=>P[k].price===null?'Coming soon':!P[k].price?'Included':usd(P[k].price);
const storageKey='steadwellian.builds.1';
let build=seed(),step=0,section=0,view='part',part='terminal',expanded=false,focusBrain='smol';
let method='self',target='all',covered='',shareNote=false,builds=[],toastTimer,highlight=null;
let returnFocus=null,checkingOut=false;
let promos={},promoOpen={},promoDraft={},promoError={},promoBusy='';
let hbHubOpen=false,memberOrders=[],memberOrdersLoading=false,memberOrdersErr='',memberClaimOpen=false,memberClaimErr='',memberEditOrderId='',memberOrderTab='overview',memberOrderMsg='';
let ambassadorData=null,ambassadorError='',ambassadorBusy=false,ambassadorOwner=null,ambassadorGeneration=0;
let accessConsentChecked=false;
let incomingReferral=null,referralSource='url',referralResolved=null,referralDraft='',referralOpen=false,referralBusy=false,referralError='';
let robots=null;
function readRefCookie(){
  try{
    const m=document.cookie.match(/(?:^|;\s*)sw_ref=([^;]+)/);
    return m?decodeURIComponent(m[1]).trim().replace(/^@+/,'').slice(0,80):'';
  }catch{return '';}
}
function clearRefCookie(){
  try{document.cookie='sw_ref=; Path=/; Max-Age=0; SameSite=Lax';}catch{}
}
try {
  const u=new URL(location.href), rawRef=u.searchParams.get('ref');
  if(rawRef!==null){
    const cleaned=rawRef.trim().replace(/^@+/,'').slice(0,80);
    if(cleaned){
      incomingReferral=cleaned;referralDraft=cleaned;referralSource='url';
      sessionStorage.setItem('steadwell.referral',cleaned);
      sessionStorage.setItem('steadwell.referralSource','url');
    }
    u.searchParams.delete('ref');history.replaceState(null,'',u.pathname+u.search+u.hash);
  }else{
    const saved=sessionStorage.getItem('steadwell.referral')||readRefCookie();
    if(saved){
      incomingReferral=saved;referralDraft=saved;
      referralSource=sessionStorage.getItem('steadwell.referralSource')||'url';
      sessionStorage.setItem('steadwell.referral',saved);
    }
  }
}catch{}
const hbClient=new HeartBadgeShopClient({label:'Steadwell Shop'});
let catalogState={
  configured:null,
  stripeMode:null,
  shipping:{thresholdCents:SHIPPING_THRESHOLD_CENTS,flatRateCents:FLAT_SHIPPING_CENTS,label:'$49 flat US shipping on orders over $299'},
  training:null
};
try{
  const stored=JSON.parse(localStorage.getItem(storageKey));
  if(Array.isArray(stored)) builds=stored.filter(v=>v&&typeof v.name==='string').map(v=>({name:v.name.slice(0,55),build:restore(v.build)}));
}catch{}
function storeBuilds(next){
  try{localStorage.setItem(storageKey,JSON.stringify(next));builds=next;updateCount();return true;}
  catch{
    const trimmed=next.map(item=>item?.build?.sightLens?.rxFile?.dataUrl
      ? {...item,build:{...item.build,sightLens:{...item.build.sightLens,rxFile:{...item.build.sightLens.rxFile,dataUrl:null}}}}
      : item);
    try{localStorage.setItem(storageKey,JSON.stringify(trimmed));builds=trimmed;updateCount();return true;}
    catch{toast('This browser could not save changes. Check site storage settings.');return false;}
  }
}
function updateCount(){$('#saved-count').textContent=builds.length?'('+builds.length+')':'';}
function toast(t){
  const el=$('#dialog').open?$('#modal-alert'):$('#message');
  el.textContent=t;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.textContent='',3900);
}
function art(k){
  if(k==='rp1'||k==='rp1-pro'){
    return `<span aria-hidden="true" class="art art-robot-thumb"><img src="./models/${k}.png" alt="" style="width:100%;height:100%;object-fit:contain"></span>`;
  }
  if(k==='sound'){
    return `<span aria-hidden="true" class="art art-sound"><img class="sound-img" src="./assets/sound-pocket.png?v=20261226sp2" alt=""></span>`;
  }
  if(k==='sight'){
    return `<span aria-hidden="true" class="art art-sight"><img class="sight-main-art" src="./assets/sight-main.webp" alt=""></span>`;
  }
  if(k==='sight-lens'){
    return `<span aria-hidden="true" class="art art-sight-lens"><span class="shape">${icon('glasses',54)}</span></span>`;
  }
  if(k==='access'){
    return `<span aria-hidden="true" class="art art-access"><span class="shape">${icon('cloud',58)}</span></span>`;
  }
  if(k==='training'){
    return `<span aria-hidden="true" class="art art-training"><span class="shape">${icon('academy',54)}</span></span>`;
  }
  return `<span aria-hidden="true" class="art art-${k}"><span class="shape">${k==='smol'?icon('chip',60):k==='creator'?icon('wave',60):k==='mic'?icon('mic',60):''}</span></span>`;
}
function resetSponsor(){
  if(covered)toast('Build changed. The simulated gift has been cleared.');
  covered='';target='all';shareNote=false;
}
function prunePromos(nextBuild=build){
  const pricedKeys=new Set(estimate(nextBuild).priced.map(r=>r.key));
  for(const k of Object.keys(promos)){
    if(!pricedKeys.has(k)){delete promos[k];delete promoOpen[k];delete promoError[k];}
  }
}
function promoSummary(q){
  let discountCents=0,count=0;
  for(const r of q.priced){
    const p=promos[r.key];
    if(p&&p.discountCents>0){discountCents+=Math.min(r.amount,p.discountCents);count+=1;}
  }
  return {discountCents,netTotal:Math.max(0,q.total-discountCents),count};
}
function promoBox(k,triggerLabel='Have a coupon code?'){
  if(!P[k]||!P[k].price||(k==='terminal'&&build.owned))return '';
  const applied=promos[k];
  if(applied){
    return `<div class="promo-slot"><div class="promo-applied"><span><b>${esc(applied.code)}</b> · −${usd(applied.discountCents)}</span>${btn('promo-remove',k,'Remove','textlink')}</div></div>`;
  }
  if(!promoOpen[k]){
    return `<div class="promo-slot">${btn('promo-open',k,triggerLabel,'promo-trigger')}</div>`;
  }
  const busy=promoBusy===k;
  return `<div class="promo-slot"><form class="promo-form" data-promo-form="${k}">
    <input class="promo-input" data-promo-input="${k}" value="${esc(promoDraft[k]||'')}" maxlength="40" placeholder="Code for ${esc(P[k].name)}" aria-label="Coupon code for ${esc(P[k].name)}" ${busy?'disabled':''}>
    <button type="submit" class="promo-apply" ${busy?'disabled':''}>${busy?'Checking…':'Apply'}</button>
    ${btn('promo-close',k,'Cancel','promo-cancel','type="button"')}
  </form>${promoError[k]?`<div class="promo-err" role="alert">${esc(promoError[k])}</div>`:''}</div>`;
}
function trainingAvail(id){
  return catalogState.training?.packages?.find(p=>p.id===id)||null;
}
function trainingIsSoldOut(id){
  const a=trainingAvail(id);
  return Boolean(a&&(a.soldOut||a.seatsRemaining<=0));
}
function trainingSeatText(id){
  const a=trainingAvail(id);
  if(!a||typeof a.seatsRemaining!=='number')return 'Limited seats · first come, first served';
  if(a.soldOut||a.seatsRemaining<=0)return 'Sold out · cohort full';
  return `${a.seatsRemaining} of ${a.seatsTotal} seat${a.seatsTotal===1?'':'s'} left · first come, first served`;
}
function trainingPickerMarkup(){
  const cards=Object.values(TP).map(p=>{
    const on=build.training===p.id,sold=trainingIsSoldOut(p.id);
    return `<button type="button" class="training-card${on?' is-selected':''}" data-act="training" data-value="${p.id}" ${pressed(on)} ${sold?'disabled':''}>
      <span class="radio">${on?icon('check',14):''}</span>
      <span class="training-card-body"><b>${esc(p.name)} <strong>${usd(p.price)}</strong></b><small>${esc(p.blurb)}</small><em class="${sold?'is-sold':''}">${esc(trainingSeatText(p.id))}</em></span></button>`;
  }).join('');
  return `<div class="training-option">
    <div class="training-option-head"><span class="mini training-mini">${art('training')}</span><span><b>Steadwell Academy training</b><small>Optional add-on · choose one package with your order</small></span><span class="row-price">${build.training?usd(TP[build.training].price):'Optional'}</span></div>
    <div class="training-packages" role="group" aria-label="Steadwell Academy training package">${cards}</div>
    <p class="training-badge-note">${icon('heart',14)}<span>Complete your training to earn the ${esc(TRAINING_BADGE_NAME)}. Seats are limited and confirmed first come, first served at checkout.</span></p>
  </div>`;
}
function trainingDetails(id){
  const p=TP[id];
  if(!p)return;
  modal(`Steadwell Academy · ${esc(p.name)}`,`<div class="spec-art">${art('training')}</div>
    <p>${esc(p.blurb)}</p>
    <ul class="training-detail-list">${p.includes.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>
    ${noteBox(trainingSeatText(id))}
    ${noteBox(`Upon completion you are awarded the ${esc(TRAINING_BADGE_NAME)} — a verifiable Steadwell credential with a SHA-256 receipt.`)}
    <p class="smallrow">Training is an optional add-on to any Steadwell or Robotics purchase — one package per order.</p>
    ${btn('close','','Done','primary wide')}`);
}
function updateBuild(next,key,mode='part'){
  if(JSON.stringify(next)!==JSON.stringify(build))resetSponsor();
  build=next;part=key;view=mode;highlight=null;
  prunePromos(build);
  render();
}
function thing(k){
  const name=P[k].name;
  return `<span class="mini">${art(k)}</span><span>${name}</span>`;
}
function sightVideo(el){
  // Keep playback position and the user's pause choice when the preview resizes.
  if(el.querySelector('video'))return;
  el.innerHTML='<video muted loop playsinline preload="none" poster="./assets/sight-main.webp" src="./assets/sight-halo.mp4" aria-label="Close-ups of the Halo frame, camera and in-lens display on Steadwell Sight"></video>';
  const video=el.querySelector('video'),control=$('#sight-playback');
  const sync=()=>{
    if(!video.isConnected)return;
    control.innerHTML=icon(video.paused?'play':'pause',18);
    control.setAttribute('aria-label',video.paused?'Play Sight video':'Pause Sight video');
  };
  const play=()=>video.play().catch(sync);
  video.onplay=video.onpause=sync;
  video.onerror=()=>{
    if(!video.isConnected)return;
    view='part';stage();
    toast('Sight video unavailable. Showing the interactive preview.');
  };
  control.onclick=()=>video.paused?play():video.pause();
  sync();
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
}
let sightPhotoIndex=0;
function showSightPhoto(offset=0){
  const gallery=P.sight.gallery;
  sightPhotoIndex=(sightPhotoIndex+offset+gallery.length)%gallery.length;
  const photo=gallery[sightPhotoIndex],img=$('#display .sight-photo');
  img.src=photo.src;
  img.alt=photo.label;
  $('#photo-count').textContent=`${sightPhotoIndex+1} / ${gallery.length}`;
}
function stage(){
  const st=$('#stage'),data=estimate(build),photo=view==='hand'||view==='photo',single=view==='part'||photo,motion=view==='motion';
  st.dataset.color=build.color;
  st.classList.toggle('expanded',expanded);
  st.classList.toggle('in-motion',motion);
  $('#sight-motion').hidden=part!=='sight';
  $('#sight-photo').hidden=part!=='sight';
  $('#terminal-hand').hidden=part!=='terminal';
  $('#colors').hidden=motion;
  $('#sight-playback').hidden=!motion;
  $('#panel').inert=expanded;
  $('.mast').inert=expanded;
  $('#expand').innerHTML=icon(expanded?'close':'expand',22);
  $('#expand').setAttribute('aria-label',expanded?'Close enlarged preview':'Expand preview');
  $$('#systemApp .views button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===view));
  const el=$('#display');
  if(motion){
    el.dataset.piece='motion';
    sightVideo(el);
    $('#caption').innerHTML='<span>Brilliant Labs Halo</span><strong>Steadwell Sight</strong>';
    return;
  }
  el.querySelector('video')?.pause();
  $('#sight-playback').onclick=null;
  const next=photo?part+'-'+view:single?part:data.visible.join('-')+'-all';
  const animate=el.hasAttribute("data-piece")&&el.dataset.piece!==next;
  el.dataset.piece=next;
  if(view==='photo'){
    el.innerHTML=`<img class="sight-photo ${animate?'enter':''}" draggable="false" alt="">
      ${btn('photo-step',-1,icon('down',21),'circle photo-prev','aria-label="Previous photo"')}
      ${btn('photo-step',1,icon('down',21),'circle photo-next','aria-label="Next photo"')}`;
    const img=el.querySelector('img');
    let start;
    img.onpointerdown=e=>{
      start=e.isPrimary&&e.button===0?e:null;
      if(start)img.setPointerCapture(e.pointerId);
    };
    img.onpointerup=e=>{
      if(start?.pointerId!==e.pointerId)return;
      const dx=e.clientX-start.clientX;
      if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(e.clientY-start.clientY))showSightPhoto(dx<0?1:-1);
      start=null;
    };
    img.onpointercancel=()=>{start=null;};
  }else if(view==='hand'){
    const image=P.terminal.gallery[0];
    el.innerHTML=`<img class="${next} ${animate?'enter':''}" src="${esc(image.src)}" alt="${esc(image.label)}">`;
  }else if(single){
    const p=P[part];
    el.innerHTML=`<div class="solo ${animate?'enter':''}"><div class="hero hero-${part}" role="group" aria-label="${p.name} concept render">${art(part)}
      ${(p.points||[]).map(([x,y,t,d],i)=>btn('hot',i,icon(highlight===i?'minus':'plus',16),'pin',`style="left:${x}%;top:${y}%" aria-label="${t}" aria-expanded="${highlight===i}"`)+(highlight===i?`<div class="bubble ${x>50?'end':''}" style="left:${x}%;top:${y}%"><b>${t}</b>${d}</div>`:'')).join('')}
      </div></div>`;
  }else{
    const list=[...data.visible];
    if(list.includes('terminal')){list.splice(list.indexOf('terminal'),1);list.unshift('terminal');}
    const featured=list[0],rest=list.slice(1);
    el.innerHTML=`<div class="whole ${animate?'enter':''} ${rest.length?'has-rest':''}"><div class="hero hero-${featured}">
      ${btn('focus',featured,art(featured),'show-item',`aria-label="View ${P[featured].name}"`)}</div>
      ${rest.length?`<div class="spread" style="--n:${rest.length}">${rest.map(k=>btn('focus',k,art(k),'show-item',`title="${P[k].name}" aria-label="View ${P[k].name}"`)).join('')}</div>`:''}</div>`;
  }
  const sightLensPill=(()=>{
    const hasSight=data.ids.includes('sight');
    if(!hasSight||view==='photo')return '';
    if(data.sightLens?.configured){
      return `<button type="button" class="stage-lens-pill is-active" data-act="lens-open" data-value="">${icon('check',13)}Includes Custom Cut Halo Lenses · ${esc(data.sightLens.packageMeta.name)} ${esc(data.sightLens.packageMeta.index)}</button>`;
    }
    if(single&&part==='sight'){
      return `<button type="button" class="stage-lens-pill" data-act="lens-open" data-value="0">${icon('glasses',14)}Custom Cut Halo Lenses available · Configure</button>`;
    }
    return '';
  })();
  const activeBrains=getBrains(build);
  const brainSummaryNames=activeBrains.map(k=>P[k].name).join(' + ')+(build.accessAddOn&&!activeBrains.includes('access')?' + Access':'');
  $('#caption').innerHTML=(single?`<span>${P[part].kind}</span><strong>${P[part].name}</strong>`:
    `<span>${data.visible.length} ${data.visible.length===1?'part':'parts'} · ${brainSummaryNames}</span><strong>${build.purpose?({people:'Networking',work:'Front desk',create:'Creative studio',robot:'Robotics',wear:'Hands-free'})[build.purpose]:'Your setup'}</strong>`)+sightLensPill;
  $('#colors').innerHTML=colors.map(([name,c],i)=>btn('color',i,'','swatch',`style="--color:${c}" ${pressed(i===build.color)} aria-label="${name} studio background" title="${name} background"`)).join('');
  if(view==='photo'){
    $('#caption strong').insertAdjacentHTML('beforeend','<small id="photo-count"></small>');
    showSightPhoto();
  }
}
function tile(k,current,name=P[k].name,sub=price(k),badge=''){
  const on=Array.isArray(current)?current.includes(k):current===k;
  return btn('pick',k,`<span class="tile-art">${art(k)}</span><b>${name}</b><span class="tile-price">${sub}</span>${badge}${on?check():''}`,'tile',pressed(on));
}
function selectFlag(action,selected,label){
  return btn(action,'',`<span class="checkbox">${selected?icon('check',14):''}</span>${label}`,'toggle',pressed(selected));
}
function sightLensCard(){
  const q=sightLensQuote(build.sightLens);
  if(!q.configured){
    return `<div class="lens-card">
      <div class="lens-card-top">
        <span class="lens-card-icon">${icon('glasses',18)}</span>
        <div class="lens-card-body">
          <b>Optical lenses · Standard clear (Included)</b>
          <small>Need prescription, readers, blue light, or Transitions®? Pick them here — Steadwell’s autonomous agent orders, fits &amp; ships everything in one package.</small>
        </div>
      </div>
      <div class="lens-card-actions">${btn('lens-open','0','Configure custom lenses · from $29','lens-cta')}</div>
    </div>`;
  }
  return `<div class="lens-card is-configured">
    <div class="lens-card-top">
      <span class="lens-card-icon">${icon('glasses',18)}</span>
      <div class="lens-card-body">
        <div class="lens-card-head"><b>${esc(q.title)}</b><strong>+${usd(q.totalCents)}</strong></div>
        <small>${esc(q.shortSummary)}</small>
        <div class="lens-tags">
          <span class="lens-tag">${esc(q.rxBadge)}</span>
          <span class="lens-tag">Fitted · 1-box delivery</span>
        </div>
      </div>
    </div>
    <div class="lens-card-actions">
      ${btn('lens-open','','Edit lenses','textlink')}
      ${btn('lens-reset','','Reset to standard ($0)','textlink muted-link')}
    </div>
  </div>`;
}
function selection(group){
  const activeBrains=getBrains(build);
  const currentBrains=build.accessAddOn&&!activeBrains.includes('access')?[...activeBrains,'access']:activeBrains;
  const k=group===0?build.main:(currentBrains.includes(focusBrain)?focusBrain:currentBrains[0]);
  const plan=accessPlanInfo(build.accessPlan);
  const lq=sightLensQuote(build.sightLens);
  const tilePrice=v=>v==='terminal'&&build.owned?'Owned':v==='access'?plan.shortLabel:promos[v]?usd(promos[v].finalPriceCents):price(v);
  const sightBadge=lq.configured
    ? `<span class="tile-badge is-active">${icon('check',11)}Cut Halo lenses +${usd(lq.totalCents)}</span>`
    : `<span class="tile-badge">Cut Halo lenses</span>`;
  const accessBadge=`<span class="tile-badge is-cloud">Private cloud</span>`;
  const meta=group===0
    ? interfaces.map(v=>tile(v,build.main,P[v].name,tilePrice(v),v==='sight'?sightBadge:''))
    : ALL_BRAINS.map(v=>tile(v,currentBrains,P[v].name,tilePrice(v),v==='access'?accessBadge:''));
  const specStrip=P[k].highlights?`<div class="spec-chips" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 14px">${P[k].highlights.map(([a,b])=>`<div style="background:#f3f5f2;border:1px solid #e1e6df;border-radius:10px;padding:9px 12px;display:grid;gap:3px"><small style="font-size:.71rem;text-transform:uppercase;letter-spacing:.05em;color:#5f6861;font-weight:700">${esc(a)} </small><b style="font-size:.86rem;letter-spacing:-.015em;color:#18241d;line-height:1.25">${esc(b)}</b></div>`).join('')}</div>`:'';
  const multiBrainStrip=group===1&&currentBrains.length>1
    ? `<div class="brain-selected-bar" role="group" aria-label="Selected brains">${currentBrains.map(bk=>btn('focus-brain',bk,`${esc(P[bk].name)}`,'brain-pill',pressed(k===bk))).join('')}</div>`
    : '';
  const hasAccessSelected=group===1&&currentBrains.includes('access');
  const pricedBrains=group===1?currentBrains.filter(bk=>bk!=='access'&&P[bk].price>0):[];
  return `${group===1?'<p class="smallrow brain-multi-hint">Select one or more brains — combine Local Trellis, Steadwell Access, and any VITA or Foundry workstations.</p>':''}<div class="choices${group===1?' choices-brains':''}">${meta.join('')}</div>
    ${multiBrainStrip}
    ${hasAccessSelected?`<div class="switch">${['monthly','yearly'].map(id=>btn('access-plan',id,ACCESS_PLANS[id].label,'',pressed(build.accessPlan===id))).join('')}</div>`:''}
    <p class="description">${P[k].copy}</p>
    ${specStrip}
    ${k==='sight'?sightLensCard():''}
    <div class="under">${btn('specs',k,'View specs','textlink')}
      ${k==='terminal'?selectFlag('owned',build.owned,'I already own this'):''}
    </div>
    ${group===1?(pricedBrains.length?pricedBrains.map(bk=>promoBox(bk,'Have a coupon code for '+P[bk].name+'?')).join(''):''):promoBox(k,'Have a coupon code for '+P[k].name+'?')}
    ${group===1&&currentBrains.length===1&&currentBrains[0]==='smol'&&build.main!=='terminal'&&!build.extras.includes('terminal')?noteBox('Wearables need a compatible host to run Local Trellis — also select Steadwell Access ($6.99/mo), TH-01, or a VITA / Foundry workstation.'):''}`;
}
function addOns(){
  const rows=extras.filter(k=>k!==build.main);
  const lq=sightLensQuote(build.sightLens);
  return `<div class="extras">${rows.map(k=>{
    const chosen=build.extras.includes(k),need=required(k,build);
    const labels={sight:'Halo Edition · 640×480 camera · Custom Cut Halo lenses',sound:'Screenless audio puck · clip & pendant',mic:'Clip-on wireless mic',terminal:'Terminal tablet',duck:'Robot companion',pocket:'Translation handset',creator:'Local media models'};
    const rowPrice=need?'':k==='terminal'&&build.owned?'Owned':promos[k]?`<span class="amt-wrap"><s class="amt-old">${price(k)}</s><span class="amt-new">${usd(promos[k].finalPriceCents)}</span></span>`:price(k);
    const sightExtraTag=chosen&&k==='sight'&&lq.configured?`<span class="extra-lens-pill">${icon('check',11)}Includes Custom Cut Halo Lenses (+${usd(lq.totalCents)})</span>`:'';
    return `<div class="extra-wrap"><div class="extra-row">
      ${btn('specs',k,`<span class="mini">${art(k)}</span><span class="extra-name"><b>${P[k].name}</b><small>${labels[k]}</small>${sightExtraTag}</span>`,'row-info',`aria-label="View ${P[k].name} details"`)}
      <span class="row-price">${rowPrice}</span>
      ${btn('extra',k,icon(chosen?'check':need?'info':'plus',19),'add',`${pressed(chosen)} title="${chosen?'Remove':need?'Requirements for':'Add'} ${P[k].name}" aria-label="${chosen?'Remove':need?'Requirements for':'Add'} ${P[k].name}"`)}
      </div>
      ${need?`<div class="need">${need} ${btn('section',1,'Choose brain','textlink')}</div>`:''}
      ${chosen&&k==='sight'?sightLensCard():''}
      ${chosen&&k==='duck'?`<div class="switch">${['Kit','Assembled'].map(v=>btn('edition',v,v,'',pressed(build.edition===v))).join('')}</div>`:''}
      ${chosen&&k==='terminal'?selectFlag('owned',build.owned,'I already own this'):''}
      ${chosen?promoBox(k,'+ Coupon code'):''}
      ${chosen&&k==='pocket'?noteBox('Your VITA needs an installed translation model.'):''}
      </div>`;
  }).join('')}</div>${trainingPickerMarkup()}`;
}
function buildPage(){
  const {rows,lensRow,recurringPlan,brains:selectedBrains}=estimate(build),n=build.extras.length+(build.training?1:0);
  const rowNet=r=>r.amount>0&&promos[r.key]?promos[r.key].finalPriceCents:(r.amount||0);
  const rowLabel=r=>r.amount>0&&promos[r.key]?usd(promos[r.key].finalPriceCents):r.label;
  const extraRows=rows.filter(r=>r.category!=='Interface'&&r.category!=='Brain'&&r.category!=='Private cloud'&&!r.isLens&&!r.isAccessAddOn);
  const brainRows=rows.filter(r=>r.category==='Brain'||r.category==='Private cloud'||r.isAccessAddOn);
  const mainNet=rowNet(rows[0])+(build.main==='sight'&&lensRow?lensRow.amount:0);
  const mainText=build.main==='sight'&&lensRow?`${P[build.main].name} · Cut Halo lenses`:P[build.main].name;
  const mainPrice=build.main==='sight'&&lensRow?usd(mainNet):rowLabel(rows[0]);
  const brainNames=(selectedBrains||getBrains(build)).map(k=>k==='access'?`Access (${build.accessPlan==='yearly'?'Yearly':'Monthly'})`:P[k].name);
  if(build.accessAddOn&&!(selectedBrains||[]).includes('access'))brainNames.push('Access');
  const brainText=brainNames.join(' + ');
  const brainOneTime=brainRows.filter(r=>!r.recurring).reduce((sum,r)=>sum+rowNet(r),0);
  const brainPrice=brainOneTime&&recurringPlan
    ? `${usd(brainOneTime)} + ${recurringPlan.shortLabel}`
    : recurringPlan
      ? recurringPlan.shortLabel
      : brainOneTime
        ? usd(brainOneTime)
        : 'Included';
  const rest=extraRows.reduce((sum,r)=>sum+rowNet(r),0)+(build.extras.includes('sight')&&lensRow?lensRow.amount:0);
  const summary=[[mainText,mainPrice],[brainText,brainPrice],[n?`${n} selected`:'Optional',rest?usd(rest):n?'Planned':'']];
  return `<h1>Build your Steadwellian</h1>
    <div class="groups">${sections.map(([label,symbol],i)=>{
      const open=section===i;
      const content=`${icon(symbol,22)}<strong>${label}</strong><span class="summary">${open?'':summary[i][0]}</span><b class="line-price">${summary[i][1]}</b>${icon('down',18)}`;
      return `<section class="group ${open?'active':''}" id="group-${i}">
        <h2>${btn('section',i,content,'group-title',`aria-expanded="${open}"`)}</h2>
        ${open?`<div class="option-body">${i===2?addOns():selection(i)}</div>`:''}</section>`;
    }).join('')}</div>
    ${btn('step',1,icon('target',18)+'Help me choose a setup','guide')}`;
}
function purposePage(){
  let p=build.purpose&&purposes[build.purpose];
  let proposal='';
  if(p){
    const next=preset(build,build.purpose),q=estimate(next);
    const same=build.main===next.main&&getBrains(build).join()===getBrains(next).join()&&build.extras.join()===next.extras.join()&&(!next.extras.includes('duck')||build.edition===next.edition);
    proposal=`<div class="recommend"><div class="twocol"><b>${same?'Your setup matches':'Suggested setup'}</b><strong>${q.total?usd(q.total):'Coming soon'}</strong></div>
      <p>${q.rows.map(r=>r.name+(r.owned?' (owned)':r.amount===null?' (coming soon)':'')).join(' + ')}</p>
      ${same?'':btn('preset',build.purpose,'Apply this setup','secondary compact')}</div>`;
  }
  return `<h1>What will you use it for?</h1><p class="lede">Pick a goal for a suggestion, or keep your current build. This step is optional.</p>
    <div class="goals">${Object.entries(purposes).map(([key,obj])=>btn('goal',key,`${icon(obj.icon,22)}<span><b>${obj.name}</b>${key===build.purpose?`<small>${obj.note}</small>`:''}</span>${key===build.purpose?check():'<span class="radio"></span>'}`,'goal',pressed(build.purpose===key))+(build.purpose===key?proposal:'')).join('')}</div>
    <label for="note" class="label">In your words <span>Optional</span></label>
    <textarea id="note" rows="3" maxlength="180" placeholder="I want to remember who I met at each event and follow up the next day.">${esc(build.note)}</textarea>
    <div class="smallrow">${icon('lock',15)}Private unless you choose to share it.</div>
    <button type="button" data-robot="training" class="training-invite">${icon('academy',23)}<span><b>Want help building your project?</b><small>Explore live AI training and private coaching</small></span>${icon('arrow',18)}</button>`;
}
const rowMarkup=(r,edit=false,withPromo=false)=>{
  const p=r.amount>0?promos[r.key]:null;
  const amt=p?`<span class="amt amt-wrap"><s class="amt-old">${r.label}</s><span class="amt-new">${usd(p.finalPriceCents)}</span></span>`:`<span class="amt">${r.label}</span>`;
  if(r.isLens){
    const inner=`<div class="order-row">${btn('lens-open','',`<span class="mini">${art('sight-lens')}</span><span><small>${r.category}${r.rxBadge?' · '+esc(r.rxBadge):''}</small><b>${esc(r.name)}</b><small class="lens-row-sub">${esc(r.detail)}</small></span>`,'row-info',`aria-label="Edit custom Sight lenses"`)}${amt}${edit?btn('lens-open','','Edit','textlink'):''}</div>`;
    return withPromo?`<div class="order-item">${inner}</div>`:inner;
  }
  if(r.isTraining){
    const inner=`<div class="order-row">${btn('training-info',r.packageId,`<span class="mini">${art('training')}</span><span><small>${r.category} · Steadwell Academy</small><b>${esc(r.name)}</b><small class="lens-row-sub">Complete your session to earn the ${esc(TRAINING_BADGE_NAME)}</small></span>`,'row-info',`aria-label="${esc(r.name)} details"`)}${amt}${edit?btn('edit','training','Edit','textlink'):''}</div>`;
    return withPromo?`<div class="order-item">${inner}</div>`:inner;
  }
  if(r.recurring){
    const inner=`<div class="order-row">${btn('specs','access',`<span class="mini">${art('access')}</span><span><small>${r.category} · ${r.interval==='year'?'Billed yearly':'Billed monthly'}</small><b>${esc(r.name)}</b><small class="lens-row-sub">Encrypted private cloud · Cancel anytime</small></span>`,'row-info',`aria-label="Steadwell Access details"`)}${amt}${edit?btn('edit','access','Edit','textlink'):''}</div>`;
    return withPromo?`<div class="order-item">${inner}</div>`:inner;
  }
  const inner=`<div class="order-row">${btn('specs',r.key,`<span class="mini">${art(r.key)}</span><span><small>${r.category}</small><b>${r.name}</b></span>`,'row-info',`aria-label="${r.name} specifications"`)}${amt}${edit?btn('edit',r.key,'Edit','textlink'):''}</div>`;
  if(!withPromo)return inner;
  const slot=r.amount>0?promoBox(r.key,'+ Coupon code'):'';
  const lensUpsell=r.key==='sight'&&!build.sightLens?`<div class="promo-slot">${btn('lens-open','0','+ Add prescription, readers, or Transitions® lenses (ships in 1 box)','promo-trigger')}</div>`:'';
  return `<div class="order-item">${inner}${lensUpsell}${slot}</div>`;
};
const purposeText=()=>[purposes[build.purpose]?.name,build.note.trim()].filter(Boolean).join(' · ');
function shippingForBuild(q){
  const shippableRows=q.priced.filter(r=>r.shippable!==false&&P[r.key]?.shippable!==false);
  const hasShippable=shippableRows.length>0;
  const shippableNet=shippableRows.reduce((sum,r)=>{
    const p=promos[r.key];
    return sum+(p&&p.discountCents>0?Math.max(0,r.amount-Math.min(r.amount,p.discountCents)):r.amount);
  },0);
  const thr=catalogState.shipping?.thresholdCents??SHIPPING_THRESHOLD_CENTS;
  const flat=catalogState.shipping?.flatRateCents??FLAT_SHIPPING_CENTS;
  return calculateShipping(shippableNet,hasShippable,thr,flat);
}
function checkoutPage(){
  const q=estimate(build),included=q.rows.filter(r=>r.amount!==null);
  const ps=promoSummary(q);
  const ship=shippingForBuild(q);
  const funded=covered?support(build,covered):null;
  const opts=q.priced.length===1?q.priced:[{key:'all',name:'All priced parts',amount:q.total},...q.priced];
  if(!opts.some(r=>r.key===target))target=opts[0]?.key||'all';
  const isSponsor=method==='sponsor';
  const tagLabel=isSponsor?'Preview':catalogState.stripeMode==='test'?'Test mode':catalogState.configured===false?'Setup pending':'US checkout';
  const shipRow=q.total?`<div class="twocol purpose-line shipping-line"><span><b>Shipping</b><small class="ship-note">${esc(ship.label)}</small></span><strong>${ship.amountCents?usd(ship.amountCents):ship.rule==='none'?'—':'Free'}</strong></div>`:'';
  const shippingSummary=ship.amountCents?`${usd(ship.amountCents)} flat-rate US shipping (${usd(ship.flatRateCents)} on orders over ${usd(ship.thresholdCents)})`:ship.label;
  return `<div class="twocol heading"><h1>Review your build</h1><span class="tag">${tagLabel}</span></div>
    <div class="receipt">${included.map(r=>rowMarkup(r,true,true)).join('')}</div>
    ${ps.discountCents?`<div class="twocol purpose-line"><b>Coupon savings</b><strong class="amt-new">−${usd(ps.discountCents)}</strong></div>`:''}
    ${shipRow}
    ${referralBox()}
    ${q.later.length?`<h3>For later</h3><p class="lede">These parts have no confirmed price yet. They’re saved with your build and excluded from checkout.</p>${q.later.map(r=>rowMarkup(r,true)).join('')}`:''}
    ${q.notes.length?noteBox(q.notes.join(' ')):''}
    ${build.purpose?`<div class="twocol purpose-line"><b>${purposes[build.purpose].name}</b>${btn('step',1,'Edit purpose','textlink')}</div>`:''}
    ${!q.total?noteBox('Save your plan for later or add a priced part to check out.'):
    funded?`<div class="recommend"><div class="twocol"><b>${icon('heart',16)} Simulated gift</b><strong>−${usd(funded.amount)}</strong></div>
    <p>${funded.title} · No money has moved.</p>${btn('reset-gift','','Clear simulated gift','textlink')}</div>`:
    `<h3>How would you like to pay?</h3><div class="switch methods">${btn('method','self','Pay myself','',pressed(method==='self'))}
      ${btn('method','sponsor',icon('heart',17)+'Invite a sponsor','',pressed(method==='sponsor'))}</div>
      ${method==='self'?`<p class="lede subtle">Secure Stripe Checkout · US shipping only. No HeartBadge membership required.</p><p class="smallrow">${icon('check',15)}${esc(shippingSummary)} · Sales tax calculated at checkout.</p>`:
      `<div class="sponsorship"><p class="lede">Ask someone through HeartBadge to pay Steadwell directly for a part or your whole order.</p>
        <label for="sponsor-target" class="label">What should they cover?</label>
        <div class="select-wrap"><select id="sponsor-target">${opts.map(r=>`<option value="${r.key}" ${target===r.key?'selected':''}>${r.name} · ${usd(r.amount)}</option>`).join('')}</select>${icon('down',17)}</div>
        ${purposeText()?selectFlag('share',shareNote,'Include my purpose and note'):''}
        <p class="smallrow">${icon('lock',15)}Sponsorship requests are currently a preview. No payment or message is sent.</p>
      </div>`}`}
    ${isSponsor?`<p class="smallrow disclaimer">Preview only for sponsorship requests.</p>`:`<div class="legal-checkout-links"><a href="/legal/returns/" target="_blank" rel="noopener">30-day returns</a> · <a href="/legal/warranty/" target="_blank" rel="noopener">1-year warranty</a> · <a href="/legal/terms/" target="_blank" rel="noopener">Terms</a> · <a href="/legal/privacy/" target="_blank" rel="noopener">Privacy</a>${q.recurringPlan?` · <a href="/legal/access/" target="_blank" rel="noopener">Access terms</a>`:''}</div>${q.recurringPlan?`<label class="legal-consent"><input type="checkbox" id="access-rosca-consent" ${accessConsentChecked?'checked':''}><span>I authorize recurring Steadwell Access billing (${esc(q.recurringPlan.shortLabel)}) until I cancel before renewal. Cancel anytime via Stripe billing or support.</span></label>`:''}<p class="smallrow disclaimer">Payments are processed by Stripe. Order confirmation appears when you return from checkout. <a href="/legal/" target="_blank" rel="noopener">Trust Center</a> (draft v0.1).</p>`}`;
}
function totals(){
  const q=estimate(build),ps=promoSummary(q),ship=shippingForBuild(q),funded=covered?support(build,covered):null;
  const grandTotal=ps.netTotal+ship.amountCents;
  const showGrand=step===2&&method==='self'&&!covered&&q.total;
  let value=q.total?usd(showGrand?grandTotal:ps.netTotal):q.later.length?'Pending':usd(0);
  const sponsor=step===2&&method==='sponsor'&&!covered&&q.total;
  let label=q.later.length?'Priced parts':showGrand?(q.recurringPlan?'Due today':'Total'):(q.recurringPlan?'Due today':'Subtotal');
  if(funded){label='Your share';value=usd(funded.remaining);}
  if(sponsor){label='Request amount';value=usd(support(build,target).amount);}
  let action=step===0?['Choose brain','Add accessories','Choose purpose'][section]||'Choose purpose':step===1?'Review build':!q.total?'Save build':sponsor?'Preview request':funded?'Preview checkout':checkingOut?'Redirecting…':q.recurringPlan?'Subscribe & checkout':'Proceed to checkout';
  const shipHint=ship.rule==='none'
    ? (q.recurringPlan?`Then ${q.recurringPlan.shortLabel} · Digital activation`:'Digital delivery · Tax at checkout')
    : ship.amountCents
      ?(showGrand?`Includes ${usd(ship.amountCents)} shipping · Tax at checkout`:`+${usd(ship.amountCents)} shipping · Tax at checkout`)
      :`Free US shipping · Tax at checkout`;
  const recHint=q.recurringPlan&&ship.rule!=='none'?`Then ${q.recurringPlan.shortLabel} · `:'';
  const hint=step===2&&sponsor?`You cover ${usd(support(build,target).remaining)}`:q.later.length?`${q.later.length} for later`:ps.discountCents?`Saves ${usd(ps.discountCents)} · ${recHint}${shipHint}`:`${recHint}${shipHint}`;
  $('#total').innerHTML=`<div class="sum" aria-live="polite"><small>${label}</small><strong>${value}</strong><span>${hint}</span></div>${btn('next','',action,'primary',checkingOut?'disabled':'')}`;
}
function focusKey(){
  let a=document.activeElement;
  return a?.dataset.act?[a.dataset.act,a.dataset.value]:null;
}
function refocus(key){
  if(!key)return;
  $$('[data-act]').find(b=>b.dataset.act===key[0]&&b.dataset.value===key[1]&&!b.closest('[inert]'))?.focus({preventScroll:true});
}
function render(reset=false){
  const old=focusKey();
  stage();updateCount();
  $$('#flow [data-act="step"]').forEach(b=>{if(+b.dataset.value===step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
  $('#page').innerHTML=[buildPage,purposePage,checkoutPage][step]();
  totals();
  if(reset)$('#scroll').scrollTop=0;
  refocus(old);
}
function go(to){
  step=to;highlight=null;view=to===0?'part':'setup';
  if(!to){section=0;part=build.main;}
  render(true);
}
function openGroup(i){
  step=0;section=i;highlight=null;
  if(i===0){part=build.main;view='part';}
  else if(i===1){
    const bs=getBrains(build);
    const firstPhysical=bs.find(k=>k!=='smol'&&k!=='access');
    part=firstPhysical||build.main;
    view=bs.length>1||!firstPhysical?'setup':'part';
  }
  else view='setup';
  render();
  const group=$('#group-'+i),scroller=$('#scroll');
  if(i<=0){scroller.scrollTop=0;return;}
  const overflow=group.getBoundingClientRect().bottom-scroller.getBoundingClientRect().bottom;
  const potential=group.getBoundingClientRect().top-scroller.getBoundingClientRect().top;
  scroller.scrollTop+=Math.min(potential,Math.max(0,overflow+12));
}
function modal(title,body,dialogClass=''){
  const d=$('#dialog');
  if(!d.open)returnFocus=focusKey();
  d.classList.remove('spec-dialog','lens-dialog');
  if(dialogClass)d.classList.add(dialogClass);
  $('#modal').innerHTML=`<div class="modal-header"><h2 id="modal-title">${title}</h2>${btn('close','',icon('close',20),'circle', 'aria-label="Close dialog"')}</div>${body}<div id="modal-alert" aria-live="polite"></div>`;
  if(!d.open)d.showModal();
  if(dialogClass!=='lens-dialog'){
    d.scrollTop=0;
    ($('#modal input')||$('#modal .circle')).focus({preventScroll:true});
  }
}
function close(){$('#dialog').close();$('#dialog').classList.remove('spec-dialog','lens-dialog','hb-dialog');hbHubOpen=false;hbClient.stopPolling();lensWizard?.markClosed();refocus(returnFocus);returnFocus=null;}
function specs(k){
  const p=P[k];
  const galleryHtml=p.gallery?.length?`<div class="spec-gallery spec-gallery-${k}">${p.gallery.map(g=>`<figure><img src="${esc(g.src)}" alt="${esc(g.label)}" loading="lazy"><figcaption>${esc(g.label)}</figcaption></figure>`).join('')}</div>`:'';
  modal(p.fullName||p.name,`<div class="spec-art">${art(k)}</div><p>${p.copy}</p>
    ${p.note?noteBox(p.note):''}
    ${galleryHtml}
    <dl class="spec-list">${p.specs.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
    <p class="smallrow">Final appearance and delivery timing may vary.</p>
    ${btn('close','','Done','primary wide')}
    ${btn('copy-product',k,icon('copy',16)+' Copy product link','secondary wide')}`);
  $('#dialog').classList.add('spec-dialog');
}
function about(){
  modal(`<img src="./assets/mark.svg" alt="" class="about-mark"> What is Steadwell?`,`<div class="heart-hero"><span class="tag">Private, local-first intelligence</span>
    <h3>AI hardware and open robots you actually own.</h3>
    <p>Steadwell Solutions builds personal AI interfaces, private desktop computers, sovereign RISC-V initiatives, and turnkey open-source robots — designed to run voice, vision, and memory on hardware in your room with zero mandatory cloud.</p></div>
    <div class="about-pillars">
      <div>${icon('tablet',20)}<span><b>Interfaces</b><small>CoRA TH-01 tablet, Steadwell Sight (open-source Brilliant Halo smart glasses), and Steadwell Sound Pocket (screenless audio wearable).</small></span></div>
      <div>${icon('chip',20)}<span><b>Private Brains</b><small>VITA Edge, VITA Studio, and Foundry GX1 run CoRA voice and Trellis memory locally on your own network.</small></span></div>
      <div>${icon('shield',20)}<span><b>Steadwell Private</b><small>Full Purism hardware lineup &amp; Hearts for Freedom — rallying all 2,275 remaining Librem 5 v2 orders to hit the full 2,500 goal.</small></span></div>
      <div>${icon('bot',20)}<span><b>Open Robots</b><small>Turnkey RoboParty Roboto 01 (RP1 &amp; RP1 Pro) humanoids, QUACK, and open-CAD custom builds you can inspect and extend.</small></span></div>
    </div>
    <div class="about-actions">
      ${btn('go-steadwellian','','Build a Steadwellian','primary wide')}
      ${btn('go-private','','Steadwell Private','secondary wide')}
      ${btn('sitetree','','Open full site directory →','textlink')}
    </div>`);
  $('#dialog').classList.add('spec-dialog');
}
function sitetree(){
  modal(`<img src="./assets/mark.svg" alt="" class="about-mark"> Steadwell Directory`,`<p style="margin-top:4px">Jump directly to any studio, product catalog, ambassador workspace, or policy center.</p>
    <div class="sitetree-grid">
      <div class="sitetree-col">
        <span class="sitetree-head">Shop Studios</span>
        <button type="button" class="sitetree-item" data-act="go-steadwellian">${icon('tablet',18)}<span><b>Steadwellian Builder</b><small>CoRA TH-01, Sight, Sound Pocket, VITA &amp; Foundry</small></span></button>
        <button type="button" class="sitetree-item" data-act="go-robots">${icon('bot',18)}<span><b>Robots Studio</b><small>Roboto 01 (RP1 &amp; RP1 Pro) &amp; 3D Prompt Studio</small></span></button>
        <button type="button" class="sitetree-item" data-act="go-private">${icon('shield',18)}<span><b>Steadwell Private</b><small>Purism Hardware Lineup × Hearts for Freedom</small></span></button>
        <button type="button" class="sitetree-item" data-act="go-training">${icon('academy',18)}<span><b>Training Studio</b><small>Train the human (Academy) or the machine (VLA · RL · LoRA)</small></span></button>
      </div>
      <div class="sitetree-col">
        <span class="sitetree-head">Directory &amp; Programs</span>
        <a class="sitetree-item" href="/products/">${icon('shop',18)}<span><b>All Product Links</b><small>Shareable direct SKU &amp; referral URLs</small></span></a>
        <a class="sitetree-item" href="/start/">${icon('sparkle',18)}<span><b>Become an Ambassador</b><small>Free onboarding · Earn up to 25%</small></span></a>
        <a class="sitetree-item" href="/ambassador/">${icon('chart',18)}<span><b>Ambassador Dashboard</b><small>Links, QR code, sales &amp; HeartBadge Draw</small></span></a>
        <button type="button" class="sitetree-item" data-act="go-orders">${icon('heart',18)}<span><b>My Orders &amp; HeartBadge</b><small>Track shipments, Rx lenses &amp; messages</small></span></button>
      </div>
      <div class="sitetree-col is-wide">
        <span class="sitetree-head">Trust &amp; Main Site</span>
        <div class="sitetree-grid" style="margin:0">
          <a class="sitetree-item" href="/legal/">${icon('lock',18)}<span><b>Steadwell Trust Center</b><small>Privacy, terms, 30-day returns &amp; warranty</small></span></a>
          <a class="sitetree-item" href="https://steadwell.solutions" target="_blank" rel="noopener">${icon('ext',18)}<span><b>steadwell.solutions</b><small>Ecosystem home, Form, Access &amp; AR Playground</small></span></a>
        </div>
      </div>
    </div>`);
  $('#dialog').classList.add('spec-dialog');
}
function save(){
  const label=purposes[build.purpose]?.name||`${P[build.main].name} + ${getBrains(build).map(k=>P[k].name).join(' + ')}`;
  modal('Save this build',`<p>Keep this setup and your purpose on this browser. Simulated gifts stay out of saved builds.</p>
    <form id="save-form"><label for="build-name" class="label">Build name</label>
    <input maxlength="55" required id="build-name" value="${esc(label)}">
    <button type="submit" class="primary wide">Save build</button></form>`);
  $('#build-name').select();
}
function library(){
  modal('Saved builds',`<p>Saved on this browser only.</p>
    ${builds.length?builds.map((b,i)=>{
      const q=estimate(b.build);
      return `<div class="bookmark-row">${btn('load',i,`<span class="mini">${art(b.build.main)}</span><span><b>${esc(b.name)}</b><small>${q.total?usd(q.total):'No priced items'} · ${getBrains(b.build).map(k=>P[k].name).join(' + ')}</small></span>`,'row-info')}
        ${btn('delete',i,icon('trash',18),'circle',`aria-label="Remove ${esc(b.name)}"`)}</div>`;
    }).join(''):'<div class="empty"><b>No builds saved yet</b><p>Save a setup to compare it with another later.</p></div>'}
    ${btn('save','','Save current build','primary wide')}${btn('new','','Start a fresh build','secondary wide')}`);
}
function updateHeartBadgeHeader(snap){
  const label=$('#connect-label'),btnEl=$('.heartbutton');
  if(!label||!btnEl)return;
  if(snap.connected&&snap.session){
    const rawName=snap.session.handle||snap.session.displayId||'Member';
    const shown=rawName.length>14?rawName.slice(0,13)+'…':rawName;
    label.textContent=shown.startsWith('@')||shown.includes('-')?shown:'@'+shown;
    btnEl.classList.add('connected');
    btnEl.title=`Connected via HeartBadge (${rawName})${snap.session.isAdmin?' · Admin':''} · Manage orders`;
  }else{
    label.textContent='Connect';
    btnEl.classList.remove('connected');
    btnEl.title='Connect HeartBadge to manage orders';
  }
  robots?.syncMember?.(snap.connected);
}
async function refreshMemberOrders(){
  if(!hbClient.connected){memberOrders=[];return;}
  memberOrdersLoading=true;memberOrdersErr='';
  if(hbHubOpen)paintHeartBadgeHub();
  try{
    memberOrders=await hbClient.fetchMyOrders();
    memberOrdersLoading=false;
  }catch(err){
    memberOrdersLoading=false;
    memberOrdersErr=err.message||'Could not load orders.';
  }
  if(hbHubOpen)paintHeartBadgeHub();
}
async function refreshAmbassador(join=false){
  const owner=hbClient.getSnapshot().session?.memberRef;
  if(!owner||ambassadorBusy)return;
  const generation=++ambassadorGeneration;
  ambassadorOwner=owner;ambassadorBusy=true;ambassadorError='';
  if(hbHubOpen)paintHeartBadgeHub();
  try{
    const res=await fetch('/api/member/ambassador',join?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accept:true}),credentials:'same-origin'}:{credentials:'same-origin'});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||'Could not load ambassador dashboard.');
    if(generation===ambassadorGeneration&&hbClient.getSnapshot().session?.memberRef===owner)ambassadorData=data;
  }catch(err){if(generation===ambassadorGeneration)ambassadorError=err.message||'Could not load ambassador dashboard.';}
  finally{
    if(generation===ambassadorGeneration){ambassadorBusy=false;if(hbHubOpen)paintHeartBadgeHub();}
  }
}
function referralBox(){
  if(incomingReferral){
    const display=referralResolved?.label||(/^[0-9a-f]{32}$/.test(incomingReferral)?'Ambassador link applied':incomingReferral.startsWith('@')?incomingReferral:`@${incomingReferral}`);
    return `<div class="twocol purpose-line referral-applied"><span><b>HeartBadge referral · ${esc(display)}</b><small class="ship-note">${referralResolved?.found?'Verified HeartBadge member. Qualifying items earn them commission at no cost to you.':'Qualifying full-price items (excl. Steadwell Sight) earn them commission. Your price is unchanged.'}</small></span>${btn('clear-referral','','Remove','textlink')}</div>`;
  }
  if(!referralOpen){
    return `<div class="promo-slot referral-slot">${btn('ref-open','','+ Referred by a HeartBadge member?','promo-trigger')}</div>`;
  }
  return `<div class="promo-slot referral-slot"><form class="promo-form" data-ref-form="1">
    <input class="promo-input" id="ref-input" value="${esc(referralDraft)}" maxlength="80" placeholder="HeartBadge profile name or referral code" aria-label="HeartBadge referrer profile name or referral code" ${referralBusy?'disabled':''}>
    <button type="submit" class="promo-apply" ${referralBusy?'disabled':''}>${referralBusy?'Checking…':'Apply'}</button>
    ${btn('ref-close','','Cancel','promo-cancel','type="button"')}
  </form>${referralError?`<div class="promo-err" role="alert">${esc(referralError)}</div>`:''}</div>`;
}
async function applyReferral(){
  const raw=($('#ref-input')?.value??referralDraft).trim().replace(/^@+/,'');
  referralDraft=raw;
  if(!raw){referralError='Enter a HeartBadge profile name (e.g. tank) or referral code.';render();return;}
  referralBusy=true;referralError='';render();
  try{
    const res=await fetch('/api/referral/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({input:raw})});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||'Could not verify referrer right now.');
    if(!data.found){
      if(data.reason==='self_referral')throw new Error('You cannot refer your own order.');
      if(data.reason==='program_paused')throw new Error('The referral program is currently paused.');
      throw new Error(`No verified HeartBadge member or referral code found for "${raw}".`);
    }
    incomingReferral=raw;referralSource='checkout';referralResolved=data;referralOpen=false;referralError='';
    try{sessionStorage.setItem('steadwell.referral',raw);sessionStorage.setItem('steadwell.referralSource','checkout');}catch{}
    toast(`Referrer set to ${data.label}.`);
  }catch(err){
    referralError=err.message||'Could not verify referrer.';
  }finally{
    referralBusy=false;render();
  }
}
function renderAmbassadorCard(){
  const data=ambassadorData;
  const policy=data?.policy;
  if(!data&&!ambassadorBusy&&!ambassadorError)return '';
  const money=c=>usd(c||0);
  const link=data?referralLinks(data,location.origin).vanityUrl:'';
  const shareLabel=data?.shareHandle?fmtMemberHandle(data.shareHandle):'';
  if(!policy?.enabled&&!link&&!data?.sales?.length&&!ambassadorError&&!ambassadorBusy)return '';
  return `<section class="hb-ambassador" aria-label="Steadwell Ambassador">
    <div class="hb-orders-head"><h3>Steadwell commissions</h3><button type="button" class="hb-link-btn" data-hb="refresh-ambassador" ${ambassadorBusy?'disabled':''}>Refresh</button></div>
    ${ambassadorError?`<div class="hb-alert is-err" role="alert">${esc(ambassadorError)}</div>`:''}
    ${ambassadorBusy?'<p class="hb-sub" role="status">Loading commission activity…</p>':''}
    ${policy?.enabled?`<div class="hb-ambassador-hero"><div><small>${policy.promo?'Up to':'Sales rate'}</small><strong>${policy.rateBps/100}%</strong></div><div><b>Earn commissions on qualifying referrals.</b><small>${policy.rateBps/100}% Retail &amp; Access · ${policy.workshopRateBps/100}% Workshop/Studio · ${policy.roboticsRateBps/100}% Robotics (RP1 / Pro).</small><small>${policy.promo?'Full-price orders through Dec 31, 2026 ET · Sight excluded.':''}</small></div></div>`:'<p class="hb-sub">New referral earnings are paused. Your prior activity remains available.</p>'}
    ${link?`<div class="hb-ambassador-link"><label for="ambassador-link">Your personal share link ${shareLabel?`<span class="muted">(${esc(shareLabel)} also works at checkout)</span>`:''}</label><div><input id="ambassador-link" class="hb-text-input" readonly value="${esc(link)}"><button type="button" class="hb-btn hb-btn-dark" data-hb="copy-referral">Copy link</button></div></div>`:''}
    <div class="hb-hub-stats"><div><strong>${money(data?.totals?.readyCents??data?.totals?.approvedCents)}</strong><small>Ready to credit</small></div><div><strong>${money(data?.totals?.creditedCents??data?.totals?.paidCents)}</strong><small>Credited</small></div><div><strong>${money(data?.totals?.pendingCents)}</strong><small>Awaiting payment</small></div></div>
    ${data?.sales?.length?`<div class="hb-ambassador-sales">${data.sales.map(s=>`<div><span><b>${esc(s.orderNumber)}${s.kind==='access_renewal'?' · Access renewal':''}</b><small>${esc(commissionLabels[s.status]||s.status)}${s.periodStart?' · '+esc(new Date(s.periodStart).toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'})):''}</small>${s.lines?.length?s.lines.map(l=>`<small>${esc(l.name)} · ${l.rateBps/100}% · ${money(l.commissionCents)}</small>`).join(''):`<small>${s.rateBps/100}%</small>`}</span><strong>${money(s.commissionCents)}</strong></div>`).join('')}</div>`:'<p class="hb-sub">No referred orders yet. Share your link or HeartBadge profile name to start earning.</p>'}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center">
      <a class="hb-btn hb-btn-primary" href="/ambassador/">Open Ambassador Dashboard →</a>
      ${!data?.agreementCurrent&&policy?.enabled?`<a class="hb-btn" href="/start/">Review ambassador terms</a>`:''}
    </div>
    <p class="hb-privacy-note">Commissions apply to full-price qualifying orders under schedule <span style="font-family:ui-monospace,Menlo,monospace">${esc(policy?.scheduleVersion||'commissions-2026-12-v1')}</span>. Steadwell Sight, Sight lenses, promo-discounted orders, self-referrals, tax &amp; shipping are excluded.</p>
  </section>`;
}
function fmtMemberHandle(raw){
  const clean=String(raw||'').trim().replace(/^@+/,'');
  if(!clean)return 'Member';
  if(/^HB-/i.test(clean))return clean;
  return '@'+clean;
}
function renderOrderStepper(status){
  const steps=[['ordered','Ordered'],['processing','Preparing'],['shipped','Shipped'],['delivered','Delivered']];
  const idx=status==='delivered'?3:status==='shipped'?2:status==='processing'?1:status==='canceled'?-1:0;
  return `<div class="hb-stepper" aria-label="Order progress">${steps.map(([,label],i)=>`<span class="hb-step${idx>=i?' is-done':''}${idx===i?' is-now':''}"><i></i>${label}</span>`).join('')}</div>`;
}
function renderMemberOrderCard(o){
  const editing=memberEditOrderId===o.id;
  const activeTab=editing?memberOrderTab:'overview';
  const msgs=Array.isArray(o.messages)?o.messages:[];
  const loop=o.openLoop||{};
  const addr=o.shippingAddress||{};
  const dateStr=o.createdAt?new Date(o.createdAt.includes('T')?o.createdAt:o.createdAt.replace(' ','T')+'Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
  const trackHtml=o.trackingNumber
    ? `<div class="hb-ord-track">${icon('truck',15)}<span><b>${esc(o.trackingCarrier||'Carrier')}</b> · <code>${esc(o.trackingNumber)}</code></span><span class="hb-track-actions"><button type="button" class="hb-link-btn" data-hb-copy="${esc(o.trackingNumber)}">Copy</button>${o.trackingUrl?`<a href="${esc(o.trackingUrl)}" target="_blank" rel="noopener">Track ↗</a>`:''}</span></div>`
    : '';
  const lensHtml=o.sightLensSummary
    ? `<div class="hb-ord-banner">${icon('glasses',15)}<span><b>Custom Cut Halo Lenses:</b> ${esc(o.sightLensSummary.summary)} (${esc(o.sightLensSummary.rxBadge)}) · Fitted in 1 package</span></div>`
    : '';
  const accessHtml=o.accessSummary
    ? `<div class="hb-ord-banner is-cloud">${icon('cloud',15)}<span><b>Steadwell Access:</b> ${esc(o.accessSummary.label)} · Active private cloud</span></div>`
    : '';
  const robotHtml=o.roboticsSummary
    ? `<div class="hb-ord-banner is-robot">${icon('bot',15)}<span><b>${esc((o.roboticsSummary.modelId||'RP1').toUpperCase())}</b> · ${esc(o.roboticsSummary.paint||'')} / ${esc(o.roboticsSummary.trim||'')} · ${esc(o.roboticsSummary.head||'')} head${o.roboticsSummary.balanceDueCents>0?` · Balance due ${usd(o.roboticsSummary.balanceDueCents)}`:''}</span></div>`
    : '';
  const trainingHtml=o.trainingSummary
    ? (o.trainingSummary.status==='completed'&&o.trainingSummary.badge
        ? `<div class="hb-ord-banner is-training"><b>${icon('heart',15)} ${esc(o.trainingSummary.badge.name)} earned</b><span>${esc(o.trainingSummary.name)} training complete · <code>${esc(o.trainingSummary.badge.credentialId)}</code>${o.trainingSummary.badge.badgeHash?` · <code>${esc(String(o.trainingSummary.badge.badgeHash).replace('sha256:','').slice(0,10))}</code>`:''}</span></div>`
        : `<div class="hb-ord-banner is-training">${icon('academy',15)}<span><b>Steadwell Academy:</b> ${esc(o.trainingSummary.name)} training · ${o.trainingSummary.status==='enrolled'?'seat confirmed — complete your session to earn the Steadwell Heart Badge':'seat reserved until payment completes'}</span></div>`)
    : '';
  const loopTag=loop.hasOpenLoop
    ? `<span class="hb-ord-pill ${loop.awaiting==='member'?'is-loop-you':'is-loop-us'}">${loop.awaiting==='member'?'Action needed':'Awaiting Steadwell'}</span>`
    : (loop.status==='resolved'?`<span class="hb-ord-pill is-paid">Resolved</span>`:'');
  const cancelTag=o.cancelRequested?`<span class="hb-ord-pill is-warn">Hold requested</span>`:'';
  const addrFormatted=[o.shippingName,addr.line1,addr.line2,`${addr.city||''}${addr.state?', '+addr.state:''} ${addr.postal_code||''}`.trim(),addr.country].filter(Boolean).join('\n');

  const tabsHtml=editing
    ? `<div class="hb-ord-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="${activeTab==='overview'}" class="hb-ord-tab${activeTab==='overview'?' active':''}" data-hb="order-tab" data-id="${esc(o.id)}" data-otab="overview">Details</button>
        <button type="button" role="tab" aria-selected="${activeTab==='shipping'}" class="hb-ord-tab${activeTab==='shipping'?' active':''}" data-hb="order-tab" data-id="${esc(o.id)}" data-otab="shipping">Shipping</button>
        <button type="button" role="tab" aria-selected="${activeTab==='messages'}" class="hb-ord-tab${activeTab==='messages'?' active':''}" data-hb="order-tab" data-id="${esc(o.id)}" data-otab="messages">Messages${msgs.length?` (${msgs.length})`:''}</button>
      </div>`
    : '';

  const shippingPane=`<div class="hb-pane">
    ${o.editable
      ? `<form class="hb-ship-form" data-hb-form="order-shipping" data-id="${esc(o.id)}">
          <div class="hb-claim-grid">
            <label class="hb-label">Recipient name<input name="shippingName" class="hb-text-input" value="${esc(o.shippingName||'')}" required placeholder="Full name"></label>
            <label class="hb-label">Delivery phone<input name="customerPhone" class="hb-text-input" value="${esc(o.shippingPhone||'')}" placeholder="+1 (555) 000-0000"></label>
          </div>
          <label class="hb-label">Street address<input name="line1" class="hb-text-input" value="${esc(addr.line1||'')}" required placeholder="Street address"></label>
          <label class="hb-label">Apt / Suite (optional)<input name="line2" class="hb-text-input" value="${esc(addr.line2||'')}" placeholder="Apt, suite, lab room"></label>
          <div class="hb-claim-grid">
            <label class="hb-label">City<input name="city" class="hb-text-input" value="${esc(addr.city||'')}" required placeholder="Austin"></label>
            <label class="hb-label">State / Province<input name="state" class="hb-text-input" value="${esc(addr.state||'')}" placeholder="TX"></label>
          </div>
          <div class="hb-claim-grid">
            <label class="hb-label">Postal code<input name="postal_code" class="hb-text-input" value="${esc(addr.postal_code||'')}" required placeholder="78701"></label>
            <label class="hb-label">Country<input name="country" class="hb-text-input" maxlength="2" value="${esc(addr.country||'US')}" placeholder="US" style="text-transform:uppercase"></label>
          </div>
          <div class="hb-verify-row">
            <button type="button" class="hb-btn hb-btn-secondary" data-hb="verify-shipping" data-id="${esc(o.id)}">Verify address</button>
            <button type="submit" class="hb-btn hb-btn-dark">Save shipping details</button>
          </div>
          <div class="hb-verify-out" id="hb-verify-${esc(o.id)}" hidden></div>
        </form>`
      : `<div class="hb-ship-locked"><strong>Shipping locked (${esc(o.fulfillmentStatus)})</strong><pre>${esc(addrFormatted||'No shipping address on file')}</pre><p class="hb-hint">This shipment has left our bench. Send a message in the Messages tab if you need carrier help.</p></div>`}
    ${o.sightLensSummary?.needsRx&&o.editable?`<div class="hb-rx-attach">
      <label class="hb-label" for="hb-rx-${esc(o.id)}">Upload your prescription for Sight (JPG, PNG, or PDF)</label>
      <input type="file" id="hb-rx-${esc(o.id)}" data-hb-rx-order="${esc(o.id)}" accept="image/jpeg,image/png,image/webp,application/pdf">
    </div>`:''}
  </div>`;

  const messagesPane=`<div class="hb-pane">
    <div class="hb-thread-list">
      ${msgs.length?msgs.map(m=>{
        const isMe=m.senderRole==='member';
        const shortHash=m.contentHash?m.contentHash.replace('sha256:','').slice(0,8):'';
        return `<article class="hb-msg ${isMe?'is-me':'is-team'}">
          <div class="hb-msg-head"><b>${isMe?'You':'Steadwell'}</b> · <span>${esc(m.topicLabel||'General')}</span><small>${esc(m.createdAt?new Date(m.createdAt.includes('T')?m.createdAt:m.createdAt.replace(' ','T')+'Z').toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'')}</small></div>
          ${m.subject?`<div class="hb-msg-subj">${esc(m.subject)}</div>`:''}
          <p class="hb-msg-body">${esc(m.body)}</p>
          <div class="hb-msg-foot"><span>${esc(m.loopLabel||'Logged')}</span>${shortHash?`<code>sha256:${esc(shortHash)}</code>`:''}</div>
        </article>`;
      }).join(''):`<p class="hb-hint">No messages yet. Ask about shipping, your optical Rx, or your build — everything stays organized by topic on your HeartBadge thread.</p>`}
    </div>
    <form class="hb-msg-form" data-hb-form="order-message" data-id="${esc(o.id)}">
      <div class="hb-claim-grid">
        <label class="hb-label">Topic
          <select name="topic" class="hb-text-input">
            <option value="shipping">Shipping &amp; address</option>
            <option value="optical_rx">Optical Rx &amp; lenses</option>
            <option value="robotics">Robotics build / PO</option>
            <option value="billing">Billing &amp; receipt</option>
            <option value="access">Steadwell Access</option>
            <option value="general">General</option>
          </select>
        </label>
        <label class="hb-label">Subject (optional)
          <input name="subject" maxlength="120" class="hb-text-input" placeholder="e.g. Gate code or delivery timing">
        </label>
      </div>
      <label class="hb-label">Message to Steadwell
        <textarea name="body" rows="2" maxlength="1800" required class="hb-textarea" placeholder="Write a message about this order…"></textarea>
      </label>
      <div class="hb-msg-actions">
        <span class="hb-hint">Replies from us arrive from <code>no-reply@steadwell.solutions</code> and appear here.</span>
        <button type="submit" class="hb-btn hb-btn-dark">Send message</button>
      </div>
    </form>
  </div>`;

  const addrLine=o.hasShippable!==false
    ? (o.addressComplete
        ? `<div class="hb-ord-dest">${icon('truck',14)}<span>Ship to: <b>${esc(o.shippingName||'')}</b> · ${esc([addr.city,addr.state,addr.postal_code].filter(Boolean).join(', '))}</span>${o.editable?`<button type="button" class="hb-link-btn" data-hb="open-order-tab" data-id="${esc(o.id)}" data-otab="shipping">Edit</button>`:''}</div>`
        : `<div class="hb-ord-dest is-missing">${icon('info',14)}<span><b>Shipping address needed</b> before we can print your label</span>${o.editable?`<button type="button" class="hb-link-btn" data-hb="open-order-tab" data-id="${esc(o.id)}" data-otab="shipping">Add address</button>`:''}</div>`)
    : '';
  const overviewPane=`<div class="hb-pane">
    <ul class="hb-ord-items">${(o.items||[]).map(i=>`<li><span>${esc(i.name)}${i.quantity>1?' × '+i.quantity:''}</span><b>${usd((i.finalUnitAmountCents??i.unitAmountCents??0)*(i.quantity||1))}</b></li>`).join('')}</ul>
    <div class="hb-ord-total"><span>Total (${o.shippingCents?usd(o.shippingCents)+' shipping':'Free shipping'})</span><strong>${usd(o.totalCents)}</strong></div>
    ${addrLine}${trackHtml}${lensHtml}${accessHtml}${robotHtml}${trainingHtml}
    ${o.editable&&!cancelTag?`<div class="hb-ord-foot-actions"><button type="button" class="hb-link-btn is-danger" data-hb="request-cancel" data-id="${esc(o.id)}">Request hold / cancellation</button></div>`:''}
  </div>`;

  return `<article class="hb-order-card${editing?' is-open':''}">
    <div class="hb-ord-head">
      <div><strong class="hb-ord-num">${esc(o.orderNumber)}</strong><small>${esc(dateStr)}${o.threadHeadHash?` · thread ${esc(o.threadHeadHash.replace('sha256:','').slice(0,8))}`:''}</small></div>
      <div class="hb-ord-pills">
        <span class="hb-ord-pill is-${esc(o.status)}">${esc(o.status.replace('_',' '))}</span>
        <span class="hb-ord-pill is-${esc(o.fulfillmentStatus)}">${esc(o.fulfillmentStatus)}</span>
        ${loopTag}${cancelTag}
      </div>
    </div>
    ${o.status==='paid'?renderOrderStepper(o.fulfillmentStatus):''}
    ${editing?tabsHtml+`<div class="hb-ord-edit">${activeTab==='shipping'?shippingPane:activeTab==='messages'?messagesPane:overviewPane}</div>`:overviewPane}
    <div class="hb-ord-actions">
      <button type="button" class="textlink" data-hb="open-order-tab" data-id="${esc(o.id)}" data-otab="overview">${editing&&activeTab==='overview'?'Collapse':'Details'}</button>
      <button type="button" class="textlink" data-hb="open-order-tab" data-id="${esc(o.id)}" data-otab="shipping">${o.editable?(o.addressComplete?'Edit shipping':'Add shipping address'):'Shipping address'}</button>
      <button type="button" class="textlink" data-hb="open-order-tab" data-id="${esc(o.id)}" data-otab="messages">Messages${msgs.length?` (${msgs.length})`:''}</button>
    </div>
  </article>`;
}
function paintHeartBadgeHub(){
  const snap=hbClient.getSnapshot();
  if(!snap.connected||!snap.session){
    const body=renderHeartBadgeConnectMarkup(snap,{
      nextPath:'/#orders',
      heading:'Connect your HeartBadge',
      subtitle:'Sign in with HeartBadge to view and manage your Steadwell orders, track shipments, upload Sight prescriptions, and unlock Prompt Studio.',
      esc,
    });
    const extra=`<div class="hb-secondary-links">${btn('sponsor-preview','','Preview HeartBadge gift sponsorship','textlink')}</div>`;
    modal(`${icon('heart',22)} HeartBadge Connect`,body+extra,'hb-dialog');
    return;
  }
  const s=snap.session;
  const handleLabel=s.handle||s.displayId||'Member';
  const adminCard=s.isAdmin
    ? `<div class="hb-admin-callout">
        <div><b>Steadwell Admin Console</b><small>Signed in as authorized admin <code>${esc(handleLabel)}</code></small></div>
        <a class="hb-btn hb-btn-primary" href="/admin">Open Admin Console →</a>
      </div>`
    : '';
  const ordersSection=memberOrdersLoading
    ? '<p class="hb-sub">Loading your Steadwell orders…</p>'
    : memberOrdersErr
      ? `<div class="hb-alert is-err">${esc(memberOrdersErr)}</div>`
      : memberOrders.length
        ? `<div class="hb-orders-list">${memberOrders.map(renderMemberOrderCard).join('')}</div>`
        : `<div class="hb-empty-orders"><b>No orders linked yet</b><p>Orders placed while connected appear here automatically. Already ordered as a guest? Link it below with your order number and checkout email.</p></div>`;
  const claimForm=memberClaimOpen
    ? `<form class="hb-claim-form" data-hb-form="claim-order">
        <div class="hb-claim-grid">
          <input name="orderNumber" required placeholder="Order # (SW-2026-...)" class="hb-text-input">
          <input name="email" type="email" required placeholder="Checkout email" class="hb-text-input">
        </div>
        ${memberClaimErr?`<div class="hb-alert is-err">${esc(memberClaimErr)}</div>`:''}
        <div class="hb-claim-actions"><button type="submit" class="hb-btn hb-btn-dark">Link order</button><button type="button" class="hb-link-btn" data-hb="toggle-claim">Cancel</button></div>
      </form>`
    : `<button type="button" class="textlink" data-hb="toggle-claim">+ Link an earlier order by order # &amp; email</button>`;
  const passkeyCta=snap.capabilities?.passkeysEnabled&&snap.browserSupportsPasskeys
    ? `<button type="button" class="hb-link-btn" data-hb="enroll-passkey">Add passkey on this device</button>`
    : '';
  const openLoopsCount=memberOrders.filter(o=>o.openLoop?.hasOpenLoop).length;
  const shippedCount=memberOrders.filter(o=>['shipped','delivered'].includes(o.fulfillmentStatus)).length;
  const hubStats=memberOrders.length
    ? `<div class="hb-hub-stats">
        <div><strong>${memberOrders.length}</strong><small>Orders</small></div>
        <div class="${openLoopsCount?'is-active':''}"><strong>${openLoopsCount}</strong><small>Open threads</small></div>
        <div><strong>${shippedCount}</strong><small>Shipped / done</small></div>
      </div>`
    : '';
  const body=`<div class="hb-member-bar">
      <div class="hb-member-id">
        <span class="hb-avatar">${icon('heart',18)}</span>
        <div>
          <strong>${esc(fmtMemberHandle(handleLabel))}</strong>
          <small>${esc(s.badgeTier||'HeartBadge')}${s.founder?' · ★ Founder':''} · via ${esc(s.method)}</small>
        </div>
      </div>
      <div class="hb-member-btns">${passkeyCta}<button type="button" class="hb-link-btn" data-hb="logout">Sign out</button></div>
    </div>
    ${snap.lastNotice?`<div class="hb-alert is-ok">${esc(snap.lastNotice)}</div>`:''}
    ${snap.lastError?`<div class="hb-alert is-err">${esc(snap.lastError)}</div>`:''}
    ${memberOrderMsg?`<div class="hb-alert is-ok">${esc(memberOrderMsg)}</div>`:''}
    ${adminCard}
    ${renderAmbassadorCard()}
    ${hubStats}
    <div class="hb-orders-head"><h3>Your Steadwell orders</h3><button type="button" class="hb-link-btn" data-hb="refresh-orders">Refresh</button></div>
    ${ordersSection}
    <div class="hb-claim-wrap">${claimForm}</div>
    <p class="hb-privacy-note">Private to your HeartBadge · Threads are organized by topic &amp; SHA-256 chained for future CoRA assistance.</p>
    <div class="hb-member-foot">
      <button type="button" class="textlink" data-hb="open-prompt-studio">Open Robotics Prompt Studio</button>
      ${btn('sponsor-preview','','Preview part sponsorship','textlink')}
    </div>`;
  modal(`${icon('heart',22)} HeartBadge · Member Hub`,body,'hb-dialog');
}
function openHeartBadgeHub(){
  hbHubOpen=true;
  memberOrderMsg='';
  memberClaimErr='';
  paintHeartBadgeHub();
  if(hbClient.connected){
    refreshMemberOrders();
    refreshAmbassador();
  }else if(hbClient.capabilities?.heartcodeEnabled&&!hbClient.pair&&!hbClient.offlineMode){
    hbClient.startPair();
  }
}
function heart(){
  modal(icon('heart',23)+' HeartBadge',`<div class="heart-hero"><span class="tag">Sponsorship preview</span><h3>Let someone gift a part.</h3>
    <p>Choose a priced item or the whole build. A friend, family member or organization could cover it directly with Steadwell.</p></div>
    <p>In the proposed flow, your HeartBadge identifies the request in HeartDash. You decide whether to include your purpose. Your delivery details stay private.</p>
    <p class="smallrow">This demo uses no account, membership charges, rewards or tokens. It won’t send a request or collect money.</p>
    ${btn('sponsor','',covered?'View simulated gift':estimate(build).total?'Try sponsorship':'Review your build','primary wide')}${btn('close','','Back to builder','secondary wide')}`);
}
function requestText(){
  const q=support(build,target);
  return `Steadwell build request (preview)\nWould you like to cover ${q.items.map(r=>r.name).join(' + ')} for my Steadwellian?${shareNote&&purposeText()?'\nMy purpose — '+purposeText():''}\nParts subtotal — ${usd(q.amount)} before tax and shipping. This is a draft only. No payment link is active.`;
}
function request(){
  const q=support(build,target);
  modal('Sponsor’s view',`<div class="heart-hero"><div class="twocol"><b>${icon('heart',17)} HeartBadge</b><span class="tag">Preview</span></div>
    <h3>Help complete my Steadwellian</h3>${shareNote&&purposeText()?`<p class="purpose-quote">${esc(purposeText())}</p>`:''}</div>
    ${q.items.map(r=>rowMarkup(r)).join('')}
    <div class="twocol sum-line"><b>Gift subtotal</b><strong>${usd(q.amount)}</strong></div>
    <p class="smallrow">Before tax and shipping. This would pay Steadwell for the selected parts. There’s no cash payout to the recipient.</p>
    <p class="smallrow">Demo only. No payment, account connection or message will be created.</p>
    ${btn('gift','',`Simulate ${usd(q.amount)} gift`,'primary wide')}${btn('copy','',icon('copy',17)+'Copy draft invitation','secondary wide')}
    <textarea id="draft" readonly hidden aria-label="Draft invitation">${esc(requestText())}</textarea>`);
}
function orderPreview(){
  const q=estimate(build),gift=support(build,covered);
  modal('Checkout preview',`<div class="heart-hero"><span class="tag">Simulation</span><h3>${gift.remaining?'Your order summary':'All priced parts covered'}</h3>
    <p>This is a preview. No order was placed and no payment was collected.</p></div>
    ${q.priced.map(r=>rowMarkup(r)).join('')}
    ${covered?`<div class="twocol sum-line"><b>Simulated gift</b><b>−${usd(gift.amount)}</b></div>`:''}
    <div class="twocol sum-line"><b>Your share</b><strong>${usd(gift.remaining)}</strong></div>
    <p class="smallrow">Tax and shipping would be calculated separately. ${q.later.length?'Coming-soon items stay on your saved plan.':''}</p>
    ${btn('save','','Save build','primary wide')}${btn('close','','Back to review','secondary wide')}`);
}
function pick(k){
  if(interfaces.includes(k)){
    const swap=build.extras.includes(k);
    updateBuild(changeInterface(build,k),k);
    if(swap)toast('Main interface switched. Both items are still in your build.');
    return;
  }
  const active=getBrains(build);
  const current=build.accessAddOn&&!active.includes('access')?[...active,'access']:active;
  const has=current.includes(k);
  if(has&&current.length===1){
    toast('Keep at least one brain selected — select another brain first to switch.');
    return;
  }
  const nextBrains=has?current.filter(b=>b!==k):ALL_BRAINS.filter(b=>current.includes(b)||b===k);
  if(has){
    const remove=build.extras.filter(v=>required(v,nextBrains));
    if(remove.length){
      modal('Remove '+P[k].name+'?',`<p>Removing ${P[k].name} also removes ${remove.map(v=>P[v].name).join(' and ')} because your remaining brain selection doesn’t support it.</p>${btn('confirm-brain',k,'Remove both','primary wide')}${btn('close','','Keep current setup','secondary wide')}`);
      return;
    }
  }
  focusBrain=has?(nextBrains[0]||'smol'):k;
  const previewKey=k==='smol'||k==='access'?(nextBrains.find(b=>b!=='smol'&&b!=='access')||build.main):k;
  updateBuild(
    restore({...build,brains:nextBrains,brain:nextBrains[0],accessAddOn:false}),
    has?(nextBrains.find(b=>b!=='smol'&&b!=='access')||build.main):previewKey,
    nextBrains.length>1||(has?nextBrains.every(b=>b==='smol'||b==='access'):k==='smol'||k==='access')?'setup':'part'
  );
}
function toggleExtra(k){
  const need=required(k,build);
  if(need){modal('Before adding '+P[k].name,`<p>${need}</p>${btn('jump-brain','','Choose a brain','primary wide')}`);return;}
  const has=build.extras.includes(k);
  const next=restore({...build,extras:has?build.extras.filter(v=>v!==k):[...build.extras,k]});
  updateBuild(next,has?next.main:k,'setup');
  if(!has&&P[k].price===null)toast(P[k].name+' added for later. No price included.');
}
function applyPreset(key){
  const next=preset(build,key),q=estimate(next);
  modal('Use this setup?',`<p>Replace your current part choices with this recommendation. Your note and background will stay.</p>${q.rows.map(r=>rowMarkup(r)).join('')}
    <div class="twocol sum-line"><b>Priced parts</b><strong>${usd(q.total)}</strong></div>${btn('confirm-preset',key,'Apply setup','primary wide')}${btn('close','','Keep my choices','secondary wide')}`);
}
function showFunding(){
  close();method='sponsor';go(2);
  if(estimate(build).total)$('#scroll').scrollTop=$('#scroll').scrollHeight;
}
async function applyPromo(k){
  const code=(promoDraft[k]||'').trim();
  if(!code){promoError[k]='Enter a coupon code.';render();return;}
  promoBusy=k;promoError[k]='';render();
  try{
    const res=await fetch('/api/promo/validate',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({itemKey:k,code})
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!data.valid||!data.promo){
      throw new Error(data.error||'Invalid coupon code.');
    }
    promos[k]=data.promo;
    promoOpen[k]=false;
    promoDraft[k]='';
    promoError[k]='';
    promoBusy='';
    render();
    toast(`${data.promo.code} applied to ${P[k].name} (−${usd(data.promo.discountCents)}).`);
  }catch(err){
    promoBusy='';
    promoError[k]=err.message||'Could not validate code.';
    render();
  }
}
async function startCheckout(){
  if(checkingOut)return;
  const q=estimate(build);
  if(q.recurringPlan&&!$('#access-rosca-consent')?.checked){
    toast('Confirm recurring Steadwell Access billing terms before continuing.');
    $('#access-rosca-consent')?.focus();
    return;
  }
  checkingOut=true;totals();
  try{
    const activePromos=Object.fromEntries(Object.entries(promos).map(([k,p])=>[k,p.code]));
    const res=await fetch('/api/checkout',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        build,
        promos:activePromos,
        referrer:incomingReferral,
        referralCode:incomingReferral,
        referralSource,
        legalPolicyVersion:'v0.1-draft',
        legalAccepted:true,
        accessTermsAccepted:Boolean(q.recurringPlan&&$('#access-rosca-consent')?.checked),
      })
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!data.url){
      const err=new Error(data.error||'Checkout is unavailable right now. Please try again.');
      err.code=data.code||null;
      throw err;
    }
    window.location.assign(data.url);
  }catch(err){
    checkingOut=false;totals();
    if(err.code==='training_sold_out')loadCatalogState();
    toast(err.message||'Could not start checkout.');
  }
}
async function loadCatalogState(){
  try{
    const res=await fetch('/api/catalog',{headers:{Accept:'application/json'}});
    if(!res.ok)return;
    const data=await res.json();
    catalogState={
      configured:Boolean(data.checkoutConfigured),
      stripeMode:data.stripeMode||null,
      shipping:data.shipping||{thresholdCents:SHIPPING_THRESHOLD_CENTS,flatRateCents:FLAT_SHIPPING_CENTS,label:'$49 flat US shipping on orders over $299'},
      training:data.training||null
    };
    trainingUI?.refreshAvailability?.(data.training);
    if(step===2||(step===0&&section===2))render();
    robots?.refresh?.();
  }catch{}
}
function trainingReceiptStatus(t){
  if(t.status==='completed'&&t.badge)return `— complete! ${esc(t.badge.name)} earned (${esc(t.badge.credentialId)}).`;
  if(t.status==='enrolled')return `— seat confirmed with your order. Complete your session to earn the ${esc(TRAINING_BADGE_NAME)}.`;
  if(t.status==='held')return '— seat reserved; it confirms as soon as payment settles.';
  return '— seat released.';
}
function showOrderReceipt(order){
  const labels={paid:'Order confirmed',pending:'Payment processing',payment_failed:'Payment failed',expired:'Checkout expired',refunded:'Refunded'};
  const title=labels[order.status]||'Order status';
  const badge=order.stripeMode==='test'?'Test mode':order.status==='paid'?'Paid':'Status';
  const shipLabel=order.shippingCents===0?'Free':usd(order.shippingCents);
  const itemRows=(order.items||[]).map(item=>`<div class="order-row"><span class="mini">${art(item.key)}</span><span><small>${esc(item.category||'Item')}</small><b>${esc(item.name)}</b></span><span class="amt">${usd(item.unitAmountCents*item.quantity)}</span></div>`).join('');
  modal(title,`<div class="heart-hero"><div class="twocol"><b>${esc(order.orderNumber)}</b><span class="tag">${badge}</span></div>
    <p>${order.status==='paid'?'Thank you! Your order has been recorded and Stripe will email your receipt.':'Your order record is saved. Refresh in a moment if payment just completed.'}</p></div>
    ${itemRows}
    <div class="twocol sum-line"><b>Subtotal</b><span>${usd(order.subtotalCents)}</span></div>
    ${order.discountCents?`<div class="twocol sum-line"><b>Discount${order.promoCode?` (${esc(order.promoCode)})`:''}</b><span class="amt-new">−${usd(order.discountCents)}</span></div>`:''}
    <div class="twocol sum-line"><b>Shipping</b><span>${shipLabel}</span></div>
    <div class="twocol sum-line"><b>Sales tax</b><span>${usd(order.taxCents)}</span></div>
    <div class="twocol sum-line"><b>Total</b><strong>${usd(order.totalCents)}</strong></div>
    ${order.accessSummary?`<div class="lw-concierge lw-receipt-note">${icon('cloud',18)}<span><b>Steadwell Access Private Cloud Active:</b> ${esc(order.accessSummary.label)}. Manage or cancel your subscription anytime via Stripe billing.</span></div>`:''}
    ${order.sightLensSummary?`<div class="lw-concierge lw-receipt-note">${icon('glasses',18)}<span><b>Custom Halo lenses queued:</b> ${esc(order.sightLensSummary.summary)} (${esc(order.sightLensSummary.rxBadge)}). Steadwell’s autonomous optical agent handles lens ordering &amp; installation so your Sight arrives ready to wear in one package.</span></div>`:''}
    ${order.trainingSummary?`<div class="lw-concierge lw-receipt-note">${icon('academy',18)}<span><b>Steadwell Academy training:</b> ${esc(order.trainingSummary.name)} ${trainingReceiptStatus(order.trainingSummary)}</span></div>`:''}
    ${order.laterItems?.length?`<p class="smallrow">Not included in this charge: ${order.laterItems.map(i=>esc(i.name)).join(', ')}.</p>`:''}
    ${btn('close','','Back to builder','primary wide')}`);
}
async function checkCheckoutReturn(){
  const params=new URLSearchParams(window.location.search);
  const status=params.get('checkout');
  if(!status)return;
  const sessionId=params.get('session_id');
  window.history.replaceState({},'',window.location.pathname+window.location.hash);
  if(status==='canceled'){
    if(window.location.hash.startsWith('#robotics'))robots.goCheckout();
    else go(2);
    toast('Checkout canceled. Your configuration is still ready.');
    return;
  }
  if(status==='success'&&sessionId){
    try{
      const res=await fetch('/api/order?session_id='+encodeURIComponent(sessionId));
      const data=await res.json().catch(()=>({}));
      if(res.ok&&data.order)showOrderReceipt(data.order);
      else toast(data.error||'Order saved. Check your email for your Stripe receipt.');
    }catch{
      toast('Could not load order status. Check your email for your Stripe receipt.');
    }
  }
}
function advance(){
  if(!step){if(section===0||section===1)openGroup(section+1);else go(1);return;}
  if(step===1){go(2);return;}
  if(!estimate(build).total)save();
  else if(method==='sponsor'&&!covered)request();
  else if(covered)orderPreview();
  else startCheckout();
}
function setExpanded(yes){
  expanded=yes;highlight=null;stage();
  $('#expand').focus({preventScroll:true});
}
function load(data){
  if(!$('#trainingApp').hidden||!$('#privateApp')?.hidden)robots.showSystems();
  close();resetSponsor();method='self';promos={};promoOpen={};promoDraft={};promoError={};build=restore(data);focusBrain=getBrains(build)[0]||'smol';go(0);
}
function handle(act,v,b){
  const key=focusKey();
  switch(act){
    case 'step':go(+v);break;
    case 'section':openGroup(+v===section?-1:+v);break;
    case 'jump-brain':close();openGroup(1);break;
    case 'next':advance();break;
    case 'pick':pick(v);break;
    case 'focus-brain':focusBrain=v;part=(v==='smol'||v==='access')?build.main:v;view=(v==='smol'||v==='access')?'setup':'part';render();break;
    case 'confirm-brain':{
      close();
      const active=getBrains(build);
      const current=build.accessAddOn&&!active.includes('access')?[...active,'access']:active;
      const nextBrains=current.filter(bk=>bk!==v);
      const safeBrains=nextBrains.length?nextBrains:['smol'];
      focusBrain=safeBrains[0];
      updateBuild(restore({...build,brains:safeBrains,brain:safeBrains[0],accessAddOn:false}),build.main,'setup');
      break;
    }
    case 'access-plan':updateBuild(restore({...build,accessPlan:v==='yearly'?'yearly':'monthly'}),part,view);break;
    case 'access-addon':updateBuild(restore({...build,accessAddOn:!build.accessAddOn}),part,view);break;
    case 'extra':toggleExtra(v);break;
    case 'training':{
      const pkg=TP[v];
      if(!pkg)break;
      if(trainingIsSoldOut(v)){toast(`${pkg.name} seats just sold out. Choose another package or check back soon.`);break;}
      const on=build.training===v;
      updateBuild(restore({...build,training:on?null:v}),part,view);
      toast(on?'Training removed from your build.':`${pkg.name} training added — ${usd(pkg.price)}. Seats are confirmed first come, first served at checkout.`);
      break;
    }
    case 'training-info':trainingDetails(v);break;
    case 'copy-product':{
      const link=resolveProductLink(v);
      if(!link)break;
      const url=location.origin+productPath(link);
      const done=()=>toast(`Product link copied — ${url}`);
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(url).then(done,()=>toast(url));
      else toast(url);
      break;
    }
    case 'edition':build.edition=v;render();break;
    case 'owned':resetSponsor();build.owned=!build.owned;prunePromos(build);render();break;
    case 'clear-referral':incomingReferral=null;referralResolved=null;referralDraft='';referralError='';clearRefCookie();try{sessionStorage.removeItem('steadwell.referral');sessionStorage.removeItem('steadwell.referralSource');}catch{}render();robots?.refresh?.();break;
    case 'ref-open':referralOpen=true;referralError='';render();$('#ref-input')?.focus();break;
    case 'ref-close':referralOpen=false;referralError='';render();break;
    case 'promo-open':promoOpen[v]=true;promoError[v]='';render();$(`[data-promo-input="${v}"]`)?.focus();break;
    case 'promo-close':promoOpen[v]=false;promoError[v]='';render();break;
    case 'promo-remove':delete promos[v];promoError[v]='';render();toast('Coupon removed.');break;
    case 'color':build.color=+v;stage();refocus(key);break;
    case 'view':view=v;highlight=null;stage();break;
    case 'photo-step':showSightPhoto(+v);break;
    case 'focus':view='part';part=v;highlight=null;stage();break;
    case 'hot':highlight=highlight===+v?null:+v;stage();refocus(key);break;
    case 'expand':setExpanded(!expanded);break;
    case 'specs':specs(v);break;
    case 'lens-open':lensWizard.open(v==='0'?0:null);break;
    case 'lens-reset':
      if(build.sightLens){
        updateBuild(restore({...build,sightLens:null}),part,view);
        toast('Steadwell Sight set back to standard clear lenses (Included).');
      }
      break;
    case 'about':about();break;
    case 'sitetree':sitetree();break;
    case 'go-steadwellian':close();if(location.hash)history.pushState(null,'',location.pathname+location.search);window.dispatchEvent(new HashChangeEvent('hashchange'));break;
    case 'go-robots':close();if(location.hash!=='#robotics')history.pushState(null,'',location.pathname+location.search+'#robotics');window.dispatchEvent(new HashChangeEvent('hashchange'));break;
    case 'go-private':close();if(location.hash!=='#private')history.pushState(null,'',location.pathname+location.search+'#private');window.dispatchEvent(new HashChangeEvent('hashchange'));break;
    case 'go-training':close();if(location.hash!=='#training')history.pushState(null,'',location.pathname+location.search+'#training');window.dispatchEvent(new HashChangeEvent('hashchange'));break;
    case 'go-orders':close();openHeartBadgeHub();break;
    case 'close':close();break;
    case 'goal':{
      build.purpose=build.purpose===v?'':v;shareNote=false;render();
      const p=$('.recommend');
      if(p){const sc=$('#scroll');sc.scrollTop+=Math.max(0,p.getBoundingClientRect().bottom-sc.getBoundingClientRect().bottom+8);}
      break;
    }
    case 'preset':applyPreset(v);break;
    case 'confirm-preset':close();updateBuild(preset(build,v),purposes[v].main,'setup');toast('Suggested setup applied.');break;
    case 'edit':openGroup(v===build.main?0:(getBrains(build).includes(v)||v==='access')?1:2);break;
    case 'library':robots.active()?robots.library():library();break;
    case 'save':save();break;
    case 'new':modal('Start fresh?',`<p>Your unsaved choices will be replaced by the starter setup.</p>${btn('reset','','Start fresh','primary wide')}${btn('library','','Cancel','secondary wide')}`);break;
    case 'reset':load(seed());break;
    case 'load':load(builds[+v].build);toast('Saved setup opened.');break;
    case 'delete':modal('Remove saved build?',`<p>Remove “${esc(builds[+v].name)}” from this browser?</p>${btn('remove',v,'Remove build','primary wide')}${btn('library','','Cancel','secondary wide')}`);break;
    case 'remove':if(storeBuilds(builds.filter((_,i)=>i!==+v)))library();break;
    case 'heart':openHeartBadgeHub();break;
    case 'sponsor-preview':heart();break;
    case 'sponsor':showFunding();break;
    case 'method':method=v;render();$('#scroll').scrollTop=$('#scroll').scrollHeight;break;
    case 'share':shareNote=!shareNote;render();break;
    case 'gift':covered=target;close();render();toast('Gift simulated. No money moved.');break;
    case 'reset-gift':covered='';method='self';render();break;
    case 'copy':{
      const fallback=()=>{const d=$('#draft');if(d){d.hidden=false;d.select();toast('Select and copy the draft below.');}};
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(requestText()).then(()=>{b.textContent='Draft copied';},fallback);else fallback();
      break;
    }
  }
}
document.addEventListener('click',e=>{
  const sugBtn=e.target.closest('[data-hb-suggest-city]');
  if(sugBtn){const f=sugBtn.closest('form');if(f){f.city.value=sugBtn.dataset.hbSuggestCity;f.state.value=sugBtn.dataset.hbSuggestState;sugBtn.closest('.hb-verify-out').hidden=true;}return;}
  const copyBtn=e.target.closest('[data-hb-copy]');
  if(copyBtn){navigator.clipboard?.writeText(copyBtn.dataset.hbCopy).then(()=>toast('Tracking number copied.'));return;}
  const hb=e.target.closest('button[data-hb]');
  if(hb){
    const act=hb.dataset.hb;
    if(act==='start-pair')hbClient.startPair();
    else if(act==='oidc')hbClient.startOidc(hb.dataset.next||'/');
    else if(act==='passkey-login')hbClient.loginWithPasskey();
    else if(act==='enroll-passkey')hbClient.enrollPasskey();
    else if(act==='logout')hbClient.logout().then(()=>{memberOrders=[];memberEditOrderId='';if(hbHubOpen)paintHeartBadgeHub();});
    else if(act==='refresh-orders')refreshMemberOrders();
    else if(act==='refresh-ambassador')refreshAmbassador();
    else if(act==='join-ambassador'){
      refreshAmbassador(true);
    }
    else if(act==='copy-referral'){
      const input=$('#ambassador-link');if(!input)return;
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(input.value).then(()=>toast('Referral link copied.'),()=>{input.select();toast('Select and copy your referral link.');});
      else{input.select();toast('Select and copy your referral link.');}
    }
    else if(act==='toggle-claim'){memberClaimOpen=!memberClaimOpen;memberClaimErr='';paintHeartBadgeHub();}
    else if(act==='toggle-edit-order'){memberEditOrderId=memberEditOrderId===hb.dataset.id?'':hb.dataset.id;memberOrderTab='overview';memberOrderMsg='';paintHeartBadgeHub();}
    else if(act==='order-tab'){memberEditOrderId=hb.dataset.id;memberOrderTab=hb.dataset.otab||'overview';paintHeartBadgeHub();}
    else if(act==='open-order-tab'){
      const id=hb.dataset.id,ot=hb.dataset.otab||'overview';
      if(memberEditOrderId===id&&memberOrderTab===ot){memberEditOrderId='';}else{memberEditOrderId=id;memberOrderTab=ot;}
      memberOrderMsg='';paintHeartBadgeHub();
    }
    else if(act==='verify-shipping'){
      const form=hb.closest('form');
      const out=$(`#hb-verify-${hb.dataset.id}`);
      if(!form||!out)return;
      const fd=new FormData(form);
      hb.disabled=true;hb.textContent='Checking…';
      fetch('/api/shipping/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        shippingName:String(fd.get('shippingName')||'').trim(),
        shippingAddress:{line1:String(fd.get('line1')||'').trim(),line2:String(fd.get('line2')||'').trim(),city:String(fd.get('city')||'').trim(),state:String(fd.get('state')||'').trim(),postal_code:String(fd.get('postal_code')||'').trim(),country:String(fd.get('country')||'US').trim().toUpperCase()},
      })}).then(r=>r.json()).then(v=>{
        if(v.normalized){form.line1.value=v.normalized.line1;form.line2.value=v.normalized.line2||'';form.city.value=v.normalized.city;form.state.value=v.normalized.state;form.postal_code.value=v.normalized.postal_code;form.country.value=v.normalized.country;}
        const notes=[...(v.errors||[]),...(v.warnings||[])];
        out.className=`hb-verify-out ${!v.ok?'hb-alert is-err':v.verified&&!notes.length?'hb-alert is-ok':'hb-notice'}`;
        out.innerHTML=(!v.ok||notes.length?notes.map(n=>`<div>• ${esc(n)}</div>`).join(''):`Verified: ${esc(v.normalized?.city||'')}, ${esc(v.normalized?.state||'')} ${esc(v.normalized?.postal_code||'')}`)
          +(v.suggested?`<button type="button" class="hb-link-btn" style="margin-top:4px" data-hb-suggest-city="${esc(v.suggested.city)}" data-hb-suggest-state="${esc(v.suggested.state)}">Use ${esc(v.suggested.city)}, ${esc(v.suggested.state)}</button>`:'');
        out.hidden=false;
      }).catch(()=>{out.className='hb-verify-out hb-notice';out.textContent='Could not verify right now — you can still save.';out.hidden=false;}).finally(()=>{hb.disabled=false;hb.textContent='Verify address';});
    }
    else if(act==='open-prompt-studio'){close();robots.openCustom();}
    else if(act==='request-cancel'){
      const id=hb.dataset.id;
      hbClient.updateOrder(id,{action:'request_cancel'}).then(res=>{
        memberOrderMsg=res.message||'Cancellation request submitted.';
        refreshMemberOrders();
      }).catch(err=>{memberOrderMsg='';toast(err.message);});
    }
    return;
  }
  const lw=e.target.closest('button[data-lw]');
  if(lw){lensWizard.handleAction(lw.dataset.lw,lw.dataset.val);return;}
  const b=e.target.closest('button[data-act]');
  if(b){handle(b.dataset.act,b.dataset.value,b);return;}
  if(e.target===$('#dialog')){close();return;}
  if(!robots?.active()&&highlight!==null&&!e.target.closest('.bubble')){highlight=null;stage();}
});
$('#dialog').addEventListener('close',()=>{$('#dialog').classList.remove('spec-dialog','lens-dialog','hb-dialog');hbHubOpen=false;hbClient.stopPolling();lensWizard?.markClosed();});
document.addEventListener('keydown',e=>{
  if(view==='photo'&&e.target.closest('#stage')&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();showSightPhoto(e.key==='ArrowLeft'?-1:1);return;
  }
  if(e.key!=='Escape')return;
  if($('#dialog').open){e.preventDefault();close();}
  else if(robots?.active())robots.escape();
  else if(highlight!==null){highlight=null;stage();}
  else if(expanded)setExpanded(false);
});
document.addEventListener('input',e=>{
  if(e.target.id==='hb-code-input'){e.target.value=formatHeartCode(e.target.value);return;}
  if(lensWizard?.handleInput(e.target))return;
  if(e.target.id==='note'){build.note=e.target.value.slice(0,180);shareNote=false;}
  else if(e.target.dataset?.promoInput){const k=e.target.dataset.promoInput;promoDraft[k]=e.target.value;if(promoError[k])promoError[k]='';}
});
document.addEventListener('change',e=>{
  if(e.target.id==='access-rosca-consent'){accessConsentChecked=Boolean(e.target.checked);return;}
  if(e.target.dataset?.hbRxOrder){
    const orderId=e.target.dataset.hbRxOrder,file=e.target.files?.[0];
    if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{
      const dataUrl=typeof reader.result==='string'&&reader.result.length<=355_000?reader.result:null;
      hbClient.updateOrder(orderId,{rxFile:{name:file.name,type:file.type||'application/octet-stream',size:file.size,dataUrl}})
        .then(res=>{memberOrderMsg=res.message||'Prescription attached.';refreshMemberOrders();})
        .catch(err=>toast(err.message));
    };
    reader.readAsDataURL(file);
    return;
  }
  if(lensWizard?.handleChange(e.target))return;
  if(e.target.id==='sponsor-target'){target=e.target.value;totals();}
});
document.addEventListener('submit',e=>{
  if(e.target.dataset?.hbForm==='redeem'){
    e.preventDefault();
    const code=new FormData(e.target).get('code')||'';
    hbClient.redeemCode(String(code));
    return;
  }
  if(e.target.dataset?.hbForm==='claim-order'){
    e.preventDefault();
    const fd=new FormData(e.target);
    memberClaimErr='';
    hbClient.claimOrder(String(fd.get('orderNumber')||''),String(fd.get('email')||''))
      .then(()=>{memberClaimOpen=false;memberOrderMsg='Order linked to your HeartBadge account.';refreshMemberOrders();})
      .catch(err=>{memberClaimErr=err.message||'Could not link order.';paintHeartBadgeHub();});
    return;
  }
  if(e.target.dataset?.hbForm==='order-note'){
    e.preventDefault();
    const id=e.target.dataset.id;
    const note=String(new FormData(e.target).get('note')||'').trim();
    if(!note)return;
    hbClient.updateOrder(id,{note})
      .then(res=>{memberOrderMsg=res.message||'Order note saved.';refreshMemberOrders();})
      .catch(err=>toast(err.message));
    return;
  }
  if(e.target.dataset?.hbForm==='order-shipping'){
    e.preventDefault();
    const id=e.target.dataset.id,fd=new FormData(e.target);
    const payload={
      shippingName:String(fd.get('shippingName')||'').trim(),
      customerPhone:String(fd.get('customerPhone')||'').trim(),
      shippingAddress:{
        line1:String(fd.get('line1')||'').trim(),
        line2:String(fd.get('line2')||'').trim(),
        city:String(fd.get('city')||'').trim(),
        state:String(fd.get('state')||'').trim(),
        postal_code:String(fd.get('postal_code')||'').trim(),
        country:String(fd.get('country')||'US').trim().toUpperCase(),
      },
    };
    hbClient.updateOrder(id,payload)
      .then(res=>{memberOrderMsg=res.message||'Shipping details updated.';refreshMemberOrders();})
      .catch(err=>toast(err.message));
    return;
  }
  if(e.target.dataset?.hbForm==='order-message'){
    e.preventDefault();
    const id=e.target.dataset.id,fd=new FormData(e.target);
    const bodyText=String(fd.get('body')||'').trim();
    if(!bodyText)return;
    hbClient.sendOrderMessage(id,{
      topic:String(fd.get('topic')||'general'),
      subject:String(fd.get('subject')||'').trim(),
      body:bodyText,
    })
      .then(()=>{memberOrderMsg='Message sent to Steadwell and saved to your HeartBadge thread.';memberEditOrderId=id;memberOrderTab='messages';refreshMemberOrders();})
      .catch(err=>toast(err.message));
    return;
  }
  if(e.target.dataset?.refForm){
    e.preventDefault();
    applyReferral();
    return;
  }
  if(e.target.dataset?.promoForm){
    e.preventDefault();
    applyPromo(e.target.dataset.promoForm);
    return;
  }
  if(e.target.id!=='save-form')return;
  e.preventDefault();
  const name=$('#build-name').value.trim();
  if(!name){toast('Add a name for this build.');return;}
  if(storeBuilds([{name,build:restore(build)},...builds])){close();toast('Build saved on this browser.');}
});
const lensWizard=createSightLensWizard({
  esc,
  getBuild:()=>build,
  onSave:(lens)=>{updateBuild(restore({...build,sightLens:lens}),part,view);},
  onReset:()=>{updateBuild(restore({...build,sightLens:null}),part,view);},
  onOpenModal:(title,body,cls)=>modal(title,body,cls),
  onCloseModal:()=>close(),
  toast,
});
$$('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
function addTrainingFromTab(id){
  const pkg=TP[id];
  if(!pkg)return;
  if(trainingIsSoldOut(id)){toast(`${pkg.name} seats just sold out. Choose another package or check back soon.`);return;}
  if(!$('#trainingApp').hidden)robots.showSystems();
  updateBuild(restore({...build,training:id}),build.main,'setup');
  go(0);openGroup(2);
  toast(`${pkg.name} training added — ${usd(pkg.price)}. Seats are confirmed first come, first served at checkout.`);
}
function openMachineRigFromTraining(rigId){
  if(rigId==='vla'){
    robots.openTrainingRig('vla');
    toast('Loaded RP1 Pro VLA Teleop Rig — Perception Head + XR Teleop + VITA Studio (128 GB).');
    return;
  }
  if(rigId==='sim2real'){
    robots.openTrainingRig('sim2real');
    toast('Loaded RP1 Sim2Real RL Lab Rig — Party OS + Foundry GX1 + Mobile Safety Gantry.');
    return;
  }
  if(rigId==='lora'){
    robots.showSystems();
    updateBuild(restore({...build,main:'terminal',brain:'foundry',brains:['smol','foundry'],extras:['sight','sound','creator'],purpose:'create'}),'foundry','setup');
    focusBrain='foundry';
    go(0);openGroup(1);
    toast('Loaded Local Model Training Workstation — Foundry GX1 + Sight + Sound Pocket + Creator Pack.');
  }
}
const trainingUI=initTraining(toast,{esc,colors,addTraining:addTrainingFromTab,openMachineRig:openMachineRigFromTraining});
render(true);
function applyProductDeepLink(){
  let url;
  try{url=new URL(location.href);}catch{return;}
  const raw=url.searchParams.get('product');
  if(!raw||url.searchParams.has('checkout'))return;
  const link=resolveProductLink(raw);
  if(!link){toast(`That product link wasn’t recognized. See all products at ${location.origin}/products/.`);return;}
  if(raw.trim().toLowerCase()!==link.slug){
    url.searchParams.set('product',link.slug);
    history.replaceState(null,'',url.pathname+url.search+url.hash);
  }
  if(link.kind==='training'){robots.openTraining(link.key);return;}
  if(link.kind==='robotics'){robots.openProduct(link.key);return;}
  const state=buildDeepLinkState(build,link);
  if(!state)return;
  robots.showSystems();
  build=state.build;focusBrain=state.focusBrain;highlight=null;
  go(0);openGroup(state.group);
}

const referralBridge={
  get:()=>({code:incomingReferral,source:referralSource,resolved:referralResolved}),
  set:(raw,resolved)=>{
    incomingReferral=raw;referralDraft=raw;referralSource='checkout';referralResolved=resolved||null;
    try{sessionStorage.setItem('steadwell.referral',raw);sessionStorage.setItem('steadwell.referralSource','checkout');}catch{}
  },
  clear:()=>{
    incomingReferral=null;referralResolved=null;referralDraft='';referralError='';clearRefCookie();
    try{sessionStorage.removeItem('steadwell.referral');sessionStorage.removeItem('steadwell.referralSource');}catch{}
  }
};
const privateUI=initPrivate({esc,toast,colors,getHeartBadge:()=>hbClient.state});
robots=robotBuilders({modal,close,esc,toast,colors,heart,updateCount,openHeartBadge:openHeartBadgeHub,getCatalogState:()=>catalogState,referral:referralBridge,onPrivateSync:()=>privateUI.sync(),onTrainingSync:(pkgId)=>pkgId?trainingUI.focusPackage(pkgId):trainingUI.sync(),systemOn:()=>{
  if(view==='motion')view='part';
  if(expanded)setExpanded(false);
  highlight=null;stage();
}});
hbClient.onChange=(snap)=>{
  const owner=snap.session?.memberRef||null;
  if(owner!==ambassadorOwner){
    ambassadorGeneration++;ambassadorOwner=owner;ambassadorData=null;ambassadorError='';ambassadorBusy=false;
    if(owner&&hbHubOpen)refreshAmbassador();
  }
  updateHeartBadgeHeader(snap);
  if(hbHubOpen){
    paintHeartBadgeHub();
    if(snap.connected&&!memberOrders.length&&!memberOrdersLoading)refreshMemberOrders();
  }
};
hbClient.init().then((snap)=>{
  updateHeartBadgeHeader(snap);
  if(location.hash==='#orders'){
    history.replaceState(null,'',location.pathname+location.search);
    openHeartBadgeHub();
  }
});
loadCatalogState();
checkCheckoutReturn();
applyProductDeepLink();
