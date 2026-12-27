// Open-source RoboParty RP1 & RP1 Pro live turnkey pricing + Steadwell concept lineup.
import { trainingIds } from './model.mjs';
export const DEPOSIT_PER_UNIT_USD=2500;
export const FLEET_TIERS={1:0,2:4,3:6,4:8,5:10};

export const catalog=[
 {
  id:'rp1',sku:'roboparty-rp1',name:'Roboto 01 · RP1',shortName:'RP1',edition:'RP1',
  type:'Humanoid · 24 DoF',form:'humanoid',forSale:true,base:45000,paint:'Pearl',trim:'Cobalt',
  glb:'./models/rp1.glb',
  specs:{height:'1.35 m',mass:'39 kg',dof:'24 DoF',torque:'160 N·m ROMOMO',speed:'≤ 4 m/s',battery:'3 hr hot-swap · 140W USB-C',compute:'RK3588S + 480 MHz RT-MCU'},
  title:'Full-stack open-source 1.35 m bipedal humanoid with 24 DoF, 160 N·m ROMOMO planetary actuators, hot-swappable dual battery, and Party OS + ROS 2. Includes US customs clearance & 48-hr Steadwell calibration.'
 },
 {
  id:'rp1-pro',sku:'roboparty-rp1-pro',name:'Roboto 01 · RP1 Pro',shortName:'RP1 Pro',edition:'RP1 Pro',
  type:'Humanoid · 30 DoF + RP Hands',form:'humanoid',forSale:true,base:55000,paint:'Pearl',trim:'Cobalt',
  glb:'./models/rp1.glb',
  specs:{height:'1.35 m',mass:'41 kg',dof:'30 DoF + 12-axis RP Hands',torque:'160 N·m ROMOMO',speed:'≤ 4 m/s',battery:'3 hr hot-swap · 140W USB-C',compute:'RK3588S + Jetson Orin NX 16GB'},
  title:'Flagship manipulation & HRI humanoid adding dual 7-DoF arms, 5-finger CAN-FD RP Hands, 2-DoF OLED interaction screen head, and onboard NVIDIA Jetson Orin NX 16GB.'
 },
 {id:'duck',name:'QUACK',type:'Biped',form:'duck',base:690,paint:'Honey',title:'A small expressive open-source robot inspired by the Steadwell QUACK Commonware project.'},
 {id:'quad',name:'Scout',type:'Quadruped',form:'dog',base:2800,paint:'Tangerine',title:'A four-legged concept for moving around a site and inspecting equipment.'},
 {id:'arm',name:'Studio Arm',type:'Manipulator',form:'arm',base:1290,paint:'Pearl',title:'A tabletop arm concept for demonstrations and learning to pick up objects.'},
 {id:'rover',name:'Field Rover',type:'Wheeled',form:'rover',base:1690,paint:'Ocean',title:'A rolling research concept for collecting observations on the move.'},
 {id:'mini',name:'Pip',type:'Companion',form:'friendly',base:890,paint:'Mint',title:'A friendly companion concept for the desk or classroom.'},
 {id:'x2',name:'X2 Ultra',type:'Humanoid · Concept',form:'humanoid',base:12500,paint:'Pearl',glb:'./models/x2.glb',title:'A full-size concept humanoid for rehearsing greetings and stage gestures.'}
];
export const roo={id:'roo',name:'Roo Roo',type:'Kangaroo',form:'roo',base:1200,paint:'Honey',glb:'./models/open-roo.glb',title:'Based on the articulated Open Roo model.'};

export const palette={
 Pearl:'#ebeff0',Cobalt:'#1450eb',Graphite:'#353d48',Silver:'#adb8c6',
 Ocean:'#3388ef',Mint:'#59cfac',Forest:'#39815b',Honey:'#ffc52d',
 Tangerine:'#f7743d',Coral:'#de4549',Violet:'#9370ed',Rose:'#ed87b3',Sand:'#cda978'
};
export const finishes=['Pearl','Graphite','Silver','Cobalt','Ocean','Mint','Forest','Honey','Tangerine','Coral','Violet','Sand'];
export const colorPresets=[
 ['RoboParty Factory','Pearl','Cobalt'],
 ['Steadwell Works','Pearl','Forest'],
 ['Stealth Carbon','Graphite','Cobalt'],
 ['Raw CNC Lab','Silver','Tangerine'],
 ['Safety Hi-Vis','Honey','Graphite'],
 ['Crimson Spec','Graphite','Coral']
];

export const phrases=[
 ['Roo Roo','A sunflower yellow kangaroo named Roo Roo with long ears, blue trim, a glowing chest screen and a backpack for greeting visitors.'],
 ['Robot puppy','A playful orange robot dog with round ears, four legs, a tail and a depth camera.'],
 ['Garden rover','A forest green garden rover with chunky wheels, a camera and a grabber arm.'],
 ['Desk buddy','A small violet cat robot with triangular ears, a screen on its chest and a pair of antennas.']
];

export const tasks=[
 ['welcome','Greet & interact with people','Live HRI, visitor reception, concierge demos and offline CoRA voice dialogue.'],
 ['learn','RL locomotion & Sim2Real lab','Train walking, running, AMP/BeyondMimic & Isaac Lab / MuJoCo policies on Party OS.'],
 ['manipulate','Bimanual & dexterous VLA','Collect teleop demonstrations, RoboHome trajectories and 5-finger RP Hand skills.'],
 ['observe','Autonomous patrol & mapping','Inspect spaces with onboard stereo depth, 3D LiDAR and private local memory.'],
 ['create','Stage performance & mimic','Run full-body dance, motion retargeting and expressive showroom activations.'],
 ['other','Custom open-source program','Describe your research goal, custom CAD mod or deployment timeline.']
];

export const options={
 brain:[
  ['local','Local Trellis',0,'Onboard conversation and simple controls.'],
  ['edge','VITA Edge',2499,'Add a private 128 GB DDR5 workstation for local inference.'],
  ['studio','VITA Studio',4199,'Add a 128 GB unified-memory workstation for VLA & teleop.'],
  ['foundry','Foundry GX1',4299,'Add a dedicated NVIDIA GB10 Grace Blackwell AI supercomputer.']
 ],
 vision:[
  ['basic','Standard',0,'Use the base sensor layout.'],
  ['depth','Depth camera',180,'Add a stereo depth module.'],
  ['lidar','LiDAR',540,'Add a 3D range sensor.']
 ],
 tool:[
  ['none','Standard',0,'Keep the original body.'],
  ['grip','Gripper',260,'Add a small articulated gripper.'],
  ['pack','Cargo pack',140,'Add a dorsal storage or payload module.']
 ],
 power:[
  ['basic','Standard',0,'Use the original power system.'],
  ['extra','Spare battery',160,'Include an extra battery pack.']
 ]
};

// Open-source modular configurations specific to RP1 & RP1 Pro
export const rp1Options={
 head:{
  rp1:[
   ['simple','Simple Locomotion Head (0-DoF)',0,'Open-frame KickMe aerodynamic head optimized for ≤ 4 m/s running, parkour & fall recovery.'],
   ['screen','Interaction Head w/ OLED Screen (2-DoF)',1800,'Articulated pitch/yaw neck with expressive OLED face screen, RGB camera, mic & speaker array.'],
   ['perception','Perception & VLA Capture Head (2-DoF)',2400,'Dual stereo RGB-D + wide-angle fisheye teleop visor for RoboHome & VLA data collection.']
  ],
  'rp1-pro':[
   ['screen','Interaction Head w/ OLED Screen (2-DoF)',0,'Included on RP1 Pro: 2-DoF pitch/yaw neck, OLED face display, RGB camera, mic & speaker array.'],
   ['simple','Simple Locomotion Head (0-DoF)',0,'Lightweight open-frame KickMe head swap for maximum sprint & high-impact RL agility.'],
   ['perception','Perception & VLA Capture Head (2-DoF)',900,'Upgrade to dual stereo RGB-D + wide-angle fisheye teleop visor for VLA data collection.']
  ]
 },
 hands:{
  rp1:[
   ['standard','Sculpted Impact Hands (5-DoF Arms)',0,'Protective high-impact end-effectors engineered for locomotion, pushing & recovery drills.'],
   ['gripper','Dual CAN-FD Parallel Force Grippers',1600,'Industrial 2-finger parallel grippers for reliable box, tote & workbench grasping.'],
   ['rphand','Dual 5-Finger RP Hands + 7-DoF Wrists',5200,'Upgrades to 7-DoF spherical wrists + dual 11-DoF (6-active-axis) worm-gear dexterous RP Hands.']
  ],
  'rp1-pro':[
   ['rphand','Dual 5-Finger RP Hands (7-DoF Arms)',0,'Included on RP1 Pro: 7-DoF arms + dual 11-DoF (6-active-axis) CAN-FD worm-gear dexterous hands.'],
   ['gripper','Dual CAN-FD Parallel Force Grippers',0,'Swap to heavy-duty 2-finger parallel force grippers (includes quick-change wrist collar).'],
   ['standard','Sculpted Impact Hands',0,'Lightweight protective fists for high-speed parkour & fall-recovery testing.']
  ]
 },
 stack:[
  ['cora','Party OS + Steadwell CoRA & Keystone',0,'Full open-source Party OS + ROS 2 Jazzy pre-integrated with offline CoRA voice & Keystone safety bounds.'],
  ['partyos','Pure Party OS + ROS 2 Research Image',0,'Clean upstream RoboParty Linux BSP, 500 Hz ROMOMO loop, PartyMimic, UFO & Isaac Lab / MuJoCo bridges.'],
  ['teleop','XR Whole-Body Teleop & RoboHome VLA Suite',1200,'Adds calibrated PICO / webcam whole-body teleop, RP Hand gesture mimic & VLA trajectory recorder.']
 ],
 vision:[
  ['basic','500 Hz 6-Axis IMU + Base Head Optics',0,'High-rate inertial loop closure and standard head camera architecture.'],
  ['depth','Intel RealSense D435i Stereo RGB-D',650,'Calibrated brow stereo depth module for stairs, gaps & terrain-adaptive P-BFM policies.'],
  ['lidar','Livox Mid-360 3D LiDAR + SLAM Kit',1450,'360° solid-state 3D LiDAR crown mount with pre-configured ROS 2 navigation drivers.']
 ],
 brain:[
  ['local','Onboard Compute Only',0,'RP1: RK3588S + 480 MHz MCU · RP1 Pro: RK3588S + NVIDIA Jetson Orin NX 16GB.'],
  ['edge','Steadwell VITA Edge Companion',2499,'128 GB DDR5 · 10GbE private room server for offline voice, memory & fleet telemetry.'],
  ['studio','Steadwell VITA Studio Workstation',4199,'Ryzen AI Max+ 395 · 128 GB unified memory workstation for local VLA & teleop training.'],
  ['foundry','Steadwell Foundry GX1 Supercomputer',4299,'NVIDIA GB10 Grace Blackwell (1 PFLOP) local node for fast PartyMimic & Isaac Lab RL.']
 ],
 tool:[
  ['none','Rear 19V/12V Developer Expansion Rail',0,'Standard open rear power/Ethernet/CAN-FD strip & aluminum carry handle.'],
  ['pack','Dorsal Compute & Payload Shell',680,'Custom 3D-printed ventilated backpack housing for auxiliary sensors or tether management.'],
  ['grip','Mobile Safety Gantry & ATA Flight Case',1450,'Foldable lab testing gantry harness + custom foam-lined wheeled transport crate.']
 ],
 power:[
  ['basic','Hot-Swap 10 Ah Dual Battery + 140W Charger',0,'~3 hr operating runtime with internal keep-alive backup cell & 140W USB-C PD fast charge.'],
  ['extra','Spare 10 Ah Hot-Swap Battery + Dual Dock',890,'Zero-downtime lab rotation kit with extra 10 Ah lithium pack & desktop fast-charge bay.']
 ]
};

export const labels={brain:'Brain',vision:'Vision',tool:'Tools',power:'Power'};
export const rp1Labels={head:'Head module',hands:'Hands & wrists',stack:'Open-source stack',vision:'Perception',brain:'AI compute',power:'Battery & power',tool:'Lab & field gear'};

export const isRp1=rOrId=>{const id=typeof rOrId==='string'?rOrId:rOrId?.id;return id==='rp1'||id==='rp1-pro';};
export const lookup=id=>id==='roo'?roo:catalog.find(x=>x.id===id);

export function humanoidOptionList(r,k){
 if(k==='head'||k==='hands')return rp1Options[k][r.id]||rp1Options[k].rp1;
 return rp1Options[k]||[];
}
export const option=(r,k)=>{
 if(isRp1(r)&&rp1Options[k]){
  const list=humanoidOptionList(r,k);
  return list.find(x=>x[0]===r[k])||list[0];
 }
 return options[k].find(x=>x[0]===r[k])||options[k][0];
};

export function start(id='rp1'){
 const p=lookup(id)||catalog[0];
 const pro=p.id==='rp1-pro';
 const rp=isRp1(p.id);
 return {
  id:p.id,
  paint:p.paint,
  trim:p.trim||(p.id==='roo'?'Ocean':rp?'Cobalt':'Graphite'),
  head:pro?'screen':'simple',
  hands:pro?'rphand':'standard',
  stack:'cora',
  brain:'local',
  vision:'basic',
  tool:'none',
  power:'basic',
  pose:'Rest',
  qty:1,
  proQty:pro?1:0,
  callsign:'',
  ears:p.id==='quad'?'pointed':'none',
  tail:p.id==='quad',
  screen:pro,
  antenna:false,
  body:'Regular',
  base:'default',
  size:'Medium',
  name:p.name,
  task:'',
  purpose:'',
  training:'',
  custom:id==='roo',
  prompt:'',
  scene:1
 };
}

export const restricted=r=>r.custom||r.id==='roo';
export function moduleOptions(r,k){
 const p=lookup(r.id);
 if(isRp1(r)&&rp1Options[k])return humanoidOptionList(r,k);
 return options[k].filter(([v])=>!(p.form==='arm'&&['grip','pack','extra'].includes(v))&&!(p.form==='import'&&['grip','pack','depth','lidar'].includes(v)));
}

export function clean(raw){
 if(!raw||!lookup(raw.id))return null;
 const o=start(raw.id);
 o.custom=!!raw.custom||raw.id==='roo';
 const optKeys=isRp1(o)?Object.keys(rp1Labels):Object.keys(options);
 for(const k of optKeys){
  o[k]=moduleOptions(o,k).find(v=>v[0]===raw[k])?.[0]||moduleOptions(o,k)[0][0];
 }
 for(const [key,vals] of Object.entries({
  paint:Object.keys(palette),
  trim:Object.keys(palette),
  pose:['Rest','Wave','Reach','Sprint','Look','Tilt'],
  ears:['none','pointed','floppy','round','long'],
  body:['Regular','Tall','Round'],
  base:['default','wheels','legs','tracks'],
  size:['Small','Medium','Large'],
  task:tasks.map(a=>a[0]),
  scene:[0,1,2,3,4]
 }))if(vals.includes(raw[key]))o[key]=raw[key];

 if(isRp1(o)){
  o.screen=o.head==='screen';
  const q=Number.isInteger(raw.qty)?Math.max(1,Math.min(5,raw.qty)):1;
  o.qty=q;
  if(q===1){
   o.proQty=o.id==='rp1-pro'?1:0;
  }else if(Number.isInteger(raw.proQty)){
   o.proQty=Math.max(0,Math.min(q,raw.proQty));
  }else{
   o.proQty=o.id==='rp1-pro'?q:0;
  }
  if(typeof raw.callsign==='string')o.callsign=raw.callsign.replace(/[^\w .#-]/g,'').trim().slice(0,22);
 }
 if(o.custom){
  for(const k of ['antenna','tail','screen'])o[k]=!!raw[k];
  if(isRp1(o)&&raw.head)o.screen=o.head==='screen';
  if(typeof raw.prompt==='string')o.prompt=raw.prompt.slice(0,400);
  if(typeof raw.name==='string'&&raw.name.trim())o.name=raw.name.slice(0,48);
 }
 if(typeof raw.purpose==='string')o.purpose=raw.purpose.slice(0,240);
 o.training=trainingIds.includes(raw.training)?raw.training:'';
 if(!poses(o).includes(o.pose))o.pose='Rest';
 return o;
}

export function poses(r){
 if(isRp1(r))return ['Rest','Wave','Reach','Sprint','Look'];
 if(r.id==='roo'||r.id==='x2'||r.id==='mini')return ['Rest','Wave','Reach'];
 if(r.id==='arm')return ['Rest','Reach'];
 return r.id==='duck'||r.id==='quad'||r.id==='rover'?['Rest','Look','Tilt']:['Rest'];
}

export function configuredDof(r){
 if(!isRp1(r))return null;
 const armDof=(r.id==='rp1-pro'||r.hands==='rphand')?14:10;
 const neckDof=r.head==='simple'?0:2;
 const bodyDof=12+2+armDof+neckDof; // 12 legs + 2 waist + arms + neck
 const handDof=r.hands==='rphand'?12:r.hands==='gripper'?2:0;
 return {bodyDof,handDof,totalActive:bodyDof+handDof};
}

function singleUnitRp1Lines(r,editionId=r.id){
 const m=lookup(editionId);
 const asBuild={...r,id:editionId};
 const lines=[['Platform',`${m.name} (${editionId==='rp1-pro'?'30 DoF · Orin NX 16GB':'24 DoF · RK3588S'})`,m.base]];
 if(r.custom)lines.push(['Design','Custom open-CAD engineering setup',750]);
 for(const k of Object.keys(rp1Labels)){
  const [,name,amount]=option(asBuild,k);
  lines.push([rp1Labels[k],name,amount]);
 }
 const finishDesc=`${r.paint} shell · ${r.trim} ROMOMO trim${r.callsign?` · "${r.callsign}"`:''}`;
 lines.push(['Colorway',finishDesc,0]);
 return lines;
}

export function quote(r){
 const m=lookup(r.id);
 if(isRp1(r)){
  const lines=singleUnitRp1Lines(r,r.id);
  const primaryUnit=lines.reduce((s,[,,v])=>s+v,0);
  const qty=Math.max(1,Math.min(5,r.qty||1));
  if(qty===1){
   return {
    lines,
    unitTotal:primaryUnit,
    qty:1,
    rp1Count:r.id==='rp1'?1:0,
    proCount:r.id==='rp1-pro'?1:0,
    tierPercent:0,
    discount:0,
    grossTotal:primaryUnit,
    depositTotal:DEPOSIT_PER_UNIT_USD,
    total:primaryUnit
   };
  }
  const proCount=Math.max(0,Math.min(qty,Number.isInteger(r.proQty)?r.proQty:(r.id==='rp1-pro'?qty:0)));
  const rp1Count=qty-proCount;
  const stdUnit=r.id==='rp1'?primaryUnit:singleUnitRp1Lines({...r,head:r.head==='perception'?'perception':'simple',hands:r.hands==='gripper'?'gripper':'standard'},'rp1').reduce((s,[,,v])=>s+v,0);
  const proUnit=r.id==='rp1-pro'?primaryUnit:singleUnitRp1Lines({...r,head:r.head==='simple'?'screen':r.head,hands:r.hands==='gripper'?'gripper':'rphand'},'rp1-pro').reduce((s,[,,v])=>s+v,0);
  const grossTotal=rp1Count*stdUnit+proCount*proUnit;
  const extraAmount=grossTotal-primaryUnit;
  const mixParts=[];
  if(rp1Count>0)mixParts.push(`${rp1Count}× RP1`);
  if(proCount>0)mixParts.push(`${proCount}× RP1 Pro`);
  lines.push(['Fleet mix',`${qty} units total (${mixParts.join(' + ')}) · Consolidated crate`,extraAmount]);
  const tierPercent=FLEET_TIERS[qty]||0;
  const discount=tierPercent?Math.round(grossTotal*tierPercent/100):0;
  if(discount>0){
   lines.push(['Fleet tier',`−${tierPercent}% multi-unit fleet discount (${qty} units)`, -discount]);
  }
  const total=grossTotal-discount;
  return {
   lines,
   unitTotal:primaryUnit,
   stdUnit,
   proUnit,
   qty,
   rp1Count,
   proCount,
   tierPercent,
   discount,
   grossTotal,
   depositTotal:DEPOSIT_PER_UNIT_USD*qty,
   total
  };
 }

 const lines=[['Body',r.name,m.base]];
 if(r.custom)lines.push(['Design','Custom prototype',750]);
 for(const k of Object.keys(options)){
  if(moduleOptions(r,k).length<2)continue;
  const [,name,amount]=option(r,k);lines.push([labels[k],name,amount]);
 }
 lines.push(['Finish',r.paint,0]);
 if(r.custom){
  const shape=traits(r);lines.push(['Details',shape.join(' · '),0]);
 }
 return {lines,qty:1,discount:0,tierPercent:0,depositTotal:null,total:m.base===null?null:lines.reduce((sum,[,,v])=>sum+v,0)};
}

export const money=n=>n===null?'By quote':n<0?'−'+new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Math.abs(n)):new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);

export function traits(r){
 if(isRp1(r)){
  const d=configuredDof(r);
  return [
   lookup(r.id).shortName,
   `${d.bodyDof} body DoF${d.handDof?` + ${d.handDof}-axis hands`:''}`,
   r.head==='screen'?'2-DoF OLED screen head':r.head==='perception'?'2-DoF VLA perception head':'0-DoF locomotion head',
   `${r.paint} / ${r.trim}`
  ];
 }
 const shape=[lookup(r.id).type];
 if(['mini','quad','rover'].includes(r.id)){
  if(r.ears!=='none')shape.push(r.ears+' ears');
  if(r.tail)shape.push('tail');
  if(r.base!=='default')shape.push(r.base);
  if(r.screen)shape.push('display');
  if(r.antenna)shape.push('antennas');
 }else if(r.id==='roo'){
  shape.push('articulated ears','tail','chest display');
 }
 if(['mini','quad','rover','duck','roo'].includes(r.id)&&r.body!=='Regular')shape.push(r.body.toLowerCase()+' body');
 return shape;
}

const colors={red:'Coral',crimson:'Coral',scarlet:'Coral',coral:'Coral',black:'Graphite',dark:'Graphite',charcoal:'Graphite',graphite:'Graphite',white:'Pearl',pearl:'Pearl',ivory:'Pearl',cream:'Pearl',orange:'Tangerine',tangerine:'Tangerine',yellow:'Honey',sunflower:'Honey',gold:'Honey',golden:'Honey',honey:'Honey',purple:'Violet',violet:'Violet',lilac:'Violet',lavender:'Violet',pink:'Rose',rose:'Rose',cobalt:'Cobalt',blue:'Ocean',navy:'Cobalt',ocean:'Ocean',green:'Forest',olive:'Forest',forest:'Forest',lime:'Mint',mint:'Mint',teal:'Mint',aqua:'Mint',turquoise:'Mint',silver:'Silver',gray:'Silver',grey:'Silver',metallic:'Silver',aluminum:'Silver',brown:'Sand',beige:'Sand',tan:'Sand',sand:'Sand'};

export function design(prompt,previous={}){
 const s=prompt.trim().toLowerCase().replace(/[-_]/g,' '),has=re=>re.test(s);
 const id=has(/\b(roo|kangaroo|wallaby)\b/)?'roo':
  has(/\b(duck|quack|penguin|duckling|chick|bird)\b/)?'duck':
  has(/\b(dog|puppy|pup|hound|canine|quadruped|four legged|4 legged|wolf|horse)\b/)?'quad':
  has(/\b(rover|vehicle|car|truck|tank|cart|delivery bot|buggy)\b/)?'rover':
  has(/\b(manipulator|robot(ic)? arm|desk arm|tabletop arm)\b/)?'arm':
  has(/\b(rp1 pro|roboto pro|dexterous hand|five finger|5 finger)\b/)?'rp1-pro':
  has(/\b(rp1|roboto|roboparty|humanoid|android|life size|human size)\b/)?'rp1':
  has(/\b(x2|luka)\b/)?'x2':'mini';
 const r=start(id);
 r.custom=true;r.prompt=prompt.trim().slice(0,400);
 r.name=({roo:'Roo Roo',duck:'Custom duck','rp1':'Custom RP1','rp1-pro':'Custom RP1 Pro',x2:'Custom humanoid',rover:'Custom rover',quad:'Robot puppy',arm:'Custom arm',mini:'My companion'})[id];
 if(id==='mini'){
  if(has(/\b(cat|kitten|feline)\b/))r.name='Robot cat';
  else if(has(/bunny|rabbit/))r.name='Robot bunny';
  else if(has(/bear|panda/))r.name='Robot bear';
 }
 const named=prompt.match(/(?:named|call(?:ed)?|name is)\s+["'“]?([a-z0-9][a-z0-9'-]*(?:\s+(?!(?:with|and|that|who|for|to|in|a|on|the|it)\b)[a-z0-9'-]+)?)/i);
 if(named)r.name=named[1];
 const c=[...new Set(s.split(/[^a-z]+/).map(w=>Object.hasOwn(colors,w)?colors[w]:null).filter(Boolean))];
 r.paint=c[0]||r.paint;
 r.trim=c[1]||(id==='roo'?'Ocean':id==='duck'?'Tangerine':isRp1(id)?'Cobalt':'Graphite');
 if(isRp1(id)){
  r.head=has(/simple head|locomotion head|no screen/)?'simple':has(/vla|perception head|stereo head/)?'perception':has(/screen|display|face|oled/)?'screen':r.head;
  r.hands=has(/5 finger|five finger|dexterous|rp hand/)?'rphand':has(/gripper|claw|clamp/)?'gripper':r.hands;
  r.stack=has(/teleop|vr|xr|vla/)?'teleop':has(/pure|raw|upstream/)?'partyos':'cora';
 }
 r.ears=has(/no ears|without ears/)?'none':has(/long ears|rabbit|bunny|kangaroo|roo\b/)?'long':has(/round ears|panda|bear|mouse/)?'round':has(/floppy|droopy|hound/)?'floppy':has(/cat|puppy|fox|ear|dog|wolf|kitten|feline/)?'pointed':'none';
 r.tail=!has(/no tail|without a tail/)&&(id==='quad'||has(/tail|cat|kitten|fox|kangaroo|roo\b/));
 r.screen=(id==='roo'||r.head==='screen'||has(/screen|display|monitor|tablet/))&&!has(/no screen/);
 r.antenna=has(/antenna|aerial/)&&!has(/no antenna/);
 r.base=has(/wheels?|rolling|tires?/)?'wheels':has(/treads?|tracks|tracked/)?'tracks':has(/feet|legs|legged|walks?/)?'legs':'default';
 r.body=has(/tall|lanky|slender|long legs/)?'Tall':has(/round(?! ears| eyes)|chunky(?! wheels)|chubby|plump|stout|spherical/)?'Round':'Regular';
 r.vision=has(/lidar|laser scanner/)?'lidar':has(/depth|camera|vision|stereo|scan/)&&!has(/no camera/)?'depth':'basic';
 r.tool=has(/grabber|grip|claw|pick up|gantry/)?'grip':has(/pack|cargo|basket|box|carry|storage/)?'pack':'none';
 r.power=has(/spare battery|extra battery|second battery/)?'extra':'basic';
 r.brain=has(/foundry/)?'foundry':has(/studio/)?'studio':has(/vita|edge compute/)?'edge':'local';
 if(has(/wave|waving|greet/)&&poses(r).includes('Wave'))r.pose='Wave';
 else if(has(/run|sprint|jog/)&&poses(r).includes('Sprint'))r.pose='Sprint';
 if(has(/welcom|greet|reception/))r.task='welcome';
 else if(has(/manipulat|grasp|hand|teleop/))r.task='manipulate';
 else if(has(/teach|school|learn|classroom|rl|sim/))r.task='learn';
 else if(has(/inspect|patrol|monitor|garden/))r.task='observe';
 else if(has(/dance|perform|stori/))r.task='create';
 r.scene=previous.scene??1;r.purpose=previous.purpose||'';
 return clean(r);
}
