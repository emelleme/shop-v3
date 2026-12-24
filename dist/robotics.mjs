import {icon} from './icons.mjs';
import {catalog,lookup,palette,finishes,start,design,clean,option,moduleOptions,labels,poses,quote,money,traits,phrases,tasks} from './robot-model.mjs';

const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const rb=(a,k,t,cls='',attrs='')=>`<button type="button" data-robot="${a}" data-key="${k}" class="${cls}" ${attrs}>${t}</button>`;
const pressed=b=>`aria-pressed="${!!b}"`;
const mark=`<span class="checked">${icon('check',14)}</span>`;
const key='steadwell.robots.local.v1',sessionKey='steadwell.connect.simulation';
const guest=start('roo');
const partsIcons={brain:'chip',vision:'eye',tool:'layers',power:'power',finish:'palette',model:'bot',detail:'sparkle'};
const stages=['Build','Purpose','Checkout'];
function robotTile(p,active,esc){
 const img=p.file&&!p.thumb?icon('cube',35):`<img alt="" src="${p.thumb||'./models/'+p.id+'.png'}">`;
 return rb('pick-model',p.id,`<span class="model-img">${img}</span><b>${esc(p.name)}</b><span>${esc(p.type)}</span>${active?mark:''}`,'robot-tile',pressed(active));
}
// Files and their object URLs only live for the lifetime of this document.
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
 return available.map(([val,name,price,desc])=>rb('spec',k+'-'+val,`<span class="radio">${val===r[k]?icon('check',14):''}</span><span><b>${name}</b><small>${desc}</small></span><b class="cost">${price?'+'+money(price):'Included'}</b>`,'spec-row',pressed(val===cur[0]))).join('');
}
function finishPanel(r){
 const paints=Array.from(new Set([...(lookup(r.id).file?['Original']:[]),...finishes,r.paint]));
 return `<div class="paint-choice">${paints.map(p=>rb('paint',p,'','swatch',`style="--color:${palette[p]||'conic-gradient(#edf2ef,#59cfac,#3388ef,#9370ed,#ed87b3,#ffc52d,#edf2ef)'}" title="${p}" aria-label="${p} finish" ${pressed(p===r.paint)}`)).join('')}</div>
   ${poses(r).length>1?`<div class="twocol row-head"><b>Pose</b><small>Preview only</small></div><div class="switch pose">${poses(r).map(v=>rb('pose',v,v,'',pressed(v===r.pose))).join('')}</div>`:''}`;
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
  ${rb('group',k,`${icon(partsIcons[k],20)}<strong>${label}</strong><span class="summary">${choice}</span><b class="line-price">${price}</b>${icon('down',17)}`,'group-title',`aria-expanded="${open}"`)}
 </h2>${open?`<div class="r-options">${body}</div>`:''}</section>`;
}
function buildList(search,r,esc){
 const q=search.trim().toLowerCase(),list=catalog.filter(p=>(p.name+' '+p.type).toLowerCase().includes(q));
 return list.length?list.map(p=>robotTile(p,p.id===r.id,esc)).join(''):'<p class="list-empty">No matching models. Try another name or type.</p>';
}
function extrasMarkup(r,groupKey){
 return Object.entries(labels).map(([k,n])=>{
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
export function robotBuilders({modal,close,esc,toast,colors,heart,updateCount,systemOn}){
 let active=false,custom=false,member=false,full=false,step=0,groupKey='model',libraryData=[],std=start(),concept=null,draft=phrases[0][1],stageApi=null,instance,serial=0,working=false,receipt=null;
 const editing=()=>custom&&groupKey==='prompt'&&!!concept;
 try{member=sessionStorage.getItem(sessionKey)==='demo';}catch{}
 try{
  const raw=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(raw))libraryData=raw.filter(i=>i?.data&&typeof i.name==='string'&&typeof i.id==='string'&&i.id.match(/^[a-zA-Z0-9-]+$/)).map(v=>({...v,data:clean(v.data)})).filter(i=>i.data);
 }catch{}
 const selected=()=>custom?member&&concept?concept:guest:std;
 const locked=()=>custom&&!member;
 const saveRecords=next=>{try{localStorage.setItem(key,JSON.stringify(next.filter(i=>!lookup(i.data.id).file)));libraryData=next;counter();return true;}catch{toast('Unable to save this record. Check local browser storage.');return false;}};
 const visibleRecords=()=>libraryData.filter(v=>member||!v.data.custom);
 const counter=()=>{if(!active){updateCount();return;}const n=visibleRecords().length;$('#saved-count').textContent=n?'('+n+')':'';};
 function membership(){
  $('#connect-label').textContent=member?'Connected':'Connect';
  $('.heartbutton').classList.toggle('connected',member);
  $('.heartbutton').title=member?'HeartBadge demo member · Manage connection':'HeartBadge Connect';
 }
 function setMember(flag){
   member=flag;try{if(flag)sessionStorage.setItem(sessionKey,'demo');else sessionStorage.removeItem(sessionKey);}catch{}
   if(!flag){concept=null;draft=phrases[0][1];if(custom){groupKey='finish';receipt=null;}}
   membership();counter();
 }
 function connect(){
   modal(icon('heart',24)+' HeartBadge Connect',`<div class="heart-hero"><span class="tag">${member?'Demo member':'Member access'}</span>
     <h3>${member?'You’re connected':'Design a custom robot'}</h3>
     <p>${member?'Your demo session lets you design, save and order custom robots on this browser.':'Describe your robot, explore the 3D concept and place a demo order. Standard models are open to everyone.'}</p></div>
     <p class="smallrow">${icon('lock',16)}Simulated sign-in for this tab. No credentials or payments are needed. No HeartBadge account will be changed.</p>
     ${member?rb('open-custom','','Open custom builder','primary wide'):rb('login','',icon('heart',18)+'Continue as demo member','primary wide')}
     ${!active?rb('sponsor-old','','Preview part sponsorship','secondary wide'):''}
     ${member?rb('logout','','Disconnect','secondary wide'):''}`);
 }
 function route(which){
   const hash=which==='systems'?'':which==='robotics'?'#robotics':'#robotics/custom';
   if(location.hash!==hash)history.pushState(null,'',location.pathname+location.search+hash);
   sync();
 }
 function sync(){
   if($('#dialog').open)close();
   if(full)expand(false);
   const toRobots=location.hash==='#robotics'||location.hash==='#robotics/custom';
   custom=location.hash==='#robotics/custom';
   if(toRobots&&!active)systemOn();
   active=toRobots;step=0;groupKey=custom?'finish':'model';receipt=null;
   $('#systemApp').hidden=active;$('#robotApp').hidden=!active;
   document.body.classList.toggle('robot-mode',active);
   $('[data-robot="systems"]').setAttribute('aria-pressed',!active);
   $('[data-robot="robotics"]').setAttribute('aria-pressed',active);
   document.title=active?'Steadwell Robotics · '+(custom?'Custom robot':'Robot builder'):'Build your Steadwellian · Steadwell Solutions';
   counter();
   if(active)render(true);
   else{stageApi?.pause();++serial;}
 }
 async function draw(){
   const r=selected(),n=++serial;
   $('#robot-stage').dataset.color=r.scene;
   $('#robot-caption').innerHTML=`<span>${custom&&(!member||!concept)?'Custom example':esc(lookup(r.id).type)+' · 3D preview'}</span><strong>${esc(r.name)}</strong>`;
   $('#robot-colors').innerHTML=colors.map(([name,c],i)=>rb('room',i,'','swatch',`style="--color:${c}" ${pressed(i===r.scene)} aria-label="${name} studio background" title="${name} background"`)).join('');
   try{
    if(!instance){$('.load-state').textContent='Opening 3D studio…';instance=import('./viewer.mjs').then(m=>m.viewer($('#robot-stage')));}
    stageApi=await instance;if(n!==serial||!active)return;await stageApi.show(r);
   }catch(e){$('.load-state').textContent='Unable to load the 3D studio. Reload to try again.';console.warn(e);}
 }
 function expand(on){
  full=on;
  $('#robot-stage').classList.toggle('expanded',on);
  $('.mast').inert=on;$('#robot-panel').inert=on;
  const btn=$('[data-robot="full"]');btn.innerHTML=icon(on?'close':'expand',22);btn.setAttribute('aria-label',on?'Close enlarged preview':'Expand 3D preview');btn.focus({preventScroll:true});
 }
 function initial(r){
  const p=lookup(r.id),list=catalog.slice(0,3);
  if(!list.includes(p))list.splice(2,1,p);
  const tiles=`<div class="model-grid">${list.map(m=>robotTile(m,r.id===m.id,esc)).join('')}</div>
   <div class="twocol catalog-link">${rb('browse','',icon('layout',16)+'Browse all '+catalog.length+' models','textlink')}${rb('import','','Import GLBs','import-link')}</div>
   <p class="model-copy">${esc(p.title)}</p>`;
  return group('model','Body',esc(r.name),money(p.base),tiles,groupKey==='model');
 }
 function prompt(){
  return `<div class="designer">
    <label class="label" for="r-description">Describe your robot</label>
    <textarea id="r-description" rows="4" maxlength="400" placeholder="Describe the body, color, movement and special features you have in mind.">${esc(draft)}</textarea>
    <div class="example-list">${phrases.map(([name,p],i)=>rb('example',i,name,'prompt-pill',pressed(draft===p))).join('')}</div>
    <p class="smallrow">${icon('sparkle',17)}<span>This demo assembles a 3D concept from familiar shapes, colors and parts. Your full description stays with the order.</span></p>
    ${concept?'<p class="smallrow">Generating a new preview replaces your current shape, finish and part choices.</p>':''}
  </div>`;
 }
 function buildScreen(r){
  const top=`<h1>Steadwell Robotics</h1>
    <div class="switch ways">${rb('standard','',icon('bot',18)+'Standard','',pressed(!custom))}${rb('custom','',icon('heart',17)+'Custom','',pressed(custom))}</div>`;
  if(locked())return top+`<div class="gate">
    <div class="gate-stamp">${icon('lock',18)} HeartBadge members</div>
    <h2>What would you build?</h2><p>Start with a description and watch a 3D concept take shape. Try Roo Roo’s articulated design or invent your own companion.</p>
    <blockquote>“A bright yellow kangaroo with blue ears, a chest display and a backpack to greet visitors.”</blockquote>
    <p class="smallrow">Test it with a demo membership. No email, wallet or payment required.</p></div>`;
  if(custom&&!concept)return top+prompt();
  if(editing())return top+`<div class="twocol edit-header"><b>Edit your design</b>${rb('edit-prompt','','Cancel edits','textlink')}</div>`+prompt();
  const model=custom?`<div class="idea-box"><div class="twocol"><b>${icon('sparkle',17)} ${esc(r.name)}</b>${rb('edit-prompt','','Edit description','textlink')}</div>
    <p>${esc(traits(r).join(' · '))}</p></div>`:initial(r);
  const portion=custom&&['mini','quad','rover','duck','roo'].includes(r.id)?group('detail','Shape',r.body,'',detailsPanel(r),groupKey==='detail'):'';
  const looks=group('finish',poses(r).length>1?'Finish & pose':'Finish',r.paint+(poses(r).length>1?' · '+r.pose:''),'',finishPanel(r),groupKey==='finish');
  return top+`<div class="r-groups">${model}${custom?portion+looks:''}${extrasMarkup(r,groupKey)}${!custom?looks:''}</div>
   <div class="robot-note">${custom?rb('export','',icon('cube',16)+'Download 3D concept (.glb)','textlink'):rb('browse','',icon('layout',16)+'Open model catalog','textlink')}
   <p class="smallrow">${custom?'Shape and module placement are illustrative. An engineer would confirm the final design and quote.':'Sample configurations and prices for testing. Hardware compatibility and availability require review.'}</p></div>`;
 }
 function taskScreen(r){
  return `<h1>What’s your robot’s job?</h1><p class="lede">Choose a purpose to include with the build. You can also describe a specific task below.</p>
    <div class="goals">${tasks.map(([id,label,desc],i)=>rb('task',id,icon(['users','bot','eye','wave','layers'][i],20)+`<span><b>${label}</b>${r.task===id?`<small>${desc}</small>`:''}</span>${r.task===id?mark:'<span class="radio"></span>'}`,'goal',pressed(r.task===id))).join('')}</div>
    <label for="r-notes" class="label">Task details <span>Optional</span></label>
    <textarea rows="3" maxlength="240" id="r-notes" placeholder="Greet visitors at our booth and help them find the right demo.">${esc(r.purpose)}</textarea>
    <p class="smallrow">${icon('info',16)}Your purpose is part of the design brief. It won’t program or control a real robot.</p>`;
 }
 function review(r){
   const q=quote(r);
   return `<div class="twocol heading"><h1>Review your robot</h1><span class="tag">Demo only</span></div>
    <div class="idea-box"><div class="twocol"><b>${icon('bot',19)} ${esc(r.name)}</b>${rb('step',0,'Edit build','textlink')}</div>
    <p>${r.custom?esc(r.prompt):'Standard model · '+esc(lookup(r.id).type)}</p>
    ${r.custom?rb('export','',icon('cube',15)+'Download 3D concept','textlink'):''}</div>
    <div class="estimate">${q.lines.map(([label,value,amount])=>`<div><span>${label}</span><b>${esc(value)}</b><strong>${amount===0?'Included':money(amount)}</strong></div>`).join('')}</div>
    <div class="twocol purpose-line"><b>${esc(tasks.find(t=>t[0]===r.task)?.[1]||'Purpose')}</b>${rb('step',1,'Edit purpose','textlink')}</div>
    ${r.purpose?`<p class="model-copy">${esc(r.purpose)}</p>`:''}
    ${r.custom?`<div class="member-line">${icon('heart',18)}Connected as a demo HeartBadge member</div>`:''}
    <p class="smallrow">${icon('info',16)}This creates a demo order on this browser. Prices are illustrative, before tax and shipping. No payment, manufacturing request or delivery will be triggered.</p>`;
 }
 function doneScreen(r){
   return `<div class="done-screen"><span class="big-check">${icon('check',30)}</span><h1>Demo order created</h1><p class="lede">Your ${esc(r.name)} configuration is saved ${lookup(r.id).file?'until you reload this tab':'on this browser'}. No payment was taken or order sent.</p>
    <div class="estimate">${row('Demo order',esc(receipt.id))}${row('Robot',esc(r.name))}${row('Type',r.custom?'Custom · HeartBadge':'Standard')}${row('Sample subtotal',money(quote(r).total))}</div>
    ${rb('download-brief','','Download order summary','secondary wide')}${r.custom?rb('export','',icon('cube',18)+'Download 3D concept','secondary wide'):''}
    ${rb('library','','View saved builds','textlink guide')}</div>`;
 }
 function render(reset=false){
   if(!active)return;
   if(locked()||custom&&!concept)step=0;
   const r=selected(),q=quote(r),focus=document.activeElement?.dataset?.robot,prev=document.activeElement?.dataset?.key;
   $$('#r-flow [data-robot="step"]').forEach((b,i)=>{
     if(i===Math.min(step,2))b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
     b.disabled=custom&&i>0&&(!concept||editing());
   });
   $('#r-flow .save-icon').disabled=custom&&(!concept||editing());
   $('#r-page').innerHTML=[buildScreen,taskScreen,review,doneScreen][step](r);
   const buttons=step===3?'Build another robot':step===2?'Place demo order':step===1?'Review robot':'Choose purpose';
   $('#r-total').innerHTML=locked()?rb('connect','',icon('heart',19)+'Connect with HeartBadge','primary wide'):custom&&(!concept||editing())?
    rb('generate','',icon('sparkle',20)+(concept?'Generate new preview':'Generate 3D preview'),'primary wide',draft.trim()&&draft.trim()!==concept?.prompt?'':'disabled'):
     `<div class="sum" aria-live="polite"><small>${step===3?'Status':'Demo subtotal'}</small><strong>${step===3?'Saved':money(q.total)}</strong><span>${step===3?(lookup(r.id).file?'This tab only':'This browser only'):'Sample prices only'}</span></div>${rb('next','',buttons,'primary')}`;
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
   modal('Robot catalog',`<p>Sample bodies for exploring the builder. Import self-contained GLB models to try your own lineup.</p>
     <label class="label" for="r-search">Find a model</label><input id="r-search" type="search" placeholder="Search by name or type">
     <div id="catalog-grid" class="model-grid">${buildList('',std,esc)}</div>
     ${rb('import','',icon('plus',17)+'Import GLB files','secondary wide')}
     <p class="smallrow">Local files stay in this tab and disappear on reload. No files are uploaded.</p>`);
   $('#dialog').classList.add('catalog-dialog');
 }
 function importFiles(){
   modal('Import robot models',`<p>Choose one or more self-contained GLB files. Each model becomes a selectable body in this tab. Imported bodies use quote-based pricing.</p>
     <label for="r-files" class="label">GLB models</label><input id="r-files" type="file" accept=".glb,model/gltf-binary" multiple>
     <p class="smallrow">Use uncompressed GLB 2.0 files with embedded textures and geometry. These files stay on this device. Reloading the tab clears the models.</p>
     <div id="r-import-status" role="status"></div>${rb('browse','','View catalog','secondary wide')}`);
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
     catalog.push({id,name,file,type:'Imported',title:'Local model. Select Original under Finish to keep the imported materials. Pricing by quote.',form:'import',paint:'Original',base:null});first||=id;count++;added.push(lookup(id));
    }catch{}
   }
   if(!count){status.textContent='No compatible models found. Choose an uncompressed, self-contained GLB.';return;}
   makeThumbnails(added);
   if(!status.isConnected||!$('#dialog').open||!active||custom)return;
   std=start(first);groupKey='model';render(true);browse();
   $('#modal-alert').textContent=`${count} model${count===1?'':'s'} added to this tab.${count<files.length?' Some files were unsupported.':''}`;
   const grid=$('#catalog-grid'),selected=grid.querySelector('[aria-pressed="true"]');
   if(selected)grid.scrollTop=selected.getBoundingClientRect().top-grid.getBoundingClientRect().top-3;
 }
 function fileSave(bytes,name,type){
   const uri=URL.createObjectURL(new Blob([bytes],{type}));
   const link=document.createElement('a');link.href=uri;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),30000);
 }
 function brief(r,id){
   const q=quote(r);
   return ['Steadwell Robotics','Demo order '+id,'',r.custom?'Custom · simulated HeartBadge member':'Standard',r.name,r.prompt,'',...q.lines.map(([key,name,amt])=>[key,name,amt===0?'Included':money(amt)].join('  ·  ')),'','Purpose',tasks.find(t=>t[0]===r.task)?.[1]||'Unspecified',r.purpose,'','Demo subtotal  '+money(q.total),'Illustrative prices before tax and shipping. No payment, manufacturing request or shipment.','The preview is a visual concept. The final design, compatibility and price need engineering review.'].join('\n');
 }
 async function exportGlb(b){
   if(!member||!custom||!concept||working)return;
   working=true;const text=b.innerHTML;b.disabled=true;b.textContent='Preparing model…';
   try{
     const r=clean(concept);
     const bytes=await (await import('./viewer.mjs')).exportMesh(r);
     if(member&&custom)fileSave(bytes,(r.name.replace(/[^a-zA-Z0-9_-]+/g,'-')||'Steadwell')+'-concept.glb','model/gltf-binary');
   }catch(e){toast('Could not export this concept. Save the build to keep your design.');console.warn(e);}
   finally{working=false;b.disabled=false;b.innerHTML=text;}
 }
 function saveRobot(){
   if(locked()||custom&&!concept)return;
   const r=selected();
   if(lookup(r.id).file){
      modal('Local model',`<p>Imported models are available for this tab only. Download the parts list to keep your selections.</p>${rb('download-brief','','Download parts list','primary wide')}`);return;
   }
   modal('Save robot build',`<p>Keep your part choices and description on this browser. You’ll need the demo membership to reopen custom builds.</p>
   <form id="save-robot"><label class="label" for="robot-name">Build name</label><input id="robot-name" required maxlength="55" value="${esc(r.name)}"><button type="submit" class="primary wide">Save build</button></form>`);
   $('#robot-name').select();
 }
 function library(){
   const list=visibleRecords();
   modal('Saved robots',`<p>Builds and demo orders on this browser.</p>
    ${list.length?list.map(v=>`<div class="bookmark-row">
    ${rb('load',v.id,`${icon(v.data.custom?'heart':'bot',21)}<span><b>${esc(v.name)}</b><small>${v.order?'Demo order '+esc(v.id):'Saved build'} · ${money(quote(v.data).total)}</small></span>`,'row-info')}
    ${rb('delete',v.id,icon('trash',17),'circle',`aria-label="Remove ${esc(v.name)}"`)}</div>`).join(''):'<div class="empty">No robots saved yet.</div>'}
    ${member?'':rb('connect','','Connect for custom builds','secondary wide')}
    ${!locked()&&!editing()&&(!custom||concept)&&step!==3?rb('save','','Save current robot','primary wide'):''}`);
 }
 function next(){
  if(locked()){connect();return;}
  if(custom&&!concept)return;
  if(step===2){
    const r=selected(),q=quote(r);
    modal('Confirm demo order',`<p>Save a simulated order for ${esc(r.name)} on this browser?</p>
      <div class="estimate">${row('Build',custom?'Custom':'Standard')}${row('Sample subtotal',money(q.total))}</div>
      <p class="smallrow">No payment will be taken and nothing will be sent. ${lookup(r.id).file?'This imported build lasts for this tab only.':''}</p>
      ${rb('order','','Confirm demo order','primary wide')}${rb('cancel','','Keep reviewing','secondary wide')}`);
    return;
  }
  if(step===3){
    receipt=null;if(custom){concept=null;draft=phrases[0][1];}else std=start();step=0;groupKey=custom?'finish':'model';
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
 function handle(act,v,b){
   if(act==='systems'||act==='robotics'){route(act);return;}
   if(act==='login'){
     setMember(true);close();
     if(active&&custom)render(true);
     else if(active)route('custom');
     else toast('Demo member connected. Open Robotics to design a custom robot.');
     return;
   }
   if(act==='sponsor-old'){heart();return;}
   if(act==='logout'){setMember(false);close();if(custom&&active){step=0;render(true);}toast('Demo member disconnected.');return;}
   if(act==='open-custom'){close();route('custom');return;}
   if(!active)return;
   if(act==='full'){expand(!full);return;}
   if(['magnify','shrink','spin','reset-view'].includes(act)){stageApi?.action(act);return;}
   if(act==='room'){selected().scene=+v;draw();return;}
   if(act==='custom'||act==='standard'){route(act==='standard'?'robotics':'custom');return;}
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
    route(data.custom?'custom':'robotics');if(entry.order){receipt=entry;step=3;render(true);}return;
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
   if(act==='download-brief'){fileSave(brief(r,receipt?.id||'draft'),'Steadwell-'+(receipt?.id||'build')+'.txt','text/plain');return;}
   if(act==='export'){exportGlb(b);return;}
   if(act==='task'){r.task=r.task===v?'':v;render();return;}
   if(act==='example'&&custom){draft=phrases[+v][1];render();$('#r-description').focus({preventScroll:true});return;}
   if(act==='generate'){buildCustom();return;}
   if(act==='edit-prompt'){
     groupKey=groupKey==='prompt'?'':'prompt';if(concept)draft=concept.prompt;render(true);
     if(groupKey==='prompt')$('#r-description').focus({preventScroll:true});return;
   }
   if(act==='browse'&&!custom){browse();return;}
   if(act==='import'&&!custom){importFiles();return;}
   if(act==='pick-model'&&!custom){
     if($('#dialog').open)close();
     if(std.id!==v){
       const fresh=start(v);
       Object.assign(fresh,{task:std.task,purpose:std.purpose,scene:std.scene,brain:std.brain,vision:std.vision,tool:std.tool,power:std.power});
       std=clean(fresh);

     }
     groupKey='model';render(true);return;
   }
   if(act==='group'){showGroup(v);return;}
   if(act==='spec'||act==='trait'){
      const [k,value]=v.split('-');
      if(act==='spec'&&Object.hasOwn(labels,k)&&moduleOptions(r,k).some(x=>x[0]===value))r[k]=value;
      if(act==='trait'&&custom&&['body','ears','base'].includes(k))r[k]=value;
   }else if(act==='toggle-detail'&&custom&&['tail','screen','antenna'].includes(v))r[v]=!r[v];
   else if(act==='paint')r.paint=v;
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
 });
 document.addEventListener('change',e=>{if(e.target.id==='r-files'&&!custom&&active)importModels(Array.from(e.target.files));});
 document.addEventListener('submit',e=>{
   if(e.target.id!=='save-robot')return;e.preventDefault();
   if(locked()||custom&&!concept)return;
   const value=$('#robot-name').value.trim();if(!value){toast('Enter a build name.');return;}
   const entry={id:'b-'+Date.now().toString(36),data:clean(selected()),name:value,order:false};
   if(saveRecords([entry,...libraryData])){close();toast('Robot saved on this browser.');}
 });
 document.addEventListener('click',e=>{
   const b=e.target.closest('button[data-robot]');
   if(!b||b.disabled)return;
   if(b.dataset.robot!=='browse')$('#dialog').classList.remove('catalog-dialog');
   handle(b.dataset.robot,b.dataset.key,b);
 });
 $('#dialog').addEventListener('close',()=>{if(!$('#dialog').open)$('#dialog').classList.remove('catalog-dialog');});
 window.addEventListener('popstate',sync);
 window.addEventListener('hashchange',()=>{if(active!==location.hash.startsWith('#robotics')||custom!==(location.hash==='#robotics/custom'))sync();});
 membership();sync();
 return {active:()=>active,library,connect,escape:()=>{if(full)expand(false);}};
}
