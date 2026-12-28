// Integers are USD cents. Null means unavailable for purchase.
// Stripe prices synced with Emelle Me, LLC live catalog (Dec 2026).
import { sanitizeSightLens, sightLensQuote } from './sight-lenses.mjs';
export {
  LENS_USAGES, READY_READER_POWERS, LENS_PACKAGES, LENS_ADDONS, GENDERS,
  SPH_VALUES, CYL_VALUES, AXIS_VALUES, ADD_VALUES, PD_SINGLE_VALUES, PD_DUAL_VALUES,
  PRISM_DIOPTER_VALUES, PRISM_BASE_V, PRISM_BASE_H, BIRTH_YEARS,
  PRISM_PRICE_CENTS, BRONZE_AR_COATING_CENTS,
  createDefaultSightLens, sanitizeSightLens, isSightLensConfigured, validateManualRx,
  sightLensQuote, buildOpticalAgentPayload,
} from './sight-lenses.mjs';
export const products = {
  terminal: {
    sku:'cora-th-01', name:'CoRA TH-01', kind:'Terminal tablet', price:49900,
    gallery:[{src:'./assets/th-01-in-hand.webp',label:'CoRA TH-01 held in landscape mode while playing a racing game'}],
    copy:'A 12.1″ touchscreen, six speakers and a built-in camera let you talk to CoRA, tap the screen or show it what you see.',
    specs:[['Display','12.1″ touchscreen'],['Stand','Rotating ring stand'],['Audio','Six speakers'],['On device','CoRA voice, memory and vision'],['Price','Promotional price of $499, normally $699'],['Status','Ready to ship']],
    points:[[43,44,'Touch and voice','Tap the 12.1″ screen or talk to CoRA hands-free.'],[67,68,'Rotating stand','Set your screen at a comfortable angle on a desk or counter.']]
  },
  sight:{
    sku:'steadwell-sight', name:'Sight', fullName:'Steadwell Sight: Halo Edition', kind:'Smart glasses', price:49900,
    gallery:[
      {src:'./assets/sight-main.webp',label:'Close-up of Steadwell Sight smart glasses with blue accents on a wooden table'},
      {src:'./assets/sight-courtside.webp',label:'Steadwell Sight smart glasses beside a paddle and blue ball on a sunlit court'},
      {src:'./assets/sight-boxing.webp',label:'Steadwell Sight smart glasses beside black boxing gloves on a blue mat'}
    ],
    copy:'Steadwell’s customized edition of the open-source Brilliant Labs Halo smart glasses. Runs Zephyr OS + Lua on an onboard Alif Balletto B1 AI processor with a 640×480 global-shutter camera, and pairs over Bluetooth LE with your CoRA TH-01 tablet, Android phone, VITA Edge/Studio desktop, or Foundry GX1.',
    highlights:[
      ['Camera','640×480 global-shutter'],
      ['Compute','Alif B1 · M55 + U55 NPU'],
      ['Display','0.2″ OLEDoS · 256×256'],
      ['Battery','~40 g · up to 14 hr']
    ],
    specs:[
      ['Base platform','Open-source Brilliant Labs Halo (Steadwell customized)'],
      ['Onboard computer','Alif Balletto B1 MCU · Arm Cortex-M55 + Ethos-U55 NPU'],
      ['Memory & flash','2.0 MB SRAM · 1.8 MB MRAM flash'],
      ['OS & scripting','Zephyr OS with Lua VM · OTA updates over BLE'],
      ['Camera','640 × 480 (VGA) global-shutter color sensor for AI vision'],
      ['Display','0.2″ full-color OLEDoS micro-display (256 × 256 drawable)'],
      ['Optics','Adjustable mount · +2 to −6 diopter rotatable lens'],
      ['Custom lenses','Optional Rx, Ready Readers, Blue Light, Transitions® & Sun cut lenses — ordered, fitted & shipped in 1 box'],
      ['Audio & mics','Dual bone-conduction speakers · stereo mics w/ VAD'],
      ['Sensors & input','3-axis accel (tap) + 3-axis e-compass · temple button'],
      ['Battery & charge','300 mAh dual-cell (2× 150 mAh, up to 14 hr) · magnetic'],
      ['Weight','~40 g lightweight frame'],
      ['Connectivity','Bluetooth LE 5.3 via Sight Bridge'],
      ['Pairs with','CoRA TH-01, Android, VITA Edge/Studio, Foundry GX1 & Sound'],
      ['License','Open-source hardware & BSD-3-Clause SDK'],
      ['Status','Ready to ship · $499']
    ],
    note:'Steadwell Sight keeps sensing, wake detection, and Lua UI lightweight on the glasses while routing private voice (CoRA), vision, and memory (Trellis) to the Steadwell tablet or desktop you control — zero cloud required.',
    points:[
      [25,38,'640×480 AI camera','Global-shutter VGA color sensor built for low-power computer vision and scene context — not continuous recording.'],
      [43,58,'0.2″ OLEDoS display','256×256 full-color heads-up captions and cues in your view, adjustable from +2 to −6 diopters.'],
      [77,36,'Alif B1 + Sight Bridge','Arm Cortex-M55 + Ethos-U55 NPU running Zephyr OS & Lua, paired via BLE 5.3 to TH-01, VITA, or Foundry.']
    ]
  },
  sound:{
    sku:'steadwell-sound', name:'Sound Pocket', fullName:'Steadwell Sound Pocket — Screenless Edition', kind:'Screenless audio wearable', price:24900,
    copy:'An ultra-minimalist screenless wearable audio puck for CoRA and Trellis. Built in-house in the USA on the open-source Seeed XIAO nRF52840 Sense + Zephyr / OpenPendant stack with a radial MEMS mic grille, 95A TPU acoustic isolation, physical privacy mute slider, offline microSD slot, USB-C, and dual magnetic lapel clip + pendant mounting.',
    highlights:[
      ['Form factor','Ø 36 mm · screenless'],
      ['Compute','XIAO nRF52840 · BLE'],
      ['Storage','Offline microSD + USB-C'],
      ['Enclosure','ASA + TPU acoustic seal']
    ],
    specs:[
      ['Edition','Steadwell Sound Pocket — Screenless Edition'],
      ['Onboard compute','Seeed XIAO nRF52840 Sense (Arm Cortex-M4F + 6-axis IMU)'],
      ['Firmware','Zephyr OS / OpenPendant (Apache-2.0 open reference)'],
      ['Microphone','PDM digital MEMS mic · concentric radial grille'],
      ['Acoustic seal','95A TPU internal mic boot (suppresses clothing rustle)'],
      ['Privacy & status','Physical hardware mute slider · clear resin Halo LED ring'],
      ['Offline storage','Onboard microSD slot for local capture & Trellis sync'],
      ['Battery & port','250–300 mAh LiPo · USB-C charging & data'],
      ['Mounting','Dual-mount: N52 magnetic lapel clip + pendant loop'],
      ['Shell & controls','Matte black ASA (bead-blasted micro-texture) · M2 brass inserts · tough resin buttons'],
      ['Production','In-house US run (enclosed dual-extrusion FDM + MSLA resin)'],
      ['Diameter','Ø 36 mm ultra-compact puck · zero display'],
      ['Pairs with','CoRA TH-01, Steadwell Sight (Halo), VITA Edge/Studio & Foundry GX1'],
      ['Price','$249'],
      ['Status','In-house first run · Ready to order']
    ],
    note:'Zero display, zero cloud lock-in. Sound Pocket records privately to local microSD or streams over open Bluetooth LE to CoRA and Trellis on hardware you own — with a physical mute slider and Zephyr / OpenPendant open firmware.',
    gallery:[
      {src:'./assets/sound-pocket-rear.jpg',label:'Dual-mount rear lapel clip, N52 magnetic backing, mute slider, USB-C & microSD slot'},
      {src:'./assets/sound-pocket-companion.jpg',label:'Companion desk kit: Sound Pocket lanyard paired with open-source Halo smart glasses'}
    ],
    points:[
      [50,11,'Dual-mount pendant loop','Low-profile top loop for lanyard or necklace wear — works alongside the rear N52 magnetic lapel clip.'],
      [44,49,'Halo LED & radial mic grille','Clear resin optical ring with a concentric MEMS mic grille and 95A TPU internal gasket that cuts clothing rub.'],
      [79,53,'Mute slider, USB-C & microSD','Hardware privacy mute switch, tactile action button, USB-C port, and onboard offline microSD card slot.']
    ]
  },
  smol:{
    sku:null, name:'Local Trellis', kind:'On-device intelligence', price:0,
    copy:'Run private CoRA conversations and Trellis memory locally on your TH-01 or a compatible host — no separate computer or cloud required.',
    specs:[['Runs on','TH-01 or a compatible local host'],['Best for','Private CoRA voice, Trellis memory & notes'],['Hardware cost','Included · $0'],['Wearables','Needs a local host — or choose Steadwell Access']]
  },
  access:{
    sku:'steadwell-access', name:'Steadwell Access', fullName:'Steadwell Access · Private Cloud', kind:'Private cloud subscription',
    price:699, monthlyPrice:699, yearlyPrice:6999, recurring:true, shippable:false,
    copy:'Steadwell’s encrypted private cloud brain for CoRA voice, Trellis memory, and seamless sync across Sight, Sound Pocket, TH-01, and mobile — no local workstation required.',
    highlights:[
      ['Monthly','$6.99 / month'],
      ['Yearly','$69.99 / year (save 17%)'],
      ['Works with','Sight, Sound, TH-01 & mobile'],
      ['Billing','Private cloud · cancel anytime']
    ],
    specs:[
      ['Service','Steadwell Access — Private Cloud'],
      ['Monthly plan','$6.99 / month (billed monthly)'],
      ['Annual plan','$69.99 / year (save 17% vs monthly)'],
      ['Includes','Private CoRA voice, Trellis memory sync & Sight/Sound cloud relay'],
      ['Local host needed','None — connects directly to Sight, Sound Pocket, TH-01 & Android'],
      ['Billing & control','Cancel or switch plans anytime'],
      ['Delivery','Instant digital activation after checkout']
    ]
  },
  edge:{
    sku:'vita-edge',name:'VITA Edge',kind:'Private workstation',price:249900,
    copy:'Give your team a private computer for shared documents, local search and office automations.',
    specs:[['Processor','Intel Core Ultra 9 386H'],['Memory','128 GB DDR5'],['Network','10 GbE and 2.5 GbE'],['Availability','Configured to order']],
    points:[[29,68,'Local compute','Run document search and business automations on a machine you control.'],[70,27,'Expandable memory','128 GB of replaceable DDR5 memory.']]
  },
  studio:{
    sku:'vita-studio', name:'VITA Studio',kind:'Creative workstation',price:419900,
    copy:'Run image, audio and video workflows on a dedicated workstation with 128 GB of unified memory.',
    specs:[['Processor','AMD Ryzen AI Max+ 395'],['Memory','128 GB LPDDR5X'],['Graphics','Radeon 8060S'],['Availability','Configured to order']]
  },
  foundry:{
    sku:'foundry-gx1',name:'Foundry GX1',kind:'AI compute node',price:429900,
    copy:'Run larger models on a dedicated NVIDIA GB10 node. Connect more nodes as your workloads grow.',
    specs:[['Processor','NVIDIA GB10 Grace Blackwell'],['Memory','128 GB coherent unified memory'],['Platform','DGX OS'],['Availability','Configured to order']],
    points:[[25,61,'Unified memory','128 GB shared across CPU and GPU.'],[67,26,'Expandable compute','Link compatible nodes for larger workloads.']]
  },
  duck:{
    sku:'quack',name:'QUACK',kind:'Biped robot',price:null,
    copy:'A small, customizable two-legged robot. Choose a kit to assemble or plan for a ready-built companion.',
    specs:[['Design','Open hardware biped'],['Runtime','On-device motion and voice'],['Editions','Kit or assembled'],['Status','Coming soon · Price pending']],
    points:[[43,21,'Custom body','Make a new shell or head with a 3D printer.'],[68,70,'Walking skills','Explore balance and motion on a small open robot.']]
  },
  pocket:{
    sku:'steadwell-pocket',name:'Pocket',kind:'Translation handset',price:49900,
    copy:'Pass a handheld translator to a visitor. Requires a VITA system with a translation model installed.',
    specs:[['Control','Push to talk'],['Host','VITA Edge or Studio'],['Required','Installed translation model'],['Availability','Configured to order']]
  },
  mic:{
    sku:'steadwell-mic', name:'Bluetooth Mic', fullName:'Steadwell Bluetooth Mic', kind:'Wireless microphone', price:3500,
    copy:'Clip-on Bluetooth microphone with environmental noise cancellation for clearer voice capture with any Steadwell package.',
    specs:[['Connection','Bluetooth wireless'],['Noise control','Environmental noise cancellation'],['Mount','Clip-on wearable design'],['Compatibility','Works with TH-01, Sight, Sound, VITA and Foundry'],['Price','$35'],['Status','Ready to ship']],
    points:[[50,36,'Noise cancellation','Built-in environmental noise cancellation keeps voice clear on the move.'],[50,72,'Universal pairing','Pairs with every Steadwell interface and compute package.']]
  },
  creator:{
    sku:'model-pack-creator',name:'Creator Pack',kind:'Creative software',price:29900,shippable:false,
    copy:'Add local models for images, video, audio and voice to a VITA or Foundry system.',
    specs:[['Includes','Image, video and audio models'],['Delivery','Software installation'],['Requires','VITA or Foundry']]
  }
};
export const interfaces = ['terminal','sight','sound'];
export const brains = ['smol','access','edge','studio','foundry'];
export const extras = [...interfaces, 'mic','duck','pocket','creator'];
export const ACCESS_PLANS = {
  monthly: { id: 'monthly', interval: 'month', priceCents: 699, shortLabel: '$6.99/mo', label: 'Monthly · $6.99/mo' },
  yearly: { id: 'yearly', interval: 'year', priceCents: 6999, shortLabel: '$69.99/yr', label: 'Yearly · $69.99/yr (Save 17%)' },
};
export const TRAINING_BADGE_NAME='Steadwell Heart Badge';
export const trainingPackages={
  workshop:{
    id:'workshop',sku:'steadwell-training-workshop',name:'Workshop',price:50000,seats:24,
    blurb:'Learn in a small group with Steadwell instructors.',
    includes:['Plan a project using CoRA for voice and Trellis for memory.','Join live AI Tank & Robo sessions and see a robotics demo.']
  },
  studio:{
    id:'studio',sku:'steadwell-training-studio',name:'Studio',price:100000,seats:6,
    blurb:'Get everything in Workshop plus private coaching.',
    includes:['Work on your project in two one-hour private sessions.','Choose a third hour or up to $235 toward your HeartBadge balance if eligible.']
  }
};
export const trainingIds=Object.keys(trainingPackages);
export const purposes = {
  people:{name:'Remember conversations', icon:'users', note:'Keep track of who you met and what you promised to do next.', main:'terminal',brain:'smol',extras:[]},
  work:{name:'Run a front desk', icon:'case', note:'Help a team find answers and work with private documents.',main:'terminal',brain:'edge',extras:[]},
  create:{name:'Make music and video',icon:'wave',note:'Bring local audio, image and video tools into your studio.',main:'terminal',brain:'studio',extras:['creator']},
  robot:{name:'Build a robot',icon:'bot',note:'Learn to assemble QUACK and experiment with movement.',main:'terminal',brain:'smol',extras:['duck']},
  wear:{name:'Work hands-free',icon:'glasses',note:'Pair live heads-free captions (Sight) with screenless all-day audio capture (Sound Pocket).',main:'sight',brain:'smol',extras:['sound']}
};
export const usd = n => (n/100).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:n%100?2:0});
export const seed = () => ({main:'terminal',brain:'smol',brains:['smol'],extras:[],owned:false,edition:'Kit',purpose:'',note:'',color:0,sightLens:null,accessPlan:'monthly',accessAddOn:false,training:null});
export const getBrains = (source) => {
  if(Array.isArray(source)) return brains.filter(k=>source.includes(k));
  if(source&&typeof source==='object'){
    if(Array.isArray(source.brains)){
      const list=brains.filter(k=>source.brains.includes(k));
      // Honor `{...seed(), brain:'edge'}` spread overrides when `brains` still holds single stale entry.
      if(list.length===1 && brains.includes(source.brain) && source.brain!==list[0]){
        return [source.brain];
      }
      if(list.length) return list;
    }
    if(brains.includes(source.brain)) return [source.brain];
  }
  return ['smol'];
};
export const required = (key,brainOrList) => {
  const list=Array.isArray(brainOrList)
    ? brainOrList
    : (brainOrList&&typeof brainOrList==='object')
      ? getBrains(brainOrList)
      : [brainOrList];
  if(key==='pocket' && !list.some(b=>b==='edge'||b==='studio')) return 'Requires VITA Edge or Studio with a translation model.';
  if(key==='creator' && !list.some(b=>b==='edge'||b==='studio'||b==='foundry')) return 'Requires VITA or Foundry.';
  return '';
};
export function restore(v){
  const data=seed();
  if(!v || typeof v!=='object')return data;
  if(interfaces.includes(v.main))data.main=v.main;
  data.brains=getBrains(v);
  data.brain=data.brains[0];
  if(Array.isArray(v.extras)) data.extras=extras.filter(k=>k!==data.main&&v.extras.includes(k)&&!required(k,data.brains));
  data.owned=Boolean(v.owned&&(data.main==='terminal'||data.extras.includes('terminal')));
  data.edition=v.edition==='Assembled'?'Assembled':'Kit';
  if(typeof v.purpose==='string'&&Object.hasOwn(purposes,v.purpose))data.purpose=v.purpose;
  if(typeof v.note==='string')data.note=v.note.slice(0,180);
  if(Number.isInteger(v.color)&&v.color>=0&&v.color<5)data.color=v.color;
  data.accessPlan=v.accessPlan==='yearly'?'yearly':'monthly';
  data.accessAddOn=Boolean(v.accessAddOn)&&!data.brains.includes('access');
  data.training=Object.hasOwn(trainingPackages,v.training)?v.training:null;
  const hasSight=data.main==='sight'||data.extras.includes('sight');
  data.sightLens=hasSight?sanitizeSightLens(v.sightLens):null;
  return data;
}
export function changeInterface(build,key){
  if(!interfaces.includes(key))return build;
  const swap=build.extras.map(k=>k===key?build.main:k);
  return restore({...build,main:key,extras:swap});
}
export function preset(build,id){
  const p=purposes[id];
  const nextBrains=Array.isArray(p.brains)?p.brains:[p.brain];
  return restore({...build,main:p.main,brain:nextBrains[0],brains:nextBrains,accessAddOn:false,extras:p.extras,purpose:id,edition:id==='robot'?'Kit':build.edition});
}
export function accessPlanInfo(plan='monthly'){
  return plan==='yearly'?ACCESS_PLANS.yearly:ACCESS_PLANS.monthly;
}
export function estimate(build){
  const selectedBrains=getBrains(build);
  const ids=[build.main,...selectedBrains,...build.extras];
  const visible=ids.filter(k=>k!=='smol'&&k!=='access');
  const plan=accessPlanInfo(build.accessPlan);
  const rows=ids.map(k=>{
    const item=products[k],owned=k==='terminal'&&build.owned;
    if(k==='access'){
      return {
        key:'access',name:`${item.name} (${plan.id==='yearly'?'Annual':'Monthly'})`,
        amount:plan.priceCents,label:plan.shortLabel,category:'Private cloud',
        owned:false,recurring:true,interval:plan.interval,planId:plan.id,shippable:false,
      };
    }
    const amount=owned?0:item.price;
    const label=owned?'Already owned':amount===null?'Coming soon':amount===0?'Included':usd(amount);
    const category=k===build.main?'Interface':selectedBrains.includes(k)?'Brain':k==='duck'?build.edition:'Accessory';
    return {key:k,name:item.name,amount,label,category,owned,shippable:item.shippable!==false};
  });
  const hasAccessAddOn=Boolean(build.accessAddOn)&&!selectedBrains.includes('access');
  if(hasAccessAddOn){
    rows.push({
      key:'access',name:`${products.access.name} (${plan.id==='yearly'?'Annual':'Monthly'})`,
      amount:plan.priceCents,label:plan.shortLabel,category:'Private cloud',
      owned:false,recurring:true,interval:plan.interval,planId:plan.id,shippable:false,isAccessAddOn:true,
    });
  }
  const hasSight=ids.includes('sight');
  const sightLens=sightLensQuote(hasSight?build.sightLens:null);
  const lensRow=sightLens.configured&&sightLens.totalCents>0
    ? {key:'sight-lens',name:sightLens.title,detail:sightLens.shortSummary,rxBadge:sightLens.rxBadge,amount:sightLens.totalCents,label:usd(sightLens.totalCents),category:'Optical lenses',owned:false,isLens:true,shippable:true}
    : null;
  if(lensRow)rows.push(lensRow);
  const trainingPkg=build.training?trainingPackages[build.training]:null;
  const trainingRow=trainingPkg
    ? {key:'training',name:`${trainingPkg.name} training`,amount:trainingPkg.price,label:usd(trainingPkg.price),category:'Training',owned:false,isTraining:true,packageId:trainingPkg.id,shippable:false}
    : null;
  if(trainingRow)rows.push(trainingRow);
  const priced=rows.filter(r=>r.amount>0),later=rows.filter(r=>r.amount===null);
  const total=priced.reduce((sum,r)=>sum+r.amount,0);
  const recurringRow=priced.find(r=>r.recurring)||null;
  const recurringCents=recurringRow?recurringRow.amount:0;
  const oneTimeTotal=total-recurringCents;
  const shippableTotal=priced.filter(r=>r.shippable!==false).reduce((sum,r)=>sum+r.amount,0);
  const notes=[];
  if(sightLens.configured)notes.push('Custom Halo lenses are ordered automatically by Steadwell after checkout, installed in your Sight frame, and shipped together in one package.');
  if(recurringRow)notes.push(`Steadwell Access bills ${plan.shortLabel} (${plan.id==='yearly'?'annual private cloud plan':'monthly private cloud plan'}) via Stripe — cancel anytime.`);
  if(ids.includes('sight')&&!ids.includes('terminal')&&!recurringRow)notes.push('Sight connects to a compatible Android device or TH-01 with Sight Bridge, or pair with Steadwell Access private cloud.');
  if(ids.includes('sound')&&!ids.includes('terminal'))notes.push('Sound Pocket includes the screenless dual-mount puck (magnetic lapel clip + pendant loop), hardware mute slider, offline microSD slot, and USB-C charging.');
  if(selectedBrains.length===1&&selectedBrains[0]==='smol'&&!ids.includes('terminal')&&!recurringRow)notes.push('Local Trellis needs a compatible host. Add Steadwell Access ($6.99/mo) or pair with TH-01 or a VITA / Foundry brain.');
  if(ids.includes('pocket'))notes.push('Confirm a translation model is installed on your VITA before ordering Pocket.');
  if(trainingPkg)notes.push(`${trainingPkg.name} training seats are limited and confirmed first come, first served when checkout completes. Complete your program to earn the ${TRAINING_BADGE_NAME}.`);
  return {ids,brains:selectedBrains,visible,rows,priced,later,total,oneTimeTotal,shippableTotal,recurringCents,recurringInterval:recurringRow?.interval||null,recurringPlan:recurringRow?plan:null,notes,sightLens,lensRow};
}
export const SHIPPING_THRESHOLD_CENTS = 29900;
export const FLAT_SHIPPING_CENTS = 4900;
export function calculateShipping(subtotalCents, hasShippable = true, thresholdCents = SHIPPING_THRESHOLD_CENTS, flatRateCents = FLAT_SHIPPING_CENTS) {
  if (!hasShippable || subtotalCents <= 0) {
    return { amountCents: 0, thresholdCents, flatRateCents, rule: 'none', freeShippingApplied: false, label: 'No shipping required' };
  }
  if (subtotalCents > thresholdCents) {
    return {
      amountCents: flatRateCents,
      thresholdCents,
      flatRateCents,
      rule: 'flat_over_threshold',
      freeShippingApplied: false,
      label: `Flat-rate US shipping (${usd(flatRateCents)} on orders over ${usd(thresholdCents)})`,
    };
  }
  return {
    amountCents: 0,
    thresholdCents,
    flatRateCents,
    rule: 'free_under_threshold',
    freeShippingApplied: true,
    label: `Free US shipping (orders ${usd(thresholdCents)} or less)`,
  };
}
export function support(build,target){
  const {total,priced}=estimate(build);
  const item=priced.find(r=>r.key===target);
  const amount=target==='all'?total:(item?.amount||0);
  return {amount,remaining:total-amount,title:item?item.name:'All priced parts',items:item?[item]:priced};
}
