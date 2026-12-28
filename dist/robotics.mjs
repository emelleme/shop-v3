import {formStarters,isStudio,studioRoute,studioStarter} from './form-studio.mjs';
import {icon} from './icons.mjs';
import {
 catalog,lookup,palette,finishes,colorPresets,start,design,clean,option,moduleOptions,
 labels,rp1Labels,isRp1,configuredDof,FLEET_TIERS,DEPOSIT_PER_UNIT_USD,
 poses,quote,money,traits,phrases,tasks
} from './robot-model.mjs';
import {trainingPackages as TP,TRAINING_BADGE_NAME} from './model.mjs';
import {resolveProductLink,productPath} from './product-links.mjs';

const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const rb=(a,k,t,cls='',attrs='')=>`<button type="button" data-robot="${a}" data-key="${k}" class="${cls}" ${attrs}>${t}</button>`;
const pressed=b=>`aria-pressed="${!!b}"`;
const mark=`<span class="checked">${icon('check',14)}</span>`;
const key='steadwell.robots.local.v2',legacyKey='steadwell.robots.local.v1',sessionKey='steadwell.connect.simulation';

const partsIcons={
 model:'bot',finish:'palette',head:'bot',hands:'hand',stack:'layers',
 vision:'eye',brain:'chip',power:'power',tool:'case',fleet:'users',detail:'sparkle'
};

function robotTile(p,active,esc){
 const img=p.file&&!p.thumb?icon('cube',35):`<img alt="" src="${p.thumb||'./models/'+p.id+'.png'}">`;
 const badge=p.forSale?`<span class="sale-pill">${p.shortName||p.name} · ${money(p.base)}</span>`:`<span>${esc(p.type)}</span>`;
 return rb('pick-model',p.id,`<span class="model-img">${img}</span><b>${esc(p.shortName||p.name)}</b>${badge}${active?mark:''}`,'robot-tile'+(p.forSale?' for-sale':''),pressed(active));
}

const thumbQueue=[];
let thumbWorker=null;
function makeThumbnails(models){
 if(!window.Worker||!window.OffscreenCanvas)return;
 thumbQueue.push(...models);
 if(thumbWorker)return;
 try{thumbWorker=new Worker(new URL('./robot-thumbs.mjs',import.meta.url),{type:'module'});}
 catch{thumbQueue.length=0;return;}
 const finish=()=>{thumbWorker.terminate();thumbWorker=null;};
 const next=()=>{
   const m=thumbQueue.shift();
   if(m)thumbWorker.postMessage({id:m.id,file:m.file});
   else finish();
 };
 thumbWorker.onmessage=({data})=>{
   const model=lookup(data.id);
   if(model&&data.image){
     model.thumb=URL.createObjectURL(data.image);
     $$('[data-robot="pick-model"]').filter(b=>b.dataset.key===model.id).forEach(b=>{
       const img=new Image();img.alt='';img.src=model.thumb;
       b.querySelector('.model-img').replaceChildren(img);
     });
   }
   next();
 };
 thumbWorker.onerror=()=>{thumbQueue.length=0;finish();};
 next();
}

function editOption(r,k){
 const available=moduleOptions(r,k);
 if(available.length<2)return '';
 const cur=option(r,k);
 return available.map(([val,name,price,desc])=>rb('spec',k+'__'+val,`<span class="radio">${val===r[k]?icon('check',14):''}</span><span><b>${name}</b><small>${desc}</small></span><b class="cost">${price?'+'+money(price):'Included'}</b>`,'spec-row',pressed(val===cur[0]))).join('');
}

function finishPanel(r,esc){
 const paints=Array.from(new Set([...(lookup(r.id).file?['Original']:[]),...finishes,r.paint]));
 const rp=isRp1(r);
 const presetsMarkup=rp?`<div class="twocol row-head"><b>Curated open-CAD liveries</b><small>Included</small></div>
   <div class="preset-chips">${colorPresets.map(([label,p,t])=>rb('color-preset',`${p}__${t}`,`<span class="dual-dot" style="--c1:${palette[p]};--c2:${palette[t]}"></span>${esc(label)}`,'livery-chip',pressed(r.paint===p&&r.trim===t))).join('')}</div>`:'';
 const shellSwatches=`<div class="twocol row-head"><b>${rp?'Body armor shell':'Body finish'}</b><small>${esc(r.paint)} · Included</small></div>
   <div class="paint-choice">${paints.map(p=>rb('paint',p,'','swatch',`style="--color:${palette[p]||'conic-gradient(#edf2ef,#59cfac,#3388ef,#9370ed,#ed87b3,#ffc52d,#edf2ef)'}" title="${p} shell" aria-label="${p} shell finish" ${pressed(p===r.paint)}`)).join('')}</div>`;
 const trimSwatches=rp?`<div class="twocol row-head"><b>ROMOMO joint flanges &amp; sole accent</b><small>${esc(r.trim)} · Included</small></div>
   <div class="paint-choice">${finishes.map(t=>rb('trim',t,'','swatch',`style="--color:${palette[t]}" title="${t} accent trim" aria-label="${t} accent trim" ${pressed(t===r.trim)}`)).join('')}</div>
   <div class="callsign-row"><label class="twocol row-head" for="r-callsign"><b>Custom 3D-printed chest callsign</b><small>Optional · Free</small></label>
   <input id="r-callsign" maxlength="22" placeholder="e.g. ROBOTO-01, CSAIL-A, STEADWELL" value="${esc(r.callsign||'')}"></div>`:'';
 const poseMarkup=poses(r).length>1?`<div class="twocol row-head"><b>3D studio pose</b><small>Live kinematics</small></div><div class="switch pose">${poses(r).map(v=>rb('pose',v,v,'',pressed(v===r.pose))).join('')}</div>`:'';
 return presetsMarkup+shellSwatches+trimSwatches+poseMarkup;
}

function fleetPanel(r){
 const q=quote(r);
 const unitBtns=[1,2,3,4,5].map(n=>{
  const pct=FLEET_TIERS[n];
  return rb('qty',String(n),`<b>${n}</b><small>${pct?`−${pct}%`:'Single'}</small>`,'qty-btn',pressed(r.qty===n));
 }).join('');
 let mix='';
 if(r.qty>1){
  const steps=[];
  for(let p=0;p<=r.qty;p++){
   const stdCnt=r.qty-p;
   const lbl=p===0?`All ${r.qty}× RP1`:p===r.qty?`All ${r.qty}× RP1 Pro`:`${stdCnt}× RP1 + ${p}× Pro`;
   steps.push(rb('pro-mix',String(p),lbl,'livery-chip',pressed(q.proCount===p)));
  }
  mix=`<div class="twocol row-head"><b>Split RP1 &amp; RP1 Pro mix</b><small>Same −${q.tierPercent}% fleet tier</small></div>
   <div class="preset-chips">${steps.join('')}</div>`;
 }
 return `<p class="smallrow fleet-lede">Multi-unit orders share one consolidated crated US customs &amp; freight booking — and you can freely mix RP1 (locomotion RL) with RP1 Pro (dexterous manipulation) at the same fleet discount tier.</p>
  <div class="qty-grid" role="group" aria-label="Unit count">${unitBtns}</div>
  ${mix}
  ${q.discount>0?`<div class="fleet-saving-banner">${icon('truck',18)}<span><b>Saves ${money(q.discount)} (−${q.tierPercent}% fleet tier)</b> · Consolidated single-shipment US crated freight &amp; customs entry</span></div>`:''}`;
}

function detailsPanel(r){
 const custom=['mini','rover','quad'].includes(r.id);
 const choices=(k,name,list)=>`<div class="twocol row-head"><b>${name}</b></div><div class="switch pose">${list.map(([v,n])=>rb('trait',k+'-'+v,n,'',pressed(r[k]===v))).join('')}</div>`;
 return `${choices('body','Proportions',[['Regular','Regular'],['Round','Round'],['Tall','Tall']])}
   ${custom?choices('ears','Ears',[['none','None'],['pointed','Pointed'],['round','Round'],['long','Long'],['floppy','Floppy']])+choices('base','Movement',[['default','Original'],['wheels','Wheels'],['tracks','Tracks'],['legs','Legs']])+`<div class="example-list">${[['tail','Tail'],['screen','Screen'],['antenna','Antennas']].map(([v,n])=>rb('toggle-detail',v,icon(r[v]?'check':'plus',14)+n,'prompt-pill',pressed(r[v]))).join('')}</div>`:''}`;
}

function row(name,val){return `<div class="info-line"><span>${name}</span><b>${val}</b></div>`;}
function group(k,label,choice,price,body,open){
 return `<section class="group robot-group ${open?'active':''}" id="r-${k}"><h2>
  ${rb('group',k,`${icon(partsIcons[k]||'layers',20)}<strong>${label}</strong><span class="summary">${choice}</span><b class="line-price">${price}</b>${icon('down',17)}`,'group-title',`aria-expanded="${open}"`)}
 </h2>${open?`<div class="r-options">${body}</div>`:''}</section>`;
}

function buildList(search,r,esc){
 const q=search.trim().toLowerCase(),list=catalog.filter(p=>(p.name+' '+p.type).toLowerCase().includes(q));
 return list.length?list.map(p=>robotTile(p,p.id===r.id,esc)).join(''):'<p class="list-empty">No matching models. Try another name or type.</p>';
}

function extrasMarkup(r,groupKey){
 const mapLabels=isRp1(r)?rp1Labels:labels;
 return Object.entries(mapLabels).map(([k,n])=>{
  if(moduleOptions(r,k).length<2)return '';
  const a=option(r,k);
  return group(k,n,a[1],a[2]?'+'+money(a[2]):'Included',editOption(r,k),groupKey===k);
 }).join('');
}

function fileRequest(file){
 return file.slice(0,20).arrayBuffer().then(async buf=>{
  if(buf.byteLength<20)throw new Error('Short file');
  const a=new DataView(buf),len=a.getUint32(12,true);
  if(a.getUint32(0,true)!==0x46546c67||a.getUint32(4,true)!==2||a.getUint32(8,true)!==file.size||a.getUint32(16,true)!==0x4e4f534a||len>file.size-20||len>16*1024*1024)throw new Error('Invalid GLB');
  const j=JSON.parse(await file.slice(20,20+len).text());
  if(!j.meshes?.length||[...(j.images||[]),...(j.buffers||[])].some(o=>o.uri&&!o.uri.startsWith('data:'))||(j.extensionsRequired||[]).some(x=>/draco|basisu|meshopt/i.test(x)))throw new Error('Embedded models only');
  return true;
 });
}

export function robotBuilders({modal,close,esc,toast,colors,heart,updateCount,systemOn,getCatalogState,openHeartBadge,referral}){
 let active=false,custom=false,member=false,full=false,step=0,groupKey='head',cfgTab='style',libraryData=[],std=start('rp1'),concept=null,draft=phrases[0][1],stageApi=null,instance,serial=0,working=false,receipt=null;
 let paymentPlan='deposit',busyCheckout=false;
 let rPromo=null,rPromoOpen=false,rPromoDraft='',rPromoErr='',rPromoBusy=false;
 let rRefOpen=false,rRefDraft='',rRefErr='',rRefBusy=false;
 let poForm={name:'',email:'',organization:'',phone:'',targetDate:'',notes:''},poError='';

 let guest=start('roo');
 const defaultPrompt=()=>studioStarter(location.hash)?.prompt||phrases[0][1];
 const editing=()=>custom&&groupKey==='prompt'&&!!concept;
 if(!openHeartBadge)try{member=sessionStorage.getItem(sessionKey)==='demo';}catch{}
 try{
  const raw=JSON.parse(localStorage.getItem(key)||localStorage.getItem(legacyKey));
  if(Array.isArray(raw))libraryData=raw.filter(i=>i?.data&&typeof i.name==='string'&&typeof i.id==='string'&&i.id.match(/^[a-zA-Z0-9-]+$/)).map(v=>({...v,data:clean(v.data)})).filter(i=>i.data);
 }catch{}
 const selected=()=>custom?member&&concept?concept:guest:std;
 const locked=()=>custom&&!member;
 const saveRecords=next=>{try{localStorage.setItem(key,JSON.stringify(next.filter(i=>!lookup(i.data.id).file)));libraryData=next;counter();return true;}catch{toast('Unable to save this record. Check local browser storage.');return false;}};
 const visibleRecords=()=>libraryData.filter(v=>member||!v.data.custom);
 const counter=()=>{if(!active){updateCount();return;}const n=visibleRecords().length;$('#saved-count').textContent=n?'('+n+')':'';};

 function effectivePromoDiscountDollars(q){
   if(!rPromo||paymentPlan!=='full')return 0;
   const d=Math.round((rPromo.discountCents||0)/100);
   return Math.min(q.total,Math.max(0,d));
 }

 // Steadwell Academy training add-on helpers (limited first-come-first-served seats).
 function trainingAvail(id){
   return getCatalogState?.()?.training?.packages?.find(p=>p.id===id)||null;
 }
 function trainingSoldOut(id){
   const a=trainingAvail(id);
   return Boolean(a&&(a.soldOut||a.seatsRemaining<=0));
 }
 function trainingSeatText(id){
   const a=trainingAvail(id);
   if(!a||typeof a.seatsRemaining!=='number')return 'Limited seats · first come, first served';
   if(a.soldOut||a.seatsRemaining<=0)return 'Sold out · cohort full';
   return `${a.seatsRemaining} of ${a.seatsTotal} seats left · first come, first served`;
 }
 function trainingPanel(r){
   const cards=Object.values(TP).map(p=>{
     const on=r.training===p.id,sold=trainingSoldOut(p.id);
     return rb('r-training',p.id,`<span class="radio">${on?icon('check',14):''}</span><span class="training-card-body"><b>${esc(p.name)} <strong>${money(p.price/100)}</strong></b><small>${esc(p.blurb)}</small><em class="${sold?'is-sold':''}">${esc(trainingSeatText(p.id))}</em></span>`,'training-card',`${pressed(on)} ${sold?'disabled':''}`);
   }).join('');
   return `<p class="smallrow fleet-lede">Optional add-on with any Roboto 01 order — choose one Steadwell Academy package. Complete your training to earn the ${esc(TRAINING_BADGE_NAME)}.</p>
     <div class="training-packages" role="group" aria-label="Steadwell Academy training package">${cards}</div>
     <p class="training-badge-note">${icon('heart',14)}<span>Seats are limited and confirmed first come, first served at checkout. One package per order.</span></p>`;
 }

 function membership(){
  if(openHeartBadge)return;
  $('#connect-label').textContent=member?'Connected':'Connect';
  $('.heartbutton').classList.toggle('connected',member);
  $('.heartbutton').title=member?'HeartBadge member · Manage connection':'HeartBadge Connect';
 }
 function setMember(flag){
   member=Boolean(flag);
   if(!openHeartBadge){
     try{if(member)sessionStorage.setItem(sessionKey,'demo');else sessionStorage.removeItem(sessionKey);}catch{}
   }
   if(!member){concept=null;draft=defaultPrompt();if(custom){groupKey='finish';receipt=null;}}
   membership();counter();
   if(active&&custom)render(true);
 }
 function connect(){
   if(openHeartBadge){openHeartBadge();return;}
   modal(icon('heart',24)+' HeartBadge Connect',`<div class="heart-hero"><span class="tag">${member?'Member':'Member access'}</span>
     <h3>${member?'You’re connected':'Prompt-to-3D concept studio'}</h3>
     <p>${member?'Your session lets you generate and save free-text 3D concept robots on this browser.':'RoboParty RP1 & RP1 Pro are open to configure and order immediately without an account. Connect your HeartBadge to unlock Form Studio.'}</p></div>
     ${member?rb('open-custom','','Open concept generator','primary wide'):rb('login','',icon('heart',18)+'Continue','primary wide')}
     ${!active?rb('sponsor-old','','Preview part sponsorship','secondary wide'):''}
     ${member?rb('logout','','Disconnect','secondary wide'):''}`);
 }
 const sections={systems:'',robotics:'#robotics',custom:studioRoute,training:'#training'};
 let currentSection='systems',beforeTraining='systems';
 function sectionFromHash(){
   if(isStudio(location.hash))return 'custom';
   return Object.keys(sections).find(key=>sections[key]===location.hash)||'systems';
 }
 function route(which,hash=sections[which]){
   if(which==='custom'&&custom&&hash===studioRoute)hash=location.hash;

   const url=new URL(location.href);
   if(which==='custom')url.searchParams.delete('product');
   url.hash=hash;
   if(location.href!==url.href)history.pushState(null,'',url);
   sync();
 }
 function sync(){
   if($('#dialog').open)close();
   if(full)expand(false);
   const next=sectionFromHash();
   const training=next==='training';
   const resume=currentSection==='training'&&next===beforeTraining;
   if(training&&currentSection!=='training')beforeTraining=currentSection;
   if(currentSection==='systems'&&next!=='systems')systemOn();
   // The shop and the concept studio share a viewport, but never an order step.
   if(!training&&!resume&&(next!==currentSection||step===3)){step=0;receipt=null;}
   currentSection=next;
   custom=next==='custom';
   active=next==='robotics'||custom;
   if(custom&&!concept){
     const starter=studioStarter(location.hash);
     if(guest.prompt!==(starter?.prompt||'')){
       guest=starter?design(starter.prompt):start('roo');
       draft=defaultPrompt();
     }
   }
   if(!training&&!resume){
     if(!active)step=0;
     groupKey=custom?'finish':isRp1(std)?'finish':'model';
   }
   $('#systemApp').hidden=next!=='systems';$('#robotApp').hidden=!active;
   $('#trainingApp').hidden=!training;
   document.body.classList.toggle('robot-mode',active);
   $$('.mode-picker button').forEach(button=>button.setAttribute('aria-pressed',button.dataset.robot===next));
   if(training)document.title='Live AI training · Steadwell Academy';
   else if(active)document.title=custom?'Steadwell Form Studio · 3D robot concepts':'Steadwell Robotics · Roboto 01 (RP1 & RP1 Pro)';
   else document.title='Build your Steadwellian · Steadwell Solutions';
   counter();
   if(active)render(true);
   else{stageApi?.pause();++serial;}
 }

 async function draw(){
   const r=selected(),n=++serial,m=lookup(r.id);
   const playgroundRobot={rp1:'rp1','rp1-pro':'rp1-pro',roo:'roo',duck:'quack-v2',quad:'go2'}[r.id];
   $('#r-flow .ar-launch').href='https://steadwell.solutions/playground'+(playgroundRobot?'?robot='+playgroundRobot:'');
   $('#robot-stage').dataset.color=r.scene;
   if(isRp1(r)&&!custom){
     const dof=configuredDof(r);
     const headShort=r.head==='screen'?'2-DoF OLED Head':r.head==='perception'?'2-DoF VLA Head':'0-DoF Simple Head';
     const handShort=r.hands==='rphand'?'5-Finger RP Hands':r.hands==='gripper'?'Force Grippers':'Impact Hands';
     $('#robot-caption').innerHTML=`<span>FOR SALE NOW · OPEN-SOURCE HUMANOID${r.callsign?' · '+esc(r.callsign):''}</span>
       <strong>${esc(m.name)}</strong>
       <div class="stage-telemetry"><em>${dof.bodyDof}${dof.handDof?'+'+dof.handDof:''} DoF</em><em>1.35 m · 160 N·m</em><em>${esc(headShort)}</em><em>${esc(handShort)}</em></div>`;
   }else{
     $('#robot-caption').innerHTML=`<span>${custom&&(!member||!concept)?'Form Studio · Example':esc(m.type)+' · 3D preview'}</span><strong>${esc(r.name)}</strong>`;
   }
   $('#robot-colors').innerHTML=colors.map(([name,c],i)=>rb('room',i,'','swatch',`style="--color:${c}" ${pressed(i===r.scene)} aria-label="${name} studio background" title="${name} background"`)).join('');
   try{
    if(!instance){$('.load-state').textContent='Opening 3D studio…';instance=import('./viewer.mjs').then(mod=>mod.viewer($('#robot-stage')));}
    stageApi=await instance;if(n!==serial||!active)return;await stageApi.show(r);
   }catch(e){$('.load-state').textContent='Unable to load the 3D studio. Reload to try again.';console.warn(e);}
 }

 function expand(on){
  full=on;
  $('#robot-stage').classList.toggle('expanded',on);
  $('.mast').inert=on;$('#robot-panel').inert=on;
  const btn=$('[data-robot="full"]');btn.innerHTML=icon(on?'close':'expand',22);btn.setAttribute('aria-label',on?'Close enlarged preview':'Expand 3D preview');btn.focus({preventScroll:true});
 }

 function rp1HeroPicker(r){
  const rpModels=[lookup('rp1'),lookup('rp1-pro')];
  const cards=rpModels.map(m=>{
   const on=r.id===m.id;
   const isPro=m.id==='rp1-pro';
   const highlights=isPro
    ?['30 DoF · 7-DoF arms + 12-axis hands','2-DoF OLED head · 5-finger RP Hands','RK3588S + Jetson Orin NX 16GB']
    :['24 DoF · 5-DoF arms','0-DoF simple head · Impact hands','RK3588S + 480 MHz RT-MCU'];
   return rb('switch-edition',m.id,`<div class="rp-card-top">
      <span class="rp-thumb"><img alt="" width="64" height="64" loading="eager" src="./models/${m.id}.png"></span>
      <span class="rp-badge">${isPro?'Flagship':'Locomotion Base'}</span>
      ${on?mark:''}
    </div>
    <div class="rp-card-head"><b>${esc(m.shortName)}</b><strong>${money(m.base)}</strong></div>
    <ul class="rp-card-list">${highlights.map(h=>`<li>${esc(h)}</li>`).join('')}</ul>`,'rp-edition-card',pressed(on));
  }).join('');
  const p=lookup(r.id);
  const specItems=p.specs?[
   ['Height',p.specs.height],
   ['Weight',p.specs.mass||(r.id==='rp1-pro'?'41 kg':'39 kg')],
   ['Actuators','160 N·m ROMOMO'],
   ['Max speed',p.specs.speed],
   ['Battery','3 hr · 140W USB-C'],
   ['Onboard',r.id==='rp1-pro'?'Orin NX 16GB':'RK3588S + RT-MCU']
  ]:[];
  const specGrid=specItems.length?`<div class="rp-spec-grid" aria-label="Key specifications">${specItems.map(([k,v])=>`<div class="rp-spec-cell"><span class="rp-spec-k">${esc(k)}</span><b class="rp-spec-v">${esc(v)}</b></div>`).join('')}</div>`:'';
  return `<div class="rp-intro">
    <div class="rp-intro-row">
      <span class="live-dot-badge"><i class="live-dot"></i>For Sale Now · Q1 2027</span>
      <div class="rp-ext-links">
        <a href="https://roboparty.com/products/RP1" target="_blank" rel="noopener">Specs ${icon('ext',12)}</a>
        <a href="https://lab.roboparty.com/" target="_blank" rel="noopener">Lab ${icon('ext',12)}</a>
        <a href="https://github.com/Roboparty/RP1" target="_blank" rel="noopener">Open CAD ${icon('ext',12)}</a>
      </div>
    </div>
    <p class="rp-subcopy">Full-stack open-source humanoid (CAD, 14 PCBs &amp; Party OS) — delivered turnkey in the US with customs clearance, 48-hr Steadwell burn-in &amp; offline CoRA integration.</p>
   </div>
   <div class="rp-edition-grid" role="group" aria-label="Choose Roboto 01 edition">${cards}</div>
   ${specGrid}
   <div class="twocol rp-catalog-bar">${rb('browse','',icon('layout',15)+'Explore all '+catalog.length+' robots','textlink')}${rb('import','','Import .glb','import-link')}</div>`;
 }

 function rp1SectionBlock(r,k,title){
  const cur=option(r,k);
  const badge=cur[2]?'+'+money(cur[2]):'Included';
  const badgeCls=cur[2]?'rp-sec-badge is-paid':'rp-sec-badge';
  return `<section class="rp-sec" id="r-${k}">
    <div class="rp-sec-head">
      <span class="rp-sec-title">${icon(partsIcons[k]||'layers',17)}<b>${esc(title)}</b></span>
      <span class="${badgeCls}">${badge}</span>
    </div>
    <div class="rp-sec-body">${editOption(r,k)}</div>
  </section>`;
 }

 function rp1Configurator(r){
  const q=quote(r);
  const hwKeys=['head','hands','vision','power','tool'];
  const hwUpgrades=hwKeys.filter(k=>option(r,k)[2]>0).length;
  const swUpgrades=['stack','brain'].filter(k=>option(r,k)[2]>0).length;
  const fleetTag=r.qty>1?`×${r.qty} · −${q.tierPercent}%`:swUpgrades?`+${swUpgrades}`:'';
  const trainingTag=r.training?`<span class="rp-tab-pill">${esc(TP[r.training].name)}</span>`:'';
  const tabs=[
   ['style','Style',`<span class="dual-dot sm" style="--c1:${palette[r.paint]};--c2:${palette[r.trim]}"></span>`],
   ['hardware','Hardware',hwUpgrades?`<span class="rp-tab-pill">${hwUpgrades}</span>`:''],
   ['fleet','Compute & Fleet',fleetTag?`<span class="rp-tab-pill">${fleetTag}</span>`:''],
   ['training','Training',trainingTag]
  ];
  const tabBar=`<div class="rp-cfg-tabs" role="tablist" aria-label="Customization categories">${tabs.map(([id,lbl,meta])=>rb('cfg-tab',id,`${esc(lbl)}${meta}`,'rp-cfg-tab',`role="tab" aria-selected="${cfgTab===id}"`)).join('')}</div>`;
  let body='';
  if(cfgTab==='style'){
   body=`<div class="rp-tab-panel" role="tabpanel" aria-label="Style and pose">${finishPanel(r,esc)}</div>`;
  }else if(cfgTab==='hardware'){
   body=`<div class="rp-tab-panel" role="tabpanel" aria-label="Hardware options">${hwKeys.map(k=>rp1SectionBlock(r,k,rp1Labels[k])).join('')}</div>`;
  }else if(cfgTab==='training'){
   body=`<div class="rp-tab-panel" role="tabpanel" aria-label="Steadwell Academy training">
     <section class="rp-sec" id="r-training">
       <div class="rp-sec-head">
         <span class="rp-sec-title">${icon('academy',17)}<b>Steadwell Academy training</b></span>
         <span class="rp-sec-badge${r.training?' is-paid':''}">${r.training?esc(TP[r.training].name):'Optional'}</span>
       </div>
       <div class="rp-sec-body">${trainingPanel(r)}</div>
     </section>
   </div>`;
  }else{
   body=`<div class="rp-tab-panel" role="tabpanel" aria-label="Compute, software and fleet">
     ${rp1SectionBlock(r,'stack',rp1Labels.stack)}
     ${rp1SectionBlock(r,'brain',rp1Labels.brain)}
     <section class="rp-sec" id="r-fleet">
       <div class="rp-sec-head">
         <span class="rp-sec-title">${icon('users',17)}<b>Fleet units &amp; mix</b></span>
         <span class="rp-sec-badge${q.discount>0?' is-paid':''}">${q.discount>0?'−'+money(q.discount):'1–5+ units'}</span>
       </div>
       <div class="rp-sec-body">${fleetPanel(r)}</div>
     </section>
   </div>`;
  }
  const headShort=r.head==='screen'?'OLED Head':r.head==='perception'?'VLA Head':'Simple Head';
  const handShort=r.hands==='rphand'?'RP Hands':r.hands==='gripper'?'Grippers':'Impact Hands';
  const summary=`<div class="rp-build-chipbar" aria-label="Current configuration summary">
    <span>${esc(r.paint)} / ${esc(r.trim)}</span>
    <span>${esc(headShort)}</span>
    <span>${esc(handShort)}</span>
    <span>${r.qty>1?`${r.qty} units (−${q.tierPercent}%)`:'1 unit'}</span>
  </div>`;
  return `<div class="rp-cfg-wrap">${tabBar}${body}${summary}</div>`;
 }

 function initial(r){
  if(isRp1(r))return rp1HeroPicker(r);
  const p=lookup(r.id),list=[lookup('rp1'),lookup('rp1-pro'),p];
  const unique=[...new Map(list.map(x=>[x.id,x])).values()].slice(0,3);
  if(unique.length<3)for(const m of catalog)if(!unique.includes(m)&&unique.length<3)unique.push(m);
  const tiles=`<div class="model-grid">${unique.map(m=>robotTile(m,r.id===m.id,esc)).join('')}</div>
   <div class="twocol catalog-link">${rb('browse','',icon('layout',16)+'Browse all '+catalog.length+' models','textlink')}${rb('import','','Import GLBs','import-link')}</div>
   <p class="model-copy">${esc(p.title)}</p>`;
  return group('model','Body',esc(r.name),money(p.base),tiles,groupKey==='model');
 }

 function prompt(){
  return `<div class="designer">
    <label class="label" for="r-description">Describe your robot</label>
    <textarea id="r-description" rows="4" maxlength="400" placeholder="Describe the body, color, movement and special features you have in mind.">${esc(draft)}</textarea>
    <div class="example-list">${phrases.map(([name,p],i)=>rb('example',i,name,'prompt-pill',pressed(draft===p))).join('')}</div>
    <p class="smallrow">${icon('sparkle',17)}<span>This generator assembles a 3D concept from open shapes, colors and parts — including custom RP1 humanoids.</span></p>
    ${concept?'<p class="smallrow">Generating a new preview replaces your current shape, finish and part choices.</p>':''}
  </div>`;
 }

 function buildScreen(r){
  const rp=isRp1(r)&&!custom;
  const top=custom?`<div class="twocol heading"><h1>Steadwell Form Studio</h1></div>
    <div class="form-intro">
      <b>Characters that build character.</b>
      <p>Sketch a robot in 3D. Explore a desktop companion, a rolling rover or a walking character.</p>
      <a href="https://steadwell.solutions/form" target="_blank" rel="noopener">Explore all four Forms and both pilots ${icon('ext',14)}</a>
    </div>`:`<div class="twocol heading"><h1>${rp?'Roboto 01 Humanoid':'Steadwell Robotics'}</h1>${rp?'<span class="tag sale-tag">From $45,000</span>':''}</div>
    <div class="switch ways">${rb('standard','',icon('bot',18)+'Lineup & RP1','',pressed(!custom))}${rb('custom','',icon('heart',17)+'Form Studio','',pressed(custom))}</div>`;
  if(locked())return top+`<div class="gate form-gate">
    <div class="gate-stamp">${icon('lock',18)} HeartBadge members</div>
    <h2>What would you build?</h2>
    <div class="example-list" role="group" aria-label="Preview a Form">
      ${rb('starter','roo','Roo-Roo','prompt-pill',pressed(!studioStarter(location.hash)))}
      ${formStarters.map(item=>rb('starter',item.id,item.label,'prompt-pill',pressed(studioStarter(location.hash)===item))).join('')}
    </div>
    <blockquote>“${esc(defaultPrompt())}”</blockquote>
    <p>Connect with HeartBadge to write your own prompt, customize a preview and save it in this browser.</p>
    <p class="smallrow">For RoboParty RP1 hardware, ${rb('standard','','open Robots','textlink')} without signing in.</p></div>`;
  if(custom&&!concept)return top+prompt();
  if(editing())return top+`<div class="twocol edit-header"><b>Edit your design</b>${rb('edit-prompt','','Cancel edits','textlink')}</div>`+prompt();

  const model=custom?`<div class="idea-box"><div class="twocol"><b>${icon('sparkle',17)} ${esc(r.name)}</b>${rb('edit-prompt','','Edit description','textlink')}</div>
    <p>${esc(traits(r).join(' · '))}</p></div>`:initial(r);
  if(rp){
   return top+model+rp1Configurator(r)+`<div class="robot-note">
     <div class="twocol">${rb('export','',icon('cube',16)+'Export configured 3D (.glb)','textlink')}
     ${rb('copy-product',r.id,icon('link',15)+'Copy product link','import-link')}
     ${rb('download-brief','','Download spec brief (.txt)','import-link')}</div>
     <p class="smallrow">100% open-source mechanical STEP/CAD, schematics &amp; Party OS included. Custom shell colors &amp; heads are fabricated and bench-calibrated to order.</p>
   </div>`;
  }
  const portion=custom&&['mini','quad','rover','duck','roo'].includes(r.id)?group('detail','Shape',r.body,'',detailsPanel(r),groupKey==='detail'):'';
  const finishSummary=isRp1(r)?`${r.paint} / ${r.trim} · ${r.pose}`:r.paint+(poses(r).length>1?' · '+r.pose:'');
  const looks=group('finish',isRp1(r)?'Colorway & pose':(poses(r).length>1?'Finish & pose':'Finish'),finishSummary,'Included',finishPanel(r,esc),groupKey==='finish');

  return top+`<div class="r-groups">${model}${custom?portion+looks:''}${extrasMarkup(r,groupKey)}${!custom?looks:''}</div>
   <div class="robot-note">
     <div class="twocol">${isRp1(r)||custom?rb('export','',icon('cube',16)+'Export configured 3D (.glb)','textlink'):rb('browse','',icon('layout',16)+'Open model catalog','textlink')}</div>
     <p class="smallrow">Concept configuration for preview and exploration.</p>
   </div>`;
 }

 function taskScreen(r){
  const rp=isRp1(r);
  return `<h1>${rp?'Mission & deployment profile':'What’s your robot’s job?'}</h1>
    <p class="lede">${rp?'Tell our robotics engineers how you plan to deploy Roboto 01 so we pre-flash the right Party OS policies, ROS 2 drivers, and Keystone safety bounds during 48-hour burn-in.':'Choose a purpose to include with the build. You can also describe a specific task below.'}</p>
    <div class="goals">${tasks.map(([id,label,desc],i)=>rb('task',id,icon(['users','chip','hand','eye','wave','layers'][i]||'bot',20)+`<span><b>${label}</b>${r.task===id?`<small>${desc}</small>`:''}</span>${r.task===id?mark:'<span class="radio"></span>'}`,'goal',pressed(r.task===id))).join('')}</div>
    <label for="r-notes" class="label">${rp?'Lab, venue or custom CAD notes':'Task details'} <span>Optional</span></label>
    <textarea rows="3" maxlength="240" id="r-notes" placeholder="${rp?'e.g. University RL & manipulation lab — need Isaac Lab + ROS 2 Jazzy pre-verified and custom lab logo on chest shell.':'Greet visitors at our booth and help them find the right demo.'}">${esc(r.purpose)}</textarea>
    <p class="smallrow">${icon('info',16)}${rp?'Included on your Steadwell build ticket and factory calibration checklist.':'Your purpose is saved as part of your build brief.'}</p>`;
 }

 function rp1PromoMarkup(r){
  if(paymentPlan!=='full')return '';
  const m=lookup(r.id);
  if(rPromo){
   return `<div class="promo-slot"><div class="promo-applied"><span><b>${esc(rPromo.code)}</b> · −${money(Math.round(rPromo.discountCents/100))}</span>${rb('r-promo-remove','','Remove','textlink')}</div></div>`;
  }
  if(!rPromoOpen){
   return `<div class="promo-slot">${rb('r-promo-open','','Have an institutional or founder promo code?','promo-trigger')}</div>`;
  }
  return `<div class="promo-slot"><form class="promo-form" id="r-promo-form">
   <input class="promo-input" id="r-promo-input" value="${esc(rPromoDraft)}" maxlength="40" placeholder="Promo code for ${esc(m.shortName)}" ${rPromoBusy?'disabled':''}>
   <button type="submit" class="promo-apply" ${rPromoBusy?'disabled':''}>${rPromoBusy?'Checking…':'Apply'}</button>
   ${rb('r-promo-close','','Cancel','promo-cancel')}
  </form>${rPromoErr?`<div class="promo-err" role="alert">${esc(rPromoErr)}</div>`:''}</div>`;
 }

 function rp1ReferralMarkup(){
  if(paymentPlan==='po')return '';
  const ref=referral?.get?.()||{};
  if(ref.code){
    const display=ref.resolved?.label||(/^[0-9a-f]{32}$/.test(ref.code)?'Ambassador link applied':ref.code.startsWith('@')?ref.code:`@${ref.code}`);
    return `<div class="twocol purpose-line referral-applied"><span><b>HeartBadge referral · ${esc(display)}</b><small class="ship-note">Verified Steadwell Robotics referral (10% commission on full-price Stripe checkout · no cost to you).</small></span>${rb('r-ref-clear','','Remove','textlink')}</div>`;
  }
  if(!rRefOpen){
    return `<div class="promo-slot referral-slot">${rb('r-ref-open','','+ Referred by a HeartBadge ambassador?','promo-trigger')}</div>`;
  }
  return `<div class="promo-slot referral-slot"><form class="promo-form" id="r-ref-form">
   <input class="promo-input" id="r-ref-input" value="${esc(rRefDraft)}" maxlength="80" placeholder="HeartBadge username or referral code" ${rRefBusy?'disabled':''}>
   <button type="submit" class="promo-apply" ${rRefBusy?'disabled':''}>${rRefBusy?'Checking…':'Apply'}</button>
   ${rb('r-ref-close','','Cancel','promo-cancel')}
  </form>${rRefErr?`<div class="promo-err" role="alert">${esc(rRefErr)}</div>`:''}</div>`;
 }

 function commercialReview(r){
  const q=quote(r),m=lookup(r.id),dof=configuredDof(r);
  const catState=getCatalogState?getCatalogState():{};
  const promoDollars=effectivePromoDiscountDollars(q);
  const tSel=r.training?TP[r.training]:null;
  const trainingCost=tSel?tSel.price/100:0;
  const netTurnkey=Math.max(0,q.total-promoDollars)+trainingCost;
  const todayDeposit=q.depositTotal+trainingCost;
  const tagTxt=catState.stripeMode==='test'?'Stripe Test Mode':'Turnkey US Sale';
  const balanceAfterDeposit=Math.max(0,q.total-q.depositTotal);

  return `<div class="twocol heading"><h1>Order ${esc(m.shortName)}</h1><span class="tag sale-tag">${tagTxt}</span></div>
   <div class="rp-manifest">
     <div class="rp-manifest-head">
       <div class="rp-manifest-title">
         <span class="dual-dot lg" style="--c1:${palette[r.paint]};--c2:${palette[r.trim]}"></span>
         <div>
           <b>${esc(m.name)}${r.callsign?` · “${esc(r.callsign)}”`:''}</b>
           <small>${dof.bodyDof} body DoF${dof.handDof?` + ${dof.handDof}-axis hands`:''} · ${r.qty>1?`${r.qty}-unit fleet (${q.rp1Count?q.rp1Count+'× RP1':''}${q.rp1Count&&q.proCount?' + ':''}${q.proCount?q.proCount+'× RP1 Pro':''})`:'Single turnkey unit'}</small>
         </div>
       </div>
       ${rb('step',0,'Edit build','textlink')}
     </div>
     <div class="rp-manifest-actions">
       ${rb('export','',icon('cube',15)+'Download 3D (.glb)','textlink')}
       ${rb('copy-product',r.id,icon('link',15)+'Copy product link','textlink')}
       ${rb('download-brief','',icon('copy',15)+'Download BOM brief','textlink')}
     </div>
   </div>

   <div class="estimate rp-estimate">
     ${q.lines.map(([label,value,amount])=>`<div class="${amount<0?'discount-line':''}"><span>${label}</span><b>${esc(value)}</b><strong>${amount===0?'Included':money(amount)}</strong></div>`).join('')}
     ${promoDollars>0?`<div class="discount-line"><span>Promo</span><b>${esc(rPromo.code)}</b><strong>−${money(promoDollars)}</strong></div>`:''}
     ${tSel?`<div><span>Steadwell Academy training</span><b>${esc(tSel.name)} · ${esc(trainingSeatText(tSel.id))}</b><strong>${money(trainingCost)}</strong></div>`:''}
     <div class="total-line"><span>${tSel?'Order total':'Turnkey total'}</span><b>${tSel?'Hardware turnkey + Steadwell Academy training':'US customs, crated freight &amp; 48-hr burn-in included'}</b><strong>${money(netTurnkey)}</strong></div>
   </div>
   ${rp1PromoMarkup(r)}
   ${rp1ReferralMarkup()}

   ${r.task||r.purpose?`<div class="twocol purpose-line"><b>${esc(tasks.find(t=>t[0]===r.task)?.[1]||'Deployment brief')}</b>${rb('step',1,'Edit','textlink')}</div>${r.purpose?`<p class="model-copy">${esc(r.purpose)}</p>`:''}`:''}

   <div class="rp-roadmap">
     <b>Turnkey delivery &amp; calibration timeline</b>
     <ol class="rp-steps">
       <li><strong>1. Allocation &amp; Open-CAD Lock</strong><span>Reserves your ${esc(r.paint)}/${esc(r.trim)} shell livery, ${r.head} head &amp; ${r.hands==='rphand'?'5-finger RP Hands':r.hands} BOM.</span></li>
       <li><strong>2. Factory Build Window</strong><span>First single-unit builds ready mid/late Q1 2027; multi-unit fleets follow +4–6 weeks.</span></li>
       <li><strong>3. Steadwell 48-Hr US Burn-In</strong><span>US import duties &amp; battery hazmat cleared, ROMOMO joints calibrated, Party OS + CoRA verified.</span></li>
       <li><strong>4. Consolidated Crated Delivery</strong><span>${r.qty>1?`Single consolidated ${r.qty}-unit crated shipment to your door`:'Crated delivery to your US facility'} + commissioning call.</span></li>
     </ol>
   </div>

   <h3>Choose how to order</h3>
   <div class="pay-cards" role="group" aria-label="Payment plan">
     ${rb('pay-plan','deposit',`<span class="radio">${paymentPlan==='deposit'?icon('check',14):''}</span>
       <div><div class="twocol"><b>Reserve Q1 2027 Build Slot</b><strong class="plan-amt">${money(todayDeposit)} today</strong></div>
       <small>${money(DEPOSIT_PER_UNIT_USD)}/unit refundable deposit${trainingCost?` + ${money(trainingCost)} ${esc(tSel.name)} training charged today`:''} via Stripe Checkout · Credited 100% toward ${money(q.total)} turnkey total (${money(balanceAfterDeposit)} balance due before US dispatch).</small></div>`,'pay-card',pressed(paymentPlan==='deposit'))}
     ${rb('pay-plan','full',`<span class="radio">${paymentPlan==='full'?icon('check',14):''}</span>
       <div><div class="twocol"><b>Pay Full Turnkey Total</b><strong class="plan-amt">${money(netTurnkey)}</strong></div>
       <small>Complete payment now via Stripe Checkout · Priority Q1 2027 build queue &amp; consolidated crated US delivery included.${trainingCost?` Includes ${money(trainingCost)} ${esc(tSel.name)} training.`:''}</small></div>`,'pay-card',pressed(paymentPlan==='full'))}
     ${rb('pay-plan','po',`<span class="radio">${paymentPlan==='po'?icon('check',14):''}</span>
       <div><div class="twocol"><b>University / Enterprise PO &amp; Wire</b><strong class="plan-amt">Formal Quote</strong></div>
       <small>Receive an official Steadwell Robotics quotation for purchase orders, wire/ACH, or custom target delivery dates.</small></div>`,'pay-card',pressed(paymentPlan==='po'))}
   </div>

   ${paymentPlan==='po'?`<div class="po-box">
     <div class="po-grid">
       <div><label class="label" for="po-name">Your name *</label><input id="po-name" maxlength="100" placeholder="Dr. Maya Lin" value="${esc(poForm.name)}"></div>
       <div><label class="label" for="po-email">Work / university email *</label><input id="po-email" type="email" maxlength="140" placeholder="mlin@university.edu" value="${esc(poForm.email)}"></div>
       <div><label class="label" for="po-org">Organization / lab</label><input id="po-org" maxlength="120" placeholder="Embodied AI Lab" value="${esc(poForm.organization)}"></div>
       <div><label class="label" for="po-date">Target delivery date <span>Optional</span></label><input id="po-date" maxlength="70" placeholder="e.g. ICRA May 2027 — build schedule backward" value="${esc(poForm.targetDate)}"></div>
     </div>
     <label class="label" for="po-notes">Procurement or shipping notes <span>Optional</span></label>
     <textarea id="po-notes" rows="2" maxlength="320" placeholder="DAP door freight, tax-exempt certificate, or mixed RP1 / RP1 Pro split adjustments before production lock.">${esc(poForm.notes)}</textarea>
     ${poError?`<div class="promo-err" role="alert">${esc(poError)}</div>`:''}
   </div>`:`<p class="smallrow">${icon('lock',15)}Processed securely by Stripe · US shipping address &amp; automatic tax calculated at checkout. You can adjust RP1 / RP1 Pro fleet split before production lock.</p>`}`;
 }

 function review(r){
   if(lookup(r.id)?.forSale&&!r.custom)return commercialReview(r);
   const q=quote(r);
   return `<div class="twocol heading"><h1>Review your robot</h1><span class="tag">Concept preview</span></div>
    <div class="idea-box"><div class="twocol"><b>${icon('bot',19)} ${esc(r.name)}</b>${rb('step',0,'Edit build','textlink')}</div>
    <p>${r.custom?esc(r.prompt):'Concept model · '+esc(lookup(r.id).type)}</p>
    ${r.custom||isRp1(r)?rb('export','',icon('cube',15)+'Download 3D concept','textlink'):''}</div>
    <div class="estimate">${q.lines.map(([label,value,amount])=>`<div><span>${label}</span><b>${esc(value)}</b><strong>${amount===0?'Included':money(amount)}</strong></div>`).join('')}</div>
    <div class="twocol purpose-line"><b>${esc(tasks.find(t=>t[0]===r.task)?.[1]||'Purpose')}</b>${rb('step',1,'Edit purpose','textlink')}</div>
    ${r.purpose?`<p class="model-copy">${esc(r.purpose)}</p>`:''}
    ${r.custom?`<div class="member-line">${icon('heart',18)}HeartBadge connected</div>`:''}
    <p class="smallrow">${icon('info',16)}This concept model saves a local preview order on this browser. Switch to Roboto 01 (RP1 or RP1 Pro) for live commercial orders.</p>`;
 }

 function doneScreen(r){
   const isPo=receipt?.poQuote;
   const q=quote(r);
   return `<div class="done-screen"><span class="big-check">${icon('check',30)}</span>
    <h1>${isPo?'Formal quotation registered':'Concept order saved'}</h1>
    <p class="lede">${isPo?`Reference <b>${esc(receipt.id)}</b> is logged${receipt.persisted?' with Steadwell Robotics':''}. Download your itemized specification &amp; wire/PO brief below.`:`Your ${esc(r.name)} configuration is saved ${lookup(r.id).file?'until you reload this tab':'on this browser'}.`}</p>
    <div class="estimate">
      ${row(isPo?'Quote reference':'Reference',esc(receipt.id))}
      ${row('Platform',esc(lookup(r.id).name))}
      ${isPo?row('Organization',esc([receipt.po?.name,receipt.po?.organization].filter(Boolean).join(' · '))):row('Type',r.custom?'Custom · HeartBadge':'Concept')}
      ${isPo&&receipt.po?.targetDate?row('Target window',esc(receipt.po.targetDate)):''}
      ${r.training&&TP[r.training]?row('Academy training',esc(`${TP[r.training].name} · ${money(TP[r.training].price/100)}`)):''}
      ${row(isPo?'Turnkey total':'Sample subtotal',money(q.total))}
      ${isPo?row('Slot deposit option',money(q.depositTotal)+' ('+money(DEPOSIT_PER_UNIT_USD)+'/unit)'):''}
    </div>
    ${rb('download-brief','',isPo?'Download formal PO & BOM brief (.txt)':'Download order summary','primary wide')}
    ${isRp1(r)||r.custom?rb('export','',icon('cube',18)+'Download configured 3D (.glb)','secondary wide'):''}
    ${rb('library','','View saved builds','textlink guide')}</div>`;
 }

 function footerTotals(r,q){
   if(locked())return rb('connect','',icon('heart',19)+'Connect with HeartBadge','primary wide');
   if(custom&&(!concept||editing())){
     return rb('generate','',icon('sparkle',20)+(concept?'Generate new preview':'Generate 3D preview'),'primary wide',draft.trim()&&draft.trim()!==concept?.prompt?'':'disabled');
   }
   const commercial=Boolean(lookup(r.id)?.forSale&&!r.custom);
   if(step===3){
     return `<div class="sum" aria-live="polite"><small>Status</small><strong>${receipt?.poQuote?'Quoted':'Saved'}</strong><span>${esc(receipt?.id||'Ready')}</span></div>${rb('next','','Configure another','primary')}`;
   }
   if(commercial&&step===2){
     const promoDollars=effectivePromoDiscountDollars(q);
     const trainingCost=r.training&&TP[r.training]?TP[r.training].price/100:0;
     const trainingLabel=trainingCost?` + ${money(trainingCost)} training`:'';
     const netTurnkey=Math.max(0,q.total-promoDollars)+trainingCost;
     if(paymentPlan==='deposit'){
       return `<div class="sum" aria-live="polite"><small>${trainingCost?'Due today':'Slot deposit due today'}</small><strong>${money(q.depositTotal+trainingCost)}</strong><span>Turnkey total ${money(q.total)}${trainingLabel} · Credited 100%</span></div>${rb('next','',busyCheckout?'Redirecting…':`Reserve slot · ${money(q.depositTotal+trainingCost)}`,'primary',busyCheckout?'disabled':'')}`;
     }
     if(paymentPlan==='full'){
       return `<div class="sum" aria-live="polite"><small>${trainingCost?'Order total':'Turnkey total'}</small><strong>${money(netTurnkey)}</strong><span>${q.discount>0?`Includes −${q.tierPercent}% fleet tier`:'Customs & 48-hr burn-in included'}${trainingCost?' · + training':''}</span></div>${rb('next','',busyCheckout?'Redirecting…':'Proceed to checkout','primary',busyCheckout?'disabled':'')}`;
     }
     return `<div class="sum" aria-live="polite"><small>Quoted turnkey total</small><strong>${money(q.total+trainingCost)}</strong><span>PO / Wire · Consolidated freight${trainingLabel}</span></div>${rb('next','',busyCheckout?'Submitting…':'Request formal PO quote','primary',busyCheckout?'disabled':'')}`;
   }
   const btnText=step===2?'Save concept order':step===1?(commercial?'Proceed to order':'Review robot'):'Choose mission';
   const subLabel=commercial?(r.qty>1?`${r.qty}-unit fleet (−${q.tierPercent}%)`:`Or ${money(DEPOSIT_PER_UNIT_USD)} slot deposit`):'Concept estimate';
   return `<div class="sum" aria-live="polite"><small>${commercial?'Turnkey price':'Concept subtotal'}</small><strong>${money(q.total)}</strong><span>${subLabel}</span></div>${rb('next','',btnText,'primary')}`;
 }

 function render(reset=false){
   if(!active)return;
   if(locked()||custom&&!concept)step=0;
   const r=selected(),q=quote(r),focus=document.activeElement?.dataset?.robot,prev=document.activeElement?.dataset?.key;
   $$('#r-flow [data-robot="step"]').forEach((b,i)=>{
     if(i===Math.min(step,2))b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
     b.disabled=custom&&i>0&&(!concept||editing());
   });
   $('#r-flow [data-key="2"]').textContent=custom?'Review':'Checkout';
   $('#r-flow .save-icon').disabled=custom&&(!concept||editing());
   $('#r-page').innerHTML=[buildScreen,taskScreen,review,doneScreen][step](r);
   if(custom&&r.id==='roo'){
     const credit='<p class="form-credit">Roo-Roo from JET-A-ROO · Created by Jim “Jet” Neilson and Dieter Sturm. This biped study is a digital concept.</p>';
     const intro=$('.form-intro');
     if(intro)intro.insertAdjacentHTML('afterend',credit);
     else $('#r-page').insertAdjacentHTML('beforeend',credit);
   }
   $('#r-total').innerHTML=footerTotals(r,q);
   if(reset)$('#r-scroll').scrollTop=0;
   if(focus)$$('[data-robot]').find(b=>b.dataset.robot===focus&&b.dataset.key===prev&&!b.disabled)?.focus({preventScroll:true});
   draw();
 }

 function showGroup(k){
   groupKey=groupKey===k?'':k;render();
   const a=$('#r-'+k),b=$('#r-scroll');
   if(groupKey&&a){
    const top=a.getBoundingClientRect().top-b.getBoundingClientRect().top;
    b.scrollTop+=Math.min(top,Math.max(0,a.getBoundingClientRect().bottom-b.getBoundingClientRect().bottom+8));
   }
 }
 function browse(){
   modal('Steadwell Robotics Lineup',`<p>Order open-source RoboParty RP1 &amp; RP1 Pro humanoids today, or explore Steadwell’s companion &amp; concept robots.</p>
     <label class="label" for="r-search">Find a model</label><input id="r-search" type="search" placeholder="Search RP1, humanoid, QUACK, rover…">
     <div id="catalog-grid" class="model-grid">${buildList('',std,esc)}</div>
     ${rb('import','',icon('plus',17)+'Import custom GLB files','secondary wide')}
     <p class="smallrow">Local GLB files stay in this browser tab and are never uploaded.</p>`);
   $('#dialog').classList.add('catalog-dialog');
 }
 function importFiles(){
   modal('Import robot models',`<p>Choose one or more self-contained GLB 2.0 files to inspect in the 3D studio.</p>
     <label for="r-files" class="label">GLB models</label><input id="r-files" type="file" accept=".glb,model/gltf-binary" multiple>
     <p class="smallrow">Use uncompressed GLB 2.0 files with embedded geometry. Reloading clears local files.</p>
     <div id="r-import-status" role="status"></div>${rb('browse','','View lineup','secondary wide')}`);
 }
 async function importModels(files){
   const status=$('#r-import-status'),added=[];let count=0,first=null;
   status.textContent='Reading local models…';
   for(const file of files){
    try{
     if(!/\.glb$/i.test(file.name))continue;
     await fileRequest(file);
     const name=file.name.replace(/\.glb$/i,'').slice(0,48);
     const id='file-'+Date.now().toString(36)+'-'+catalog.length;
     catalog.push({id,name,file,type:'Imported',title:'Local model. Select Original under Finish to keep imported materials. Pricing by quote.',form:'import',paint:'Original',base:null});first||=id;count++;added.push(lookup(id));
    }catch{}
   }
   if(!count){status.textContent='No compatible models found. Choose an uncompressed, self-contained GLB.';return;}
   makeThumbnails(added);
   if(!status.isConnected||!$('#dialog').open||!active||custom)return;
   std=start(first);groupKey='model';render(true);browse();
   $('#modal-alert').textContent=`${count} model${count===1?'':'s'} added to this tab.${count<files.length?' Some files were unsupported.':''}`;
   const grid=$('#catalog-grid'),sel=grid.querySelector('[aria-pressed="true"]');
   if(sel)grid.scrollTop=sel.getBoundingClientRect().top-grid.getBoundingClientRect().top-3;
 }
 function fileSave(bytes,name,type){
   const uri=URL.createObjectURL(new Blob([bytes],{type}));
   const link=document.createElement('a');link.href=uri;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),30000);
 }
 function brief(r,id){
   const q=quote(r),m=lookup(r.id),commercial=Boolean(m?.forSale&&!r.custom);
   const lines=[
    commercial?'STEADWELL ROBOTICS × ROBOPARTY OPEN-SOURCE HUMANOID BRIEF':'STEADWELL FORM · 3D CONCEPT',
    ...(r.id==='roo'?['Roo-Roo from JET-A-ROO · Created by Jim “Jet” Neilson and Dieter Sturm.']:[]),
    (commercial?'Reference: ':'Concept ID: ')+id,
    'Generated: '+new Date().toISOString(),
    '',
    'Platform: '+m.name+(r.callsign?` ("${r.callsign}")`:''),
    commercial?'Upstream ecosystem: https://roboparty.com/products/RP1 · https://lab.roboparty.com/':'Mode: Concept preview',
    r.prompt?'Prompt: '+r.prompt:'',
    '',
    'CONFIGURATION & PRICING',
    ...q.lines.map(([k,name,amt])=>`  • ${k}: ${name}  [${amt===0?'Included':money(amt)}]`),
    r.training&&TP[r.training]?`  • Training: Steadwell Academy ${TP[r.training].name}  [${money(TP[r.training].price/100)}]`:undefined,
    '',
    (commercial?'Turnkey Total: ':'Illustrative estimate: ')+money(q.total)+(commercial?` (or ${money(q.depositTotal)} Q1 2027 Build Slot Deposit)`:''),
    '',
    'DEPLOYMENT BRIEF',
    '  Mission: '+(tasks.find(t=>t[0]===r.task)?.[1]||'General robotics R&D'),
    r.purpose?'  Notes: '+r.purpose:'',
   ];
   if(receipt?.po){
     lines.push('','PROCUREMENT CONTACT',`  Contact: ${receipt.po.name} <${receipt.po.email}>`,receipt.po.organization?`  Organization: ${receipt.po.organization}`:'',receipt.po.targetDate?`  Target delivery window: ${receipt.po.targetDate}`:'',receipt.po.notes?`  Notes: ${receipt.po.notes}`:'');
   }
   lines.push('',commercial?'Includes US customs entry, battery hazmat clearance, consolidated crated freight, and 48-hour Steadwell ROMOMO joint & Party OS calibration.':'Concept estimate for local design exploration.');
   return lines.filter(x=>x!==undefined).join('\n');
 }

 async function exportGlb(b){
   const r=clean(selected());
   if(!r||(!isRp1(r)&&(!member||!custom||!concept))||working)return;
   working=true;const text=b.innerHTML;b.disabled=true;b.textContent='Preparing 3D GLB…';
   try{
     const bytes=await (await import('./viewer.mjs')).exportMesh(r);
     const slug=((r.callsign||lookup(r.id).shortName||r.name).replace(/[^a-zA-Z0-9_-]+/g,'-')||'Steadwell-RP1');
     fileSave(bytes,`${slug}-configured.glb`,'model/gltf-binary');
   }catch(e){toast('Could not export this 3D model.');console.warn(e);}
   finally{working=false;b.disabled=false;b.innerHTML=text;}
 }

 function saveRobot(){
   if(locked()||custom&&!concept)return;
   const r=selected();
   if(lookup(r.id).file){
     modal('Local model',`<p>Imported models live in this tab only. Download the BOM brief to save your configuration.</p>${rb('download-brief','','Download BOM brief','primary wide')}`);return;
   }
   const defaultName=isRp1(r)?`${lookup(r.id).shortName} (${r.paint}/${r.trim}${r.qty>1?' ×'+r.qty:''})`:r.name;
   modal('Save robot configuration',`<p>Save your colorway, modular parts and deployment notes on this browser.</p>
   <form id="save-robot"><label class="label" for="robot-name">Configuration name</label><input id="robot-name" required maxlength="55" value="${esc(defaultName)}"><button type="submit" class="primary wide">Save configuration</button></form>`);
   $('#robot-name').select();
 }

 function library(){
   const list=visibleRecords();
   modal('Saved robots & quotes',`<p>Configurations and quotes saved on this browser.</p>
    ${list.length?list.map(v=>`<div class="bookmark-row">
    ${rb('load',v.id,`${icon(v.data.custom?'heart':'bot',21)}<span><b>${esc(v.name)}</b><small>${v.poQuote?'PO Quote '+esc(v.id):v.order?'Concept '+esc(v.id):'Saved build'} · ${money(quote(v.data).total)}</small></span>`,'row-info')}
    ${rb('delete',v.id,icon('trash',17),'circle',`aria-label="Remove ${esc(v.name)}"`)}</div>`).join(''):'<div class="empty">No robots saved yet.</div>'}
    ${!locked()&&!editing()&&(!custom||concept)&&step!==3?rb('save','','Save current configuration','primary wide'):''}`);
 }

 async function applyRobotPromo(){
   const r=selected(),code=rPromoDraft.trim();
   if(!code){rPromoErr='Enter a promo code.';render();return;}
   rPromoBusy=true;rPromoErr='';render();
   try{
     const res=await fetch('/api/promo/validate',{
       method:'POST',
       headers:{'Content-Type':'application/json'},
       body:JSON.stringify({itemKey:r.id,code,unitAmountCents:quote(r).total*100})
     });
     const data=await res.json().catch(()=>({}));
     if(!res.ok||!data.valid||!data.promo)throw new Error(data.error||'Invalid promo code.');
     rPromo=data.promo;rPromoOpen=false;rPromoDraft='';rPromoErr='';rPromoBusy=false;
     render();
     toast(`${data.promo.code} applied to ${lookup(r.id).shortName}.`);
   }catch(err){
     rPromoBusy=false;rPromoErr=err.message||'Could not validate promo code.';render();
   }
 }

 async function applyRobotReferral(){
   const raw=($('#r-ref-input')?.value??rRefDraft).trim().replace(/^@+/,'');
   rRefDraft=raw;
   if(!raw){rRefErr='Enter a HeartBadge username or referral code.';render();return;}
   rRefBusy=true;rRefErr='';render();
   try{
     const res=await fetch('/api/referral/resolve',{
       method:'POST',
       headers:{'Content-Type':'application/json'},
       body:JSON.stringify({input:raw})
     });
     const data=await res.json().catch(()=>({}));
     if(!res.ok)throw new Error(data.error||'Could not verify referrer right now.');
     if(!data.found){
       if(data.reason==='self_referral')throw new Error('You cannot refer your own order.');
       if(data.reason==='program_paused')throw new Error('The ambassador program is currently paused.');
       throw new Error(`No verified HeartBadge member or code found for "${raw}".`);
     }
     referral?.set?.(raw,data);
     rRefOpen=false;rRefErr='';rRefBusy=false;
     render();
     toast(`Referrer set to ${data.label}.`);
   }catch(err){
     rRefBusy=false;rRefErr=err.message||'Could not verify referrer.';render();
   }
 }

 async function startRoboticsStripeCheckout(){
   if(busyCheckout)return;
   const r=clean(selected());
   busyCheckout=true;render();
   try{
     const promosPayload=(paymentPlan==='full'&&rPromo)?{[r.id]:rPromo.code}:{};
     const ref=referral?.get?.()||{};
     const res=await fetch('/api/checkout',{
       method:'POST',
       headers:{'Content-Type':'application/json'},
       body:JSON.stringify({
         robotBuild:r,
         paymentPlan,
         promos:promosPayload,
         referrer:ref.code||null,
         referralCode:ref.code||null,
         referralSource:ref.source||'url',
       })
     });
     const data=await res.json().catch(()=>({}));
     if(!res.ok||!data.url)throw new Error(data.error||'Stripe Checkout is not active on this preview host. Request a Formal PO / Wire Quote below or save your build.');
     window.location.assign(data.url);
   }catch(err){
     busyCheckout=false;render();
     toast(err.message||'Unable to start Stripe Checkout.');
   }
 }

 async function submitPoQuote(){
   if(busyCheckout)return;
   const name=poForm.name.trim(),email=poForm.email.trim();
   if(!name){poError='Enter your name.';render();$('#po-name')?.focus();return;}
   if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){poError='Enter a valid work or university email.';render();$('#po-email')?.focus();return;}
   poError='';busyCheckout=true;render();
   const r=clean(selected());
   let refId='SW-RP-'+Date.now().toString(36).toUpperCase(),persisted=false;
   try{
     const res=await fetch('/api/robotics/inquiry',{
       method:'POST',
       headers:{'Content-Type':'application/json'},
       body:JSON.stringify({...poForm,name,email,robotBuild:r})
     });
     const data=await res.json().catch(()=>({}));
     if(res.ok&&data.orderNumber){refId=data.orderNumber;persisted=Boolean(data.persisted);}
     else if(res.status===400)throw new Error(data.error||'Check your form details.');
   }catch(err){
     if(err.message&&/email|name|Invalid/i.test(err.message)){
       busyCheckout=false;poError=err.message;render();return;
     }
   }
   busyCheckout=false;
   const entry={id:refId,name:`${lookup(r.id).shortName} ×${r.qty}`,data:r,order:true,poQuote:true,persisted,po:{...poForm,name,email}};
   saveRecords([entry,...libraryData]);
   receipt=entry;step=3;counter();render(true);
   toast('Formal quotation logged. Download your PO brief below.');
 }

 function next(){
  if(locked()){connect();return;}
  if(custom&&!concept)return;
  const r=selected(),commercial=Boolean(lookup(r.id)?.forSale&&!r.custom);
  if(step===2){
    if(commercial){
      if(paymentPlan==='po')submitPoQuote();
      else startRoboticsStripeCheckout();
      return;
    }
    const q=quote(r);
    modal('Save concept order',`<p>Save a local preview order for ${esc(r.name)} on this browser?</p>
      <div class="estimate">${row('Model',esc(r.name))}${row('Concept subtotal',money(q.total))}</div>
      <p class="smallrow">Concept models are illustrative. Switch to Roboto 01 (RP1 or RP1 Pro) for live commercial purchase.</p>
      ${rb('order','','Save concept order','primary wide')}${rb('cancel','','Keep reviewing','secondary wide')}`);
    return;
  }
  if(step===3){
    receipt=null;if(custom){concept=null;draft=defaultPrompt();}else std=start('rp1');step=0;groupKey='finish';
  }else step++;
  render(true);
 }

 function place(){
  if(step!==2||locked()||custom&&!concept||receipt)return;
  const r=selected(),id='SW-'+Date.now().toString(36).toUpperCase();
  const entry={id,name:r.name,data:clean(r),order:true};
  if(lookup(r.id).file)libraryData=[entry,...libraryData];
  else if(!saveRecords([entry,...libraryData]))return;
  receipt=entry;close();step=3;counter();render(true);
 }

 function buildCustom(){
   if(!member||!custom||!draft.trim())return;
   const next=design(draft,concept||{scene:guest.scene});
   if(concept){next.purpose=concept.purpose;if(concept.task!==design(concept.prompt).task)next.task=concept.task;}
   concept=next;receipt=null;step=0;draft=next.prompt;groupKey='finish';
   render(true);
 }

 function switchModelPreservingPrefs(targetId){
   if(std.id===targetId)return;
   const prev=std,fresh=start(targetId);
   const wasRp=isRp1(prev),nowRp=isRp1(fresh);
   fresh.scene=prev.scene;
   fresh.task=prev.task;
   fresh.purpose=prev.purpose;
   if(wasRp&&nowRp){
     fresh.paint=prev.paint;
     fresh.trim=prev.trim;
     fresh.callsign=prev.callsign;
     fresh.stack=prev.stack;
     fresh.vision=prev.vision;
     fresh.brain=prev.brain;
     fresh.power=prev.power;
     fresh.tool=prev.tool;
     fresh.pose=prev.pose;
     fresh.qty=prev.qty;
     fresh.proQty=targetId==='rp1-pro'?prev.qty:0;
     fresh.training=prev.training;
     if(prev.head==='perception')fresh.head='perception';
   }else{
     Object.assign(fresh,{brain:prev.brain,vision:prev.vision,tool:prev.tool,power:prev.power});
   }
   if(rPromo&&rPromo.itemKey!==targetId)rPromo=null;
   std=clean(fresh);
 }

 function handle(act,v,b){
   if(act==='systems'||act==='robotics'||act==='training'||act==='custom'){
     route(act);
     if(act==='training'&&!b.closest('.mode-picker'))$('#training-title').focus();
     return;
   }
   if(act==='login'&&!openHeartBadge){
     setMember(true);close();
     if(active&&custom)render(true);
     else if(active)route('custom');
     else toast('Demo member connected. Open Form Studio to generate custom concepts.');
     return;
   }
   if(act==='sponsor-old'){heart();return;}
   if(act==='logout'){setMember(false);close();if(custom&&active){step=0;render(true);}toast('Demo member disconnected.');return;}
   if(act==='open-custom'){close();route('custom');return;}
   if(!active)return;
   if(act==='full'){expand(!full);return;}
   if(['magnify','shrink','spin','reset-view'].includes(act)){stageApi?.action(act);return;}
   if(act==='room'){selected().scene=+v;draw();return;}
   if(act==='starter'&&locked()){
     route('custom',v==='roo'?'#form':studioRoute+'/'+v);
     return;
   }
   if(act==='standard'){route('robotics');return;}
   if(act==='connect'){connect();return;}
   if(act==='library'){library();return;}
   if(act==='cancel'){close();return;}
   if(['load','delete','remove'].includes(act)){
    const entry=libraryData.find(i=>i.id===v);if(!entry)return;
    if(entry.data.custom&&!member){connect();return;}
    if(act==='delete'){modal('Remove saved robot?',`<p>Remove “${esc(entry.name)}” from this browser?</p>${rb('remove',v,'Remove','primary wide')}${rb('library','','Cancel','secondary wide')}`);return;}
    if(act==='remove'){
      const remain=libraryData.filter(i=>i.id!==v);
      if(saveRecords(remain))library();
      return;
    }
    const data=clean(entry.data);if(!data)return;
    close();
    if(data.custom){concept=data;draft=data.prompt;}else std=data;
    step=0;
    route(data.custom?'custom':'robotics');
    if(entry.order){receipt=entry;step=3;render(true);}return;
   }
   if(locked()){if(act!=='step')connect();return;}
   const r=selected();
   if(act==='step'){
     if(custom&&(!concept||editing())&&+v!==0)return;
     receipt=null;step=+v;render(true);return;
   }
   if(act==='save'){saveRobot();return;}
   if(act==='next'){next();return;}
   if(act==='order'){place();return;}
   if(act==='download-brief'){fileSave(brief(r,receipt?.id||'DRAFT'),'Steadwell-'+(receipt?.id||'RP1-brief')+'.txt','text/plain');return;}
   if(act==='copy-product'){
     const link=resolveProductLink(v);
     const url=link?location.origin+productPath(link):location.origin+'/products/';
     const done=()=>toast(`Product link copied — ${url}`);
     if(navigator.clipboard?.writeText)navigator.clipboard.writeText(url).then(done,()=>toast(url));
     else toast(url);
     return;
   }
   if(act==='export'){exportGlb(b);return;}
   if(act==='task'){r.task=r.task===v?'':v;render();return;}
   if(act==='pay-plan'){paymentPlan=v;poError='';render();return;}
   if(act==='r-promo-open'){rPromoOpen=true;rPromoErr='';render();$('#r-promo-input')?.focus();return;}
   if(act==='r-promo-close'){rPromoOpen=false;rPromoErr='';render();return;}
   if(act==='r-promo-remove'){rPromo=null;rPromoErr='';render();toast('Promo code removed.');return;}
   if(act==='r-ref-open'){rRefOpen=true;rRefErr='';render();$('#r-ref-input')?.focus();return;}
   if(act==='r-ref-close'){rRefOpen=false;rRefErr='';render();return;}
   if(act==='r-ref-clear'){referral?.clear?.();rRefDraft='';rRefErr='';render();toast('Referrer removed.');return;}
   if(act==='example'&&custom){draft=phrases[+v][1];render();$('#r-description').focus({preventScroll:true});return;}
   if(act==='generate'){buildCustom();return;}
   if(act==='edit-prompt'){
     groupKey=groupKey==='prompt'?'':'prompt';if(concept)draft=concept.prompt;render(true);
     if(groupKey==='prompt')$('#r-description').focus({preventScroll:true});return;
   }
   if(act==='browse'&&!custom){browse();return;}
   if(act==='import'&&!custom){importFiles();return;}
   if((act==='pick-model'||act==='switch-edition')&&!custom){
     if($('#dialog').open)close();
     switchModelPreservingPrefs(v);
     if(!isRp1(std))groupKey='model';
     render(act==='pick-model');return;
   }
   if(act==='group'){showGroup(v);return;}
   if(act==='cfg-tab'&&['style','hardware','fleet','training'].includes(v)){cfgTab=v;render();return;}
   if(act==='r-training'){
     const pkg=TP[v];
     if(!pkg)return;
     if(trainingSoldOut(v)){toast(`${pkg.name} seats just sold out. Choose another package or check back soon.`);return;}
     const on=r.training===v;
     r.training=on?'':v;
     render();
     toast(on?'Training removed from your order.':`${pkg.name} training added — ${money(pkg.price/100)}. Seats are confirmed first come, first served at checkout.`);
     return;
   }
   if(act==='color-preset'){
     const [p,t]=v.split('__');
     if(palette[p])r.paint=p;
     if(palette[t])r.trim=t;
     render();return;
   }
   if(act==='qty'&&isRp1(r)){
     const nextQ=Math.max(1,Math.min(5,+v||1));
     r.qty=nextQ;
     r.proQty=r.id==='rp1-pro'?nextQ:Math.min(nextQ,r.proQty||0);
     render();return;
   }
   if(act==='pro-mix'&&isRp1(r)){
     r.proQty=Math.max(0,Math.min(r.qty,+v||0));
     render();return;
   }
   if(act==='spec'){
     const idx=v.indexOf('__');
     const k=idx>0?v.slice(0,idx):v.split('-')[0];
     const value=idx>0?v.slice(idx+2):v.split('-').slice(1).join('-');
     const mapL=isRp1(r)?rp1Labels:labels;
     if(Object.hasOwn(mapL,k)&&moduleOptions(r,k).some(x=>x[0]===value)){
       r[k]=value;
       if(k==='head')r.screen=value==='screen';
     }
   }else if(act==='trait'){
     const [k,value]=v.split('-');
     if(custom&&['body','ears','base'].includes(k))r[k]=value;
   }else if(act==='toggle-detail'&&custom&&['tail','screen','antenna'].includes(v))r[v]=!r[v];
   else if(act==='paint')r.paint=v;
   else if(act==='trim'&&palette[v])r.trim=v;
   else if(act==='pose')r.pose=v;
   render();
 }

 document.addEventListener('input',e=>{
   if(e.target.id==='r-search')$('#catalog-grid').innerHTML=buildList(e.target.value,std,esc);
   if(!active||locked())return;
   if(e.target.id==='r-description'&&custom){
     draft=e.target.value;
     $$('.example-list [data-robot="example"]').forEach((el,i)=>el.setAttribute('aria-pressed',draft===phrases[i][1]));
     const a=$('[data-robot="generate"]');
     if(a)a.disabled=!draft.trim()||concept?.prompt===draft.trim();
   }
   if(e.target.id==='r-notes')selected().purpose=e.target.value.slice(0,240);
   if(e.target.id==='r-callsign'&&isRp1(selected())){
     selected().callsign=e.target.value.replace(/[^\w .#-]/g,'').slice(0,22);
     const cap=$('#robot-caption span');
     if(cap)cap.textContent='FOR SALE NOW · OPEN-SOURCE HUMANOID'+(selected().callsign.trim()?' · '+selected().callsign.trim():'');
   }
   if(e.target.id==='r-promo-input'){rPromoDraft=e.target.value;if(rPromoErr)rPromoErr='';}
   if(e.target.id==='r-ref-input'){rRefDraft=e.target.value;if(rRefErr)rRefErr='';}
   if(e.target.id==='po-name')poForm.name=e.target.value;
   if(e.target.id==='po-email')poForm.email=e.target.value;
   if(e.target.id==='po-org')poForm.organization=e.target.value;
   if(e.target.id==='po-date')poForm.targetDate=e.target.value;
   if(e.target.id==='po-notes')poForm.notes=e.target.value;
 });
 document.addEventListener('change',e=>{if(e.target.id==='r-files'&&!custom&&active)importModels(Array.from(e.target.files));});
 document.addEventListener('submit',e=>{
   if(e.target.id==='r-promo-form'){e.preventDefault();applyRobotPromo();return;}
   if(e.target.id==='r-ref-form'){e.preventDefault();applyRobotReferral();return;}
   if(e.target.id!=='save-robot')return;e.preventDefault();
   if(locked()||custom&&!concept)return;
   const value=$('#robot-name').value.trim();if(!value){toast('Enter a configuration name.');return;}
   const entry={id:'b-'+Date.now().toString(36),data:clean(selected()),name:value,order:false};
   if(saveRecords([entry,...libraryData])){close();toast('Configuration saved on this browser.');}
 });
 document.addEventListener('click',e=>{
   const b=e.target.closest('button[data-robot]');
   if(!b||b.disabled)return;
   if(b.dataset.robot!=='browse')$('#dialog').classList.remove('catalog-dialog');
   handle(b.dataset.robot,b.dataset.key,b);
 });
 $('#dialog').addEventListener('close',()=>{if(!$('#dialog').open)$('#dialog').classList.remove('catalog-dialog');});
 window.addEventListener('popstate',sync);
 window.addEventListener('hashchange',()=>{if(currentSection!==sectionFromHash()||custom)sync();});
 membership();sync();
 return {
  active:()=>active,
  showSystems:()=>route('systems'),
  library,
  connect,
  syncMember:(flag)=>setMember(flag),
  openCustom:()=>route('custom'),
  openProduct:(id)=>{
   if(!isRp1(id))return;
   std=start(id);step=0;receipt=null;
   route('robotics');
  },
  openTraining:(pkgId)=>{
   route('training');
   requestAnimationFrame(()=>{
    const add=document.querySelector(`[data-add-training="${pkgId}"]`);
    const card=add?.closest('article');
    if(card){card.classList.add('is-spotlight');card.scrollIntoView({block:'center'});}
    add?.focus?.({preventScroll:true});
   });
  },
  goCheckout:()=>{if(!active)route('robotics');step=2;render(true);},
  refresh:()=>{if(active&&(step===2||(step===0&&cfgTab==='training')))render();},
  escape:()=>{if(full)expand(false);}
 };
}
