import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalog,start,quote,restricted,clean,design,phrases,moduleOptions,poses,traits} from './dist/robot-model.mjs';
import {applyRig,frame,procedural,framing,cameraFor} from './dist/shapes.mjs';
import {GLTFLoader} from './dist/vendor/studio.mjs';
import {pixels} from './dist/raster.mjs';

test('Sample robot totals keep the body, custom design work and selected options separate',()=>{
 const standard=clean({...start('rover'),brain:'edge'});
 assert.equal(quote(standard).total,4189);
 assert.equal(quote(design(phrases[0][1])).total,2090);
 assert.equal(quote(design(phrases[1][1])).total,3730);
 for(const m of catalog){
  assert.ok(readFileSync('./dist/models/'+m.id+'.png').length>500);
  for(const [brain,vision,tool,power] of [['foundry','depth','grip','extra'],['edge','lidar','pack','extra']]){
    const r=clean({...start(m.id),brain,vision,tool,power});
    assert.deepEqual(clean(JSON.parse(JSON.stringify(r))),r);
    const q=quote(r);
    assert.equal(q.total,q.lines.reduce((n,[,,x])=>n+x,0));
    assert.ok(q.total>0);
  }
 }
});
test('Arm and imported parts omit incompatible choices and raw files have no invented quote',()=>{
 const arm=clean({...start('arm'),tool:'pack',power:'extra',pose:'Wave'});
 assert.equal(arm.pose,'Rest');assert.equal(arm.tool,'none');assert.equal(arm.power,'basic');
 assert.ok(!quote(arm).lines.some(([k])=>k==='Tools'||k==='Power'));
 const size=catalog.length;
 try{
  for(let i=0;i<32;i++)catalog.push({id:'file-'+i,name:'Local '+i,type:'Imported',form:'import',paint:'Original',base:null});
  for(let i=0;i<32;i++){
   const r=start('file-'+i);
   assert.equal(r.name,'Local '+i);assert.equal(clean(r).paint,'Original');
   assert.equal(quote(r).total,null);assert.equal(moduleOptions(r,'vision').length,1);
  }
 }finally{catalog.length=size;}
});
test('Members can generate Roo, puppy, rover and desk models with distinct shapes and costs',()=>{
 const designs=phrases.map(([,s])=>design(s));
 assert.deepEqual(designs.map(r=>r.id),['roo','quad','rover','mini']);
 assert.deepEqual(designs.map(r=>r.paint),['Honey','Tangerine','Forest','Violet']);
 assert.deepEqual(designs.map(r=>r.tool),['pack','none','grip','none']);
 assert.equal(designs[0].name,'Roo Roo');assert.equal(designs[0].pose,'Wave');
 assert.equal(designs[0].trim,'Ocean');assert.equal(designs[0].task,'welcome');
 assert.equal(designs[1].body,'Regular');assert.equal(designs[1].ears,'round');
 assert.equal(designs[2].vision,'depth');assert.equal(designs[3].screen,true);
 for(const r of designs){assert.ok(restricted(r));assert.deepEqual(clean(r),r);}
 assert.ok(restricted(clean({...start('roo'),custom:false})));
 assert.ok(!restricted(start('quad')));
 assert.equal(clean({id:'no-such-body'}),null);
});
test('Free text affects the actual preview and survives a saved build round trip',()=>{
 const r=design('A tall teal helper named Comet with red trim, long ears, a screen, a tail, tracks, lidar and a claw for teaching.');
 assert.equal(r.name,'Comet');assert.equal(r.paint,'Mint');assert.equal(r.trim,'Coral');assert.equal(r.base,'tracks');
 assert.equal(r.tool,'grip');assert.equal(r.task,'learn');assert.equal(r.vision,'lidar');
 assert.ok(traits(r).includes('long ears'));assert.ok(r.screen);assert.ok(r.tail);
 assert.deepEqual(clean(JSON.parse(JSON.stringify(r))),r);
 const bounds=x=>frame(procedural(x)).size.toArray();
 assert.notDeepEqual(bounds(r),bounds({...r,base:'legs'}));
 assert.notDeepEqual(bounds(r),bounds({...r,body:'Regular'}));
});
test('The humanoid rig and procedural models frame and render in software in all poses',async()=>{
 const loader=new GLTFLoader();
 for(const m of catalog){
   const buf=m.glb&&readFileSync('./dist/'+m.glb);
   const src=buf&&await loader.parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'');
   const r=start(m.id);
   for(const pose of poses(r)){
    r.pose=pose;
    const {wrapper,size}=frame(src?applyRig(src,r):procedural(r));
    const cam=cameraFor(size,100,120,.54,.14,1,framing(size,100,120,.14,.54));
    const data=pixels(wrapper,cam,100,120);
    const count=data.reduce((n,v,i)=>n+(i%4===3&&v===255?1:0),0);
    assert.ok(count>400&&count<12000,m.id+' '+pose);
   }
 }
});
test('The embedded Roo rig includes a mesh, bones and poses',()=>{
 const b=readFileSync('./dist/models/roo.glb');
 assert.equal(b.readUInt32LE(0),0x46546c67);
 assert.equal(b.readUInt32LE(8),b.length);
 const meta=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
 assert.ok(meta.meshes.length&&meta.skins.length&&meta.animations.length);
 assert.ok(meta.nodes.some(n=>n.name==='Ear.L'));
});
