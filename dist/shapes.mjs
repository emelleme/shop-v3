import * as T from './vendor/studio.mjs';
import {palette,lookup,isRp1} from './robot-model.mjs';
const pi=Math.PI;
const geo=new Map(),mats=new Map();
function geometry(id,fn){if(!geo.has(id))geo.set(id,fn());return geo.get(id);}
function finish(hex,metal=.16,rough=.34){
 const key=hex+'-'+metal+'-'+rough;
 if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:hex,metalness:metal,roughness:rough}));
 return mats.get(key);
}
function assembly(parent,x=0,y=0,z=0){
 const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}
function part(p,geo,m,x,y,z){
 const a=new T.Mesh(geo,m);a.position.set(x,y,z);p.add(a);return a;
}
function box(p,m,x,y,z,w,h,d,r=.04){
 return part(p,geometry([w,h,d,r].join(),()=>r?new T.RoundedBoxGeometry(w,h,d,2,Math.min(r,w*.48,h*.48,d*.48)):new T.BoxGeometry(w,h,d)),m,x,y,z);
}
function orb(p,m,x,y,z,w,h=w,d=w){
 const a=part(p,geometry('ball',()=>new T.SphereGeometry(1,32,20)),m,x,y,z);
 a.scale.set(w,h,d);return a;
}
function disc(p,m,x,y,z,r,h,axis='y',rt=r){
 const a=part(p,geometry(['disc',r,h,rt].join(),()=>new T.CylinderGeometry(rt,r,h,36)),m,x,y,z);
 if(axis==='x')a.rotation.z=-pi/2;if(axis==='z')a.rotation.x=pi/2;
 return a;
}
function ring(p,m,x,y,z,r,th,axis='z'){
 const a=part(p,geometry(['ring',r,th].join(),()=>new T.TorusGeometry(r,th,10,40)),m,x,y,z);
 if(axis==='x')a.rotation.y=pi/2;if(axis==='y')a.rotation.x=pi/2;return a;
}
function pipe(p,m,a,b,r){
 const n=new T.Vector3(...a),v=new T.Vector3(...b),c=n.clone().lerp(v,.5);
 const mesh=disc(p,m,c.x,c.y,c.z,r,v.distanceTo(n));
 mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(n).normalize());return mesh;
}
function tube(p,m,coords,t){
 return part(p,geometry('tube'+coords.join()+t,()=>new T.TubeGeometry(new T.CatmullRomCurve3(coords.map(v=>new T.Vector3(...v))),22,t,12,false)),m,0,0,0);
}
const graphite=finish('#283037',.38),rubber=finish('#15191e',.06,.66),silver=finish('#afbdc2',.68),glass=finish('#0c1b26',.58,.18),pale=finish('#e1e8e3'),aqua=finish('#68fff3',.12),amber=finish('#ff872e',.2);
aqua.emissive.set('#0e9299');
function tab(p,shell,light,x,y,z,w=.44){
 const g=assembly(p,x,y,z);g.scale.setScalar(w/.44);
 box(g,silver,0,0,0,.46,.33,.072,.047);
 box(g,glass,0,0,.035,.426,.296,.044,.044);
 for(let i=-5;i<=5;i++){box(g,light,i*.028,0,.062,.014,.028+Math.abs(Math.sin((i+6)*7)*.12),.01,.004);}
}
function toolGripper(parent,x,y,z,s=1){
 const g=assembly(parent,x,y,z);g.scale.setScalar(s);
 disc(g,graphite,0,0,0,.108,.09,'z');box(g,silver,0,0,.07,.33,.115,.08);
 for(const f of [-1,1]){
   box(g,graphite,f*.13,0,.178,.062,.102,.237,.013).rotation.y=-f*.17;
   box(g,rubber,f*.09,0,.29,.056,.12,.106,.015);
   disc(g,silver,f*.164,0,.112,.026,.02,'x');
 }
}
function camera(g,x,y,z,scalar=1){
 const a=assembly(g,x,y,z);a.scale.setScalar(scalar);
 box(a,graphite,0,0,0,.45,.105,.12,.036);
 for(let i of [-1,1]){
  disc(a,silver,.159*i,0,.064,.042,.015,'z');
  disc(a,glass,.159*i,0,.076,.033,.017,'z');
  orb(a,aqua,.159*i,0,.087,.016);
 }
 box(a,glass,0,0,.062,.113,.063,.026,.012);
 return a;
}
function scanner(g,x,y,z,s=1){
 const d=assembly(g,x,y,z);d.scale.setScalar(s);
 disc(d,graphite,0,0,0,.16,.062);disc(d,glass,0,.06,0,.14,.105);
 disc(d,aqua,0,.085,0,.142,.018);disc(d,silver,0,.13,0,.148,.044);
 return d;
}
function cargo(g,x,y,z,s=1){
 const a=assembly(g,x,y,z);a.scale.setScalar(s);
 box(a,graphite,0,0,0,.79,.48,.47,.07);
 box(a,silver,0,.217,0,.814,.074,.485,.03);
 for(let i of [-1,1]){
  box(a,rubber,i*.23,.02,0,.075,.51,.49,.019);
  box(a,amber,i*.23,0,.252,.05,.09,.035,.01);
 }
 return a;
}
function eye(p,x,y,z,r,light=aqua){
 disc(p,graphite,x,y,z,r,.07,'z');ring(p,silver,x,y,z+.035,r*.86,.014);
 orb(p,glass,x,y,z+.06,r*.85,r*.85,r*.42);
 ring(p,light,x,y,z+.089,r*.58,.015);
 orb(p,pale,x-r*.19,y+r*.24,z+.061+r*.42,r*.12);
}
function ears(p,r,shell,trim,width,height){
 for(const f of [-1,1]){
  const root=assembly(p,f*width,height,0);
  if(r.ears==='round'){
    disc(root,shell,0,0,0,.155,.13,'z');disc(root,trim,0,0,.072,.108,.038,'z');
  }else if(r.ears==='long'){
    root.rotation.z=-f*.21;orb(root,shell,0,.185,0,.12,.31,.09);orb(root,trim,0,.196,.065,.072,.21,.031);
  }else if(r.ears==='pointed'){
    root.rotation.z=-f*.28;disc(root,shell,0,.057,0,.146,.287,'y',.018);disc(root,trim,0,.057,.044,.093,.195,'y',.012);
  }else if(r.ears==='floppy'){
    root.rotation.z=f*.63;orb(root,trim,f*.049,-.13,.015,.108,.29,.094);
  }
  if(r.antenna){
   pipe(p,silver,[.065*f,height,0],[.14*f,height+.29,0],.014);
   orb(p,aqua,.14*f,height+.29,0,.045);
  }
 }
}
function face(g,r,shell,trim,f=1){
 const group=assembly(g);group.scale.setScalar(f);
 box(group,shell,0,0,0,.89,.596,.626,.204);
 box(group,trim,0,.005,.219,.823,.491,.266,.128);
 box(group,glass,0,0,.259,.777,.445,.252,.122);
 for(const s of [-1,1]){
  disc(group,trim,s*.434,0,-.028,.181,.099,'x');
  disc(group,silver,s*.491,0,-.028,.128,.024,'x');
  disc(group,graphite,s*.508,0,-.028,.104,.024,'x');
  ring(group,aqua,s*.526,0,-.028,.071,.011,'x');
  orb(group,aqua,s*.163,.022,.379,.044,.085,.014);
  orb(group,pale,s*.163,.051,.394,.016,.024,.006);
 }
 tube(group,aqua,[[-.065,-.067,.385],[0,-.092,.391],[.065,-.067,.385]],.009);
 ears(group,r,shell,trim,.282,.257);
 if(r.vision==='depth')camera(group,0,.287,.196,.84);
 if(r.vision==='lidar')scanner(group,0,.31,-.03,.89);
 return group;
}
function tire(parent,x,y,z,rad,shell,trim){
 const g=assembly(parent,x,y,z);g.scale.setScalar(rad/.245);
 disc(g,rubber,0,0,0,.239,.171,'x');
 for(let j=0;j<26;j++){
   const a=j*pi/13;
   const m=box(g,rubber,0,.233*Math.cos(a),.233*Math.sin(a),.186,.036,.039,.007);
   m.rotation.x=a;
 }
 for(const f of [-1,1]){
   disc(g,trim,f*.091,0,0,.185,.026,'x');
   disc(g,shell,f*.109,0,0,.149,.024,'x');
   disc(g,graphite,f*.127,0,0,.084,.017,'x');
   disc(g,silver,f*.14,0,0,.041,.025,'x');
   for(let i=0;i<6;i++)disc(g,silver,f*.125,.115*Math.cos(i*pi/3),.115*Math.sin(i*pi/3),.011,.013,'x');
 }
}
function drive(g,shell,trim,track=false,w=.5){
 for(const s of [-1,1]){
   for(const j of [-1,1])tire(g,s*w,.26,j*.392,.25,shell,trim);
   if(track){
    for(const t of [-1,1])box(g,rubber,s*w,.26+.241*t,0,.211,.045,.8,.017);
    tire(g,s*w,.26,0,.23,shell,trim);
    for(let i=-6;i<=6;i++)for(let d of [-1,1])box(g,graphite,s*w,.26+.258*d,i*.06,.205,.028,.025,.004);
   }
 }
}
function fourLegs(g,shell,trim,tall){
 for(const s of [-1,1])for(const k of [-1,1]){
  const leg=assembly(g,.34*s,.03,.46*k);
  leg.scale.y=tall;
  const knee=[.069*s,.399,-.21*k],hip=[0,.756,0],toe=[.08*s,.058,.038*k];
  pipe(leg,graphite,hip,knee,.095);pipe(leg,shell,[.024*s,.664,-.054*k],knee,.107);
  pipe(leg,trim,knee,toe,.063);pipe(leg,silver,[.076*s,.25,-.098*k],toe,.036);
  for(const [x,y,z] of [knee,hip]){
    disc(leg,graphite,x,y,z,.126,.23,'x');
    disc(leg,shell,x+.124*s,y,z,.105,.041,'x');
    disc(leg,trim,x+.15*s,y,z,.058,.024,'x');
    disc(leg,silver,x+.169*s,y,z,.025,.016,'x');
  }
  orb(leg,rubber,...toe,.081,.077,.119);
 }
}
function mobile(g,r,shell,trim){
 const leggy=r.base==='legs'||(r.base==='default'&&r.id==='quad');
 const h=r.body==='Tall'?1.23:r.body==='Round'?.86:1;
 if(leggy)fourLegs(g,shell,trim,h);
 else drive(g,shell,trim,r.base==='tracks');
 const root=assembly(g,0,leggy?.756*h+.124:.48,0);
 if(!leggy&&r.body==='Tall')root.scale.y=1.3;
 box(root,graphite,0,-.051,0,.747,.363,1.305,.12);
 box(root,shell,0,.087,0,.76,r.body==='Round'?.425:.298,1.36,.11);
 box(root,trim,0,.135,-.075,.738,.226,.569,.065);
 box(root,graphite,0,.245,-.085,.404,.03,.47,.01);
 for(let i=-4;i<=4;i++)box(root,silver,0,.265,i*.041-.091,.287,.015,.015,.007);
 for(const s of [-1,1]){
   for(let i=-3;i<=3;i++)box(root,graphite,.383*s,.073,i*.058,.018,.135,.025,.009).rotation.x=-.28;
   box(root,aqua,s*.196,.036,.674,.154,.04,.024,.01);
   box(root,amber,s*.206,.034,-.673,.127,.034,.024,.01);
 }
 if(r.id==='quad'||r.ears!=='none'||r.antenna){
   pipe(root,graphite,[0,.15,.46],[0,.438,.667],.126);
   const head=assembly(root,0,.45,.69);
   head.rotation.y=r.pose==='Look'?-.7:0;head.rotation.z=r.pose==='Tilt'?.32:0;
   face(head,r,shell,trim,.74);
   if(r.screen)tab(root,shell,aqua,0,.022,.68,.305);
 }else{
   const tower=assembly(root,0,.211,.41);disc(tower,silver,0,.15,0,.068,.35);
   const head=assembly(tower,0,.372,0);head.rotation.y=r.pose==='Look'?-.67:0;head.rotation.x=r.pose==='Tilt'?-.39:0;
   box(head,shell,0,0,0,.518,.198,.211,.075);
   camera(head,0,0,.091);
   if(r.vision==='depth')camera(head,0,.133,-.01,.84);
   if(r.vision==='lidar')scanner(head,0,.109,0);
   if(r.screen)tab(root,shell,aqua,0,0,.68,.375);
 }
 if(r.tail){tube(root,trim,[[0,.09,-.59],[0,.293,-.899],[.13,.45,-1.03],[.18,.62,-.939]],.049);orb(root,trim,.18,.62,-.939,.049);}
 if(r.tool==='pack')cargo(root,0,.47,-.319,.9);
 if(r.tool==='grip'){
   pipe(root,silver,[.23,.16,.35],[.44,.364,.65],.045);
   pipe(root,graphite,[.44,.364,.65],[.44,.344,.98],.051);
   toolGripper(root,.44,.344,.98,.86);
 }
}
function buddy(g,r,shell,trim){
 const driveBase=r.base==='wheels'||r.base==='tracks';
 const height=r.body==='Tall'?1.25:r.body==='Round'?.82:1;
 const y=driveBase?.76:.54*height+.392;
 if(driveBase)drive(g,shell,trim,r.base==='tracks',.369);
 else for(const s of [-1,1]){
   const leg=assembly(g,.168*s,0,0);leg.scale.y=height;
   box(leg,graphite,0,.364,0,.174,.484,.185,.081);disc(leg,trim,0,.355,.03,.105,.197,'x');
   disc(leg,silver,s*.099,.355,.03,.065,.016,'x');
   box(leg,shell,0,.22,-.02,.206,.226,.219,.063);
   box(leg,rubber,0,.041,.067,.279,.08,.411,.04);
   box(leg,shell,0,.105,.057,.277,.158,.388,.068);
   box(leg,trim,0,.096,.243,.147,.039,.021,.01);
 }
 const b=assembly(g,0,y,0);
 if(driveBase&&r.body==='Tall')b.scale.y=1.22;
 box(b,graphite,0,-.249,0,.59,.267,.378,.126);
 box(b,shell,0,.023,0,r.body==='Round'?.812:.712,.588,.51,.195);
 if(r.screen)tab(b,shell,aqua,0,.01,.253,.409);
 else{disc(b,trim,0,.049,.246,.118,.048,'z');ring(b,aqua,0,.049,.276,.081,.009);disc(b,glass,0,.049,.272,.059,.02,'z');}
 for(let i=-2;i<=2;i++)box(b,trim,.04*i,-.141,.253,.016,.047,.012,.006);
 disc(b,graphite,0,.368,0,.132,.185);
 const head=assembly(b,0,.667,.055);face(head,r,shell,trim);
 for(const s of [-1,1]){
   const a=assembly(b,.382*s,.171,0);
   a.rotation.z=s*(r.pose==='Wave'&&s===1?2.47:.19);a.rotation.x=r.pose==='Reach'?-1.32:-.15;
   orb(a,graphite,0,0,0,.122);disc(a,shell,s*.077,0,0,.114,.088,'x');
   disc(a,silver,0,-.17,0,.059,.214);disc(a,graphite,0,-.235,0,.099,.175,'x');
   const e=assembly(a,0,-.236,0);e.rotation.x=-.263;
   box(e,shell,0,-.135,0,.181,.236,.182,.069);
   if(r.tool==='grip'){const hand=assembly(e,0,-.258,0);hand.rotation.x=pi/2;toolGripper(hand,0,0,0,.67);}
   else{orb(e,graphite,0,-.277,.02,.095,.098,.091);for(let i=-1;i<=1;i++)box(e,trim,i*.049,-.346,.051,.04,.112,.059,.019);}
 }
 if(r.tail){tube(b,trim,[[0,-.23,-.19],[.214,-.223,-.545],[.412,.14,-.582],[.352,.238,-.463]],.039);orb(b,trim,.352,.238,-.463,.039);}
 if(r.tool==='pack')cargo(b,0,.043,-.338,.84);
}
function duck(g,r,shell,trim){
 const h=r.body==='Tall'?1.19:r.body==='Round'?.8:1;
 for(let i of [-1,1]){
   const leg=assembly(g,.19*i,0,0);leg.scale.y=h;
   box(leg,graphite,0,.045,.053,.253,.081,.335,.04);box(leg,shell,0,.119,.074,.251,.175,.347,.076);
   pipe(leg,silver,[0,.16,0],[0,.37,-.064],.054);disc(leg,graphite,0,.368,-.068,.09,.179,'x');
   disc(leg,silver,i*.095,.37,-.068,.065,.029,'x');pipe(leg,trim,[0,.381,-.068],[0,.533,0],.064);
   tube(leg,graphite,[[i*.059,.25,0],[i*.16,.41,-.109],[i*.081,.63,-.038]],.017);
 }
 const b=assembly(g,0,.51*h+.24,0);
 orb(b,pale,0,0,0,r.body==='Round'?.438:.383,.335,.424);
 for(let i of [-1,1])orb(b,shell,.33*i,.047,-.09,.107,.157,.269);
 box(b,trim,0,.023,-.381,.467,.274,.245,.047);
 const head=assembly(b,0,.542,.113);
 head.rotation.y=r.pose==='Look'?-.71:0;head.rotation.z=r.pose==='Tilt'?.32:0;
 orb(head,shell,0,0,0,.359,.363,.354);
 for(let i of [-1,1])eye(head,i*.152,.029,.297,.092);
 orb(head,amber,0,-.114,.368,.218,.064,.194);
 orb(head,finish('#ed7524'),0,-.15,.356,.193,.04,.186);
 if(r.vision==='depth')camera(head,0,.285,.17,.71);
 if(r.vision==='lidar')scanner(head,0,.359,0,.68);
 if(r.tool==='grip')toolGripper(b,0,-.039,.415,.72);
 if(r.tool==='pack')cargo(b,0,.029,-.42,.74);
}
function arm(g,r,shell,trim){
 box(g,graphite,0,.046,0,.802,.092,.715,.042);
 for(const i of [-1,1])for(const j of [-1,1])disc(g,silver,i*.326,.09,.273*j,.023,.012);
 disc(g,trim,0,.15,0,.265,.155);disc(g,shell,0,.255,0,.232,.118);
 const a=[0,.384,0],b=[0,1.052,-.315],c=r.pose==='Reach'?[0,1.08,.506]:[0,1.359,.458];
 for(const [a1,b1] of [[a,b],[b,c]]){
   pipe(g,graphite,a1,b1,.111);
   for(let i of [-1,1])pipe(g,shell,[.098*i,...a1.slice(1)],[.098*i,...b1.slice(1)],.065);
 }
 for(const pt of [a,b,c]){
   disc(g,trim,...pt,.169,.349,'x');
   for(let i of [-1,1]){disc(g,silver,i*.177,pt[1],pt[2],.134,.021,'x');disc(g,graphite,i*.199,pt[1],pt[2],.085,.034,'x');ring(g,aqua,i*.22,pt[1],pt[2],.058,.009,'x');}
 }
 const wrist=assembly(g,...c);wrist.rotation.x=r.pose==='Reach'?.25:1.13;
 disc(wrist,shell,0,0,.16,.118,.244,'z');toolGripper(wrist,0,0,.307,1.16);
 tube(g,graphite,[[.143,.135,-.126],[.238,.604,-.34],[.177,1.228,-.406],[.116,c[1]+.177,c[2]],[.095,c[1],c[2]+.15]],.023);
 if(r.vision==='depth')camera(wrist,0,.15,.185,.714);
 if(r.vision==='lidar')scanner(g,0,b[1]+.164,b[2],.761);
}
export function procedural(r){
 const g=new T.Group();g.name=r.name;
 const shell=finish(palette[r.paint]),trim=finish(palette[r.trim]);
 const create={quad:mobile,rover:mobile,duck,arm,mini:buddy}[r.id]||buddy;
 create(g,r,shell,trim);
 return g;
}

const cache=new Map();
async function readGLB(m){
 if(cache.has(m.id))return cache.get(m.id);
 const loader=new T.GLTFLoader();
 const promise=m.file?m.file.arrayBuffer().then(bytes=>loader.parseAsync(bytes,'')):loader.loadAsync(m.glb);
 // Avoid retaining every GLB as customers compare many different robots.
 if(m.file){
   const local=[...cache.keys()].filter(id=>lookup(id)?.file);
   if(local.length>=2)cache.delete(local[0]);
 }
 cache.set(m.id,promise);
 try{return await promise;}catch(e){cache.delete(m.id);throw e;}
}
function rp1ScreenHead(parent,shell,trim){
 // Parent is joint__head_pitch_joint in URDF coordinates (+X forward, +Y left, +Z up)
 const g=assembly(parent,0,0,.072);
 // Neck collar & 2-DoF actuator gimbal
 disc(g,graphite,0,0,-.056,.031,.034,'z');
 disc(g,trim,0,0,-.042,.034,.014,'z');
 // Sculpted rounded outer helmet shell (15.2 cm deep x 17.6 cm wide x 13.4 cm tall)
 box(g,shell,-.006,0,.004,.152,.176,.132,.048);
 // Front trim bezel & curved obsidian OLED face visor (+X forward)
 box(g,trim,.056,0,.004,.044,.162,.114,.034);
 box(g,glass,.065,0,.003,.036,.152,.104,.03);
 // Side acoustic speaker & 2-DoF ear medallions (+Y / -Y)
 for(const s of [-1,1]){
  disc(g,trim,-.004,s*.086,.002,.038,.018,'z');
  g.children.at(-1).rotation.x=pi/2;
  disc(g,silver,-.004,s*.094,.002,.024,.008,'z');
  g.children.at(-1).rotation.x=pi/2;
  ring(g,aqua,-.004,s*.098,.002,.015,.0028,'x');
  // Expressive glowing OLED eyes on the +X visor
  orb(g,aqua,.083,s*.038,.01,.004,.014,.024);
  orb(g,pale,.085,s*.035,.018,.002,.005,.007);
 }
 // Animated OLED voice waveform bars along lower visor
 for(let i=-3;i<=3;i++){
  const bh=.006+Math.abs(Math.cos(i*.8))*.011;
  box(g,aqua,.083,i*.011,-.026,.004,.005,bh,.002);
 }
 // Integrated monocular RGB camera lens at top brow
 disc(g,silver,.081,0,.042,.009,.006,'x');
 disc(g,glass,.084,0,.042,.0065,.005,'x');
 return g;
}
function rp1PerceptionArray(parent,trim){
 // Mounts inside & above the open-loop simple head in URDF coords (+X forward, +Y left, +Z up)
 const g=assembly(parent,.008,0,.065);
 // Inner VLA dual wide-angle fisheye camera bar inside the open head loop
 box(g,graphite,.036,0,.006,.038,.118,.034,.012);
 for(const s of [-1,1]){
  disc(g,silver,.055,s*.036,.006,.014,.008,'x');
  orb(g,glass,.058,s*.036,.006,.009,.011,.011);
  ring(g,aqua,.059,s*.036,.006,.008,.0018,'x');
 }
 // Top brow stereo RGB-D bar (matches rp1-hero.jpg brow module)
 box(g,trim,.044,0,.074,.036,.106,.024,.008);
 box(g,glass,.06,0,.074,.008,.088,.016,.004);
 for(const s of [-1,1])orb(g,aqua,.063,s*.03,.074,.003,.005,.005);
 return g;
}
export function applyRig(data,r){
 const p=lookup(r.id),root=new T.Group();
 const scene=T.cloneSkinned(data.scene);
 root.add(scene);root.name=r.name;
 const shell=finish(palette[r.paint]||palette.Pearl);
 const trimMat=finish(palette[r.trim]||palette.Cobalt,.3,.3);
 if(isRp1(r)){
   scene.rotation.y=-pi/2;
   const useProArms=r.hands==='rphand'||r.hands==='gripper';
   const useSimpleHead=r.head!=='screen';
   scene.traverse(o=>{
     if(o.name.startsWith('pro_branch__'))o.visible=useProArms;
     if(o.name.startsWith('std_branch__'))o.visible=!useProArms;
     if(o.name==='head__simple')o.visible=useSimpleHead;
     if(!o.isMesh)return;
     if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();
     if(o.name.startsWith('trim__')||o.name.startsWith('logo__'))o.material=trimMat;
     else if(o.name.includes('digit__'))o.material=r.hands==='gripper'?graphite:silver;
     else o.material=shell;
   });
   const J=n=>scene.getObjectByName('joint__'+n)||scene.getObjectByName('pro_branch__joint__'+n)||scene.getObjectByName('std_branch__joint__'+n);
   // Subtle natural athletic baseline stance
   J('left_shoulder_roll_joint')?.rotateX(.09);
   J('right_shoulder_roll_joint')?.rotateX(-.09);
   J('left_elbow_joint')?.rotateY(-.22);
   J('right_elbow_joint')?.rotateY(-.22);

   if(r.pose==='Wave'){
     J('right_shoulder_pitch_joint')?.rotateY(-.28);
     J('right_shoulder_roll_joint')?.rotateX(-1.28);
     J('right_shoulder_yaw_joint')?.rotateZ(-1.32);
     J('right_elbow_joint')?.rotateY(-.52);
     J('left_elbow_joint')?.rotateY(-.32);
     J('waist_yaw_joint')?.rotateZ(-.12);
     J('head_yaw_joint')?.rotateZ(-.16);
     J('head_pitch_joint')?.rotateY(.06);
   }else if(r.pose==='Reach'){
     J('left_shoulder_pitch_joint')?.rotateY(-1.02);
     J('right_shoulder_pitch_joint')?.rotateY(-1.02);
     J('left_elbow_joint')?.rotateY(-.52);
     J('right_elbow_joint')?.rotateY(-.52);
     J('head_pitch_joint')?.rotateY(.14);
   }else if(r.pose==='Sprint'){
     // Iconic RP1 dynamic running stride (matches RoboParty hero stance)
     J('left_hip_pitch_joint')?.rotateY(-.58);
     J('left_knee_joint')?.rotateY(.74);
     J('left_ankle_pitch_joint')?.rotateY(-.18);
     J('right_hip_pitch_joint')?.rotateY(.44);
     J('right_knee_joint')?.rotateY(.56);
     J('right_ankle_pitch_joint')?.rotateY(.22);
     J('right_shoulder_pitch_joint')?.rotateY(-.78);
     J('right_elbow_joint')?.rotateY(-.95);
     J('left_shoulder_pitch_joint')?.rotateY(.52);
     J('left_elbow_joint')?.rotateY(-.88);
     J('waist_yaw_joint')?.rotateZ(.14);
     J('head_yaw_joint')?.rotateZ(-.12);
   }else if(r.pose==='Look'){
     J('waist_yaw_joint')?.rotateZ(-.26);
     J('head_yaw_joint')?.rotateZ(-.34);
     J('head_pitch_joint')?.rotateY(.12);
     J('left_shoulder_pitch_joint')?.rotateY(-.55);
     J('left_elbow_joint')?.rotateY(-.75);
   }

   // Head variants & perception sensors attached directly to articulated head pitch joint
   const headPitch=scene.getObjectByName('joint__head_pitch_joint');
   if(headPitch){
     if(r.head==='screen')rp1ScreenHead(headPitch,shell,trimMat);
     else if(r.head==='perception')rp1PerceptionArray(headPitch,trimMat);
     if(r.vision==='depth'&&r.head!=='perception'){
       const brow=camera(headPitch,.052,0,.135,.22);
       brow.rotation.set(0,pi/2,0);
       brow.rotateZ(pi/2);
     }
     if(r.vision==='lidar'){
       const dome=scanner(headPitch,.008,0,.142,.26);
       dome.rotation.x=pi/2;
     }
   }

   // Parallel Force Grippers option on wrists
   if(r.hands==='gripper'){
     for(const side of ['left','right']){
       if(useProArms){
         scene.traverse(o=>{if(o.name.includes(`pro_arm__`)&&o.name.includes(`${side==='left'?'lh':'rh'}_`))o.visible=false;});
         const wp=scene.getObjectByName(`pro_arm__link__${side}_wrist_pitch_link`);
         if(wp){const gr=assembly(wp,.055,side==='left'?-.025:.025,0);gr.rotation.y=pi/2;toolGripper(gr,0,0,0,.22);}
       }else{
         const wl=scene.getObjectByName(`std_arm__link__${side}_wrist_link`);
         if(wl){const gr=assembly(wl,.185,0,0);gr.rotation.y=pi/2;toolGripper(gr,0,0,0,.22);}
       }
     }
   }

   // Dorsal expansion pack on waist_yaw_link rear 19V/12V rail (-X in URDF)
   const torsoLink=scene.getObjectByName('link__waist_yaw_link');
   if(torsoLink&&r.tool==='pack'){
     const pack=cargo(torsoLink,-.135,0,.12,.25);
     pack.rotation.set(pi/2,-pi/2,0);
   }
   scene.updateMatrixWorld(true);
 }else if(r.id==='x2'){
   root.rotation.y=0;
   scene.rotation.y=-pi/2;
   scene.traverse(o=>{
     if(!o.isMesh)return;
     const attr=o.geometry.getAttribute('color');
     if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();
     const value=attr?attr.getX(0):1;
     const dark=/head_pitch|pelvis|shoulder_pitch|hip_pitch|wrist_pitch|ankle_pitch/.test(o.name);
     o.material=dark?graphite:value<.48?rubber:/imu|rgb|stereo/.test(o.name)?glass:/hip_roll|shoulder_roll|knee|waist_yaw/.test(o.name)?silver:shell;
   });
   const L=scene.getObjectByName('joint__left_shoulder_pitch_joint'),E=scene.getObjectByName('joint__left_elbow_joint');
   if(r.pose==='Wave'){L.rotateX(.57);L.rotateY(-.53);E.rotateY(-2.08);E.rotateX(-.11);}
   if(r.pose==='Reach')L.rotateY(-1.46);
   const right=scene.getObjectByName('joint__right_elbow_joint');right.rotateY(-.19);
   scene.updateMatrixWorld(true);
   if(r.vision==='depth')camera(root,0,.554,.089,.298);
   if(r.vision==='lidar')scanner(root,0,.635,.004,.27);
   if(r.tool==='pack')cargo(root,0,.307,-.145,.338);
   if(r.tool==='grip')toolGripper(root,-.281,-.067,.054,.231);
 }else if(r.id==='roo'){
   scene.traverse(o=>{
     if(!o.isMesh)return;
     const paint=m=>{
       if(m.name==='Sunflower armor'||m.name==='Printed_Yellow_PLA')return shell;
       if(m.name==='Cobalt armor'||m.name==='Printed_Cobalt_PETG')return finish(palette[r.trim]);
       return m;
     };
     o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material);
   });
   const bone=s=>scene.getObjectByName(s.replaceAll('.',''));
   if(r.pose==='Wave'&&data.animations?.length){
      const clip=data.animations.find(a=>/hello/i.test(a.name))||data.animations[0];
      const mixer=new T.AnimationMixer(scene);mixer.clipAction(clip).play();mixer.setTime(clip.duration*.46);
   }else if(r.pose==='Reach'){
      bone('Shoulder.L')?.rotateX(-1.35);bone('Shoulder.R')?.rotateX(-1.35);
   }
   if(/long ears|tall ears|big ears/i.test(r.prompt))for(const name of ['Ear.L','Ear.R'])bone(name)?.scale.set(1.07,1.22,1.07);
   if(r.vision==='depth')camera(root,0,.199,.061,.139);
   if(r.vision==='lidar')scanner(root,0,.363,-.012,.169);
   if(r.tool==='pack')cargo(root,0,.212,-.061,.159);
   if(r.tool==='grip')toolGripper(root,.093,.16,.048,.091);
   if(r.body==='Round')root.scale.x=1.13;else if(r.body==='Tall')root.scale.y=1.14;
 }else{
   if(r.paint!=='Original')scene.traverse(o=>{if(o.isMesh)o.material=shell;});
 }
 root.updateMatrixWorld(true);
 root.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();o.computeBoundingBox();o.computeBoundingSphere();}});
 return root;
}
export async function makeMesh(r){
 const p=lookup(r.id);
 return p.glb||p.file?applyRig(await readGLB(p),r):procedural(r);
}
export function frame(mesh){
 mesh.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(mesh,true);
 const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
 if(!Number.isFinite(size.x+size.y+size.z)||Math.max(...size.toArray())<.00001)throw new Error('No model geometry');
 const wrapper=new T.Group(),offset=assembly(wrapper,-center.x,-center.y,-center.z);offset.add(mesh);
 wrapper.updateMatrixWorld(true);
 return {wrapper,size};
}
export function framing(size,w,h,tilt,angle){
 const s=Math.abs(Math.sin(angle)),c=Math.abs(Math.cos(angle)),a=Math.abs(Math.sin(tilt)),b=Math.abs(Math.cos(tilt));
 return Math.max((size.y*b+(size.z*c+size.x*s)*a)*1.09,(size.x*c+size.z*s)*h/w*1.14,Math.max(...size.toArray())*.72);
}
export function cameraFor(size,w,h,angle,tilt,zoom,span){
 const hv=span/zoom/2,hw=hv*w/h,len=Math.max(...size.toArray())*4;
 const cam=new T.OrthographicCamera(-hw,hw,hv,-hv,.0001,len*3);
 cam.position.set(len*Math.sin(angle)*Math.cos(tilt),len*Math.sin(tilt),len*Math.cos(angle)*Math.cos(tilt));
 cam.lookAt(0,0,0);cam.updateMatrixWorld(true);return cam;
}
export async function exportMesh(r){
 const model=await makeMesh(r);
 model.userData={concept:true,units:'visual reference only'};
 const bytes=await new T.GLTFExporter().parseAsync(model,{binary:true,onlyVisible:true,trs:true});
 return bytes;
}
