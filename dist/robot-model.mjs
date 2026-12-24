// Price examples in whole USD for a local ordering simulation. No vendor quotes or stock claims.
export const catalog=[
 {id:'x2',name:'X2 Ultra',type:'Humanoid',form:'humanoid',base:12500,paint:'Pearl',glb:'./models/x2.glb',title:'A full-size humanoid for rehearsing greetings and gestures.'},
 {id:'quad',name:'Scout',type:'Quadruped',form:'dog',base:2800,paint:'Tangerine',title:'A four-legged concept for moving around a site and inspecting equipment.'},
 {id:'duck',name:'QUACK',type:'Biped',form:'duck',base:690,paint:'Honey',title:'A small expressive robot inspired by the Steadwell QUACK project.'},
 {id:'arm',name:'Studio Arm',type:'Manipulator',form:'arm',base:1290,paint:'Pearl',title:'A tabletop arm concept for demonstrations and learning to pick up objects.'},
 {id:'rover',name:'Field Rover',type:'Wheeled',form:'rover',base:1690,paint:'Ocean',title:'A rolling research concept for collecting observations on the move.'},
 {id:'mini',name:'Pip',type:'Companion',form:'friendly',base:890,paint:'Mint',title:'A friendly companion concept for the desk or classroom.'}
];
export const roo={id:'roo',name:'Roo Roo',type:'Kangaroo',form:'roo',base:1200,paint:'Honey',glb:'./models/roo.glb',title:'Based on the articulated Open Roo model.'};
export const palette={Pearl:'#ebeff0',Graphite:'#414956',Honey:'#ffc52d',Tangerine:'#f7743d',Coral:'#de4549',Rose:'#ed87b3',Violet:'#9370ed',Ocean:'#3388ef',Mint:'#59cfac',Forest:'#39815b',Silver:'#adb8c6',Sand:'#cda978'};
export const finishes=['Pearl','Graphite','Honey','Tangerine','Coral','Violet','Ocean','Mint'];
export const phrases=[
 ['Roo Roo','A sunflower yellow kangaroo named Roo Roo with long ears, blue trim, a glowing chest screen and a backpack for greeting visitors.'],
 ['Robot puppy','A playful orange robot dog with round ears, four legs, a tail and a depth camera.'],
 ['Garden rover','A forest green garden rover with chunky wheels, a camera and a grabber arm.'],
 ['Desk buddy','A small violet cat robot with triangular ears, a screen on its chest and a pair of antennas.']
];
export const tasks=[
 ['welcome','Greet visitors','Welcome guests and answer common questions.'],
 ['learn','Teach & explore','Demonstrate movement and simple robotics.'],
 ['observe','Inspect a space','Document equipment and changes over time.'],
 ['create','Perform & tell stories','Move, pose and interact with an audience.'],
 ['other','Something else','Describe your own task.']
];
export const options={
 brain:[['local','Local Smol',0,'Onboard conversation and simple controls.'],['edge','VITA Edge',2499,'Add a private workstation for model inference.'],['foundry','Foundry GX1',4299,'Add a dedicated node for larger models.']],
 vision:[['basic','Standard',0,'Use the base sensor layout.'],['depth','Depth camera',180,'Add a stereo depth module.'],['lidar','LiDAR',540,'Add a rotating range sensor.']],
 tool:[['none','Standard',0,'Keep the original body.'],['grip','Gripper',260,'Add a small articulated gripper.'],['pack','Cargo pack',140,'Add a storage module.']],
 power:[['basic','Standard',0,'Use the original power system.'],['extra','Spare battery',160,'Include an extra battery pack.']]
};
export const labels={brain:'Brain',vision:'Vision',tool:'Tools',power:'Power'};
export const lookup=id=>id==='roo'?roo:catalog.find(x=>x.id===id);
export const option=(r,k)=>options[k].find(x=>x[0]===r[k])||options[k][0];
export function start(id='x2'){
 const p=lookup(id)||catalog[0];
 return {id:p.id,paint:p.paint,trim:p.id==='roo'?'Ocean':'Graphite',brain:'local',vision:'basic',tool:'none',power:'basic',pose:'Rest',ears:p.id==='quad'?'pointed':'none',tail:p.id==='quad',screen:false,antenna:false,body:'Regular',base:'default',size:'Medium',name:p.name,task:'',purpose:'',custom:id==='roo',prompt:'',scene:1};
}
export const restricted=r=>r.custom||r.id==='roo';
export function moduleOptions(r,k){
 const p=lookup(r.id);
 return options[k].filter(([v])=>!(p.form==='arm'&&['grip','pack','extra'].includes(v))&&!(p.form==='import'&&['grip','pack','depth','lidar'].includes(v)));
}
export function clean(raw){
 if(!raw||!lookup(raw.id))return null;
 const o=start(raw.id);
 o.custom=!!raw.custom||raw.id==='roo';
 for(const k of Object.keys(options)){
    o[k]=moduleOptions(o,k).find(v=>v[0]===raw[k])?.[0]||options[k][0][0];
 }
 for(const [key,vals] of Object.entries({paint:Object.keys(palette),trim:Object.keys(palette),pose:['Rest','Wave','Reach','Look','Tilt'],ears:['none','pointed','floppy','round','long'],body:['Regular','Tall','Round'],base:['default','wheels','legs','tracks'],size:['Small','Medium','Large'],task:tasks.map(a=>a[0]),scene:[0,1,2,3,4]}))if(vals.includes(raw[key]))o[key]=raw[key];
 if(o.custom){
   for(const k of ['antenna','tail','screen'])o[k]=!!raw[k];
   if(typeof raw.prompt==='string')o.prompt=raw.prompt.slice(0,400);
   if(typeof raw.name==='string'&&raw.name.trim())o.name=raw.name.slice(0,48);
 }
 if(typeof raw.purpose==='string')o.purpose=raw.purpose.slice(0,240);
 if(!poses(o).includes(o.pose))o.pose='Rest';
 return o;
}
export function poses(r){
 if(r.id==='roo'||r.id==='x2'||r.id==='mini')return ['Rest','Wave','Reach'];
 if(r.id==='arm')return ['Rest','Reach'];
 return r.id==='duck'||r.id==='quad'||r.id==='rover'?['Rest','Look','Tilt']:['Rest'];
}
export function quote(r){
 const m=lookup(r.id);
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
 return {lines,total:m.base===null?null:lines.reduce((sum,[,,v])=>sum+v,0)};
}
export const money=n=>n===null?'By quote':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
export function traits(r){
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
const colors={red:'Coral',crimson:'Coral',scarlet:'Coral',coral:'Coral',black:'Graphite',dark:'Graphite',charcoal:'Graphite',graphite:'Graphite',white:'Pearl',pearl:'Pearl',ivory:'Pearl',cream:'Pearl',orange:'Tangerine',tangerine:'Tangerine',yellow:'Honey',sunflower:'Honey',gold:'Honey',golden:'Honey',honey:'Honey',purple:'Violet',violet:'Violet',lilac:'Violet',lavender:'Violet',pink:'Rose',rose:'Rose',blue:'Ocean',navy:'Ocean',ocean:'Ocean',cobalt:'Ocean',green:'Forest',olive:'Forest',forest:'Forest',lime:'Mint',mint:'Mint',teal:'Mint',aqua:'Mint',turquoise:'Mint',silver:'Silver',gray:'Silver',grey:'Silver',metallic:'Silver',brown:'Sand',beige:'Sand',tan:'Sand',sand:'Sand'};
export function design(prompt,previous={}){
 const s=prompt.trim().toLowerCase().replace(/[-_]/g,' '),has=re=>re.test(s);
 const id=has(/\b(roo|kangaroo|wallaby)\b/)?'roo':
  has(/\b(duck|quack|penguin|duckling|chick|bird)\b/)?'duck':
  has(/\b(dog|puppy|pup|hound|canine|quadruped|four legged|4 legged|wolf|horse)\b/)?'quad':
  has(/\b(rover|vehicle|car|truck|tank|cart|delivery bot|buggy)\b/)?'rover':
  has(/\b(manipulator|robot(ic)? arm|desk arm|tabletop arm)\b/)?'arm':
  has(/\b(humanoid|android|life size|human size|x2|luka)\b/)?'x2':'mini';
 const r=start(id);
 r.custom=true;r.prompt=prompt.trim().slice(0,400);
 r.name=({roo:'Roo Roo',duck:'Custom duck',x2:'Custom humanoid',rover:'Custom rover',quad:'Robot puppy',arm:'Custom arm',mini:'My companion'})[id];
 if(id==='mini'){
   if(has(/\b(cat|kitten|feline)\b/))r.name='Robot cat';
   else if(has(/bunny|rabbit/))r.name='Robot bunny';
   else if(has(/bear|panda/))r.name='Robot bear';
 }
 const named=prompt.match(/(?:named|call(?:ed)?|name is)\s+["'“]?([a-z0-9][a-z0-9'-]*(?:\s+(?!(?:with|and|that|who|for|to|in|a|on|the|it)\b)[a-z0-9'-]+)?)/i);
 if(named)r.name=named[1];
 const c=[...new Set(s.split(/[^a-z]+/).map(w=>Object.hasOwn(colors,w)?colors[w]:null).filter(Boolean))];
 r.paint=c[0]||r.paint;
 r.trim=c[1]||(id==='roo'?'Ocean':id==='duck'?'Tangerine':'Graphite');
 r.ears=has(/no ears|without ears/)?'none':has(/long ears|rabbit|bunny|kangaroo|roo\b/)?'long':has(/round ears|panda|bear|mouse/)?'round':has(/floppy|droopy|hound/)?'floppy':has(/cat|puppy|fox|ear|dog|wolf|kitten|feline/)?'pointed':'none';
 r.tail=!has(/no tail|without a tail/)&&(id==='quad'||has(/tail|cat|kitten|fox|kangaroo|roo\b/));
 r.screen=(id==='roo'||has(/screen|display|monitor|tablet/))&&!has(/no screen/);
 r.antenna=has(/antenna|aerial/)&&!has(/no antenna/);
 r.base=has(/wheels?|rolling|tires?/)?'wheels':has(/treads?|tracks|tracked/)?'tracks':has(/feet|legs|legged|walks?/)?'legs':'default';
 r.body=has(/tall|lanky|slender|long legs/)?'Tall':has(/round(?! ears| eyes)|chunky(?! wheels)|chubby|plump|stout|spherical/)?'Round':'Regular';
 r.vision=has(/lidar|laser scanner/)?'lidar':has(/depth|camera|vision|stereo|scan/) && !has(/no camera/)?'depth':'basic';
 r.tool=has(/grabber|grip|claw|pick up/)?'grip':has(/pack|cargo|basket|box|carry|storage/)?'pack':'none';
 r.power=has(/spare battery|extra battery|second battery/)?'extra':'basic';
 r.brain=has(/foundry/)?'foundry':has(/vita|edge compute/)?'edge':'local';
 if(has(/wave|waving|greet/) &&poses(r).includes('Wave'))r.pose='Wave';
 if(has(/welcom|greet|reception/))r.task='welcome';
 else if(has(/teach|school|learn|classroom/))r.task='learn';
 else if(has(/inspect|patrol|monitor|garden/))r.task='observe';
 else if(has(/dance|perform|stori/))r.task='create';
 r.scene=previous.scene??1;r.purpose=previous.purpose||'';
 return clean(r);
}
