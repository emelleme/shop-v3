import {applyRig,frame,procedural,framing,cameraFor} from './dist/shapes.mjs';
import {pixels} from './dist/raster.mjs';
import fs from 'node:fs';
import {catalog,start} from './dist/robot-model.mjs';
import {GLTFLoader} from './dist/vendor/studio.mjs';
import {deflateSync,crc32} from 'node:zlib';
function chunk(name,bytes) {
 const data=Buffer.concat([Buffer.from(name),bytes]),head=Buffer.alloc(4),tail=Buffer.alloc(4);
 head.writeUInt32BE(bytes.length);tail.writeUInt32BE(crc32(data));
 return Buffer.concat([head,data,tail]);
}
function png(arr,w,h){
 const info=Buffer.alloc(13);info.writeUInt32BE(w,0);info.writeUInt32BE(h,4);info[8]=8;info[9]=6;
 const raw=Buffer.alloc((4*w+1)*h);
 for(let i=0;i<h;i++)raw.set(arr.subarray(4*w*i,4*w*(i+1)),(4*w+1)*i+1);
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',info),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
for(const m of catalog){
 const s=start(m.id);
 if(m.id==='rp1-pro')s.pose='Wave';
 let obj;
 if(m.glb){
 const b=fs.readFileSync('./dist/'+m.glb);
 const glb=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 obj=applyRig(glb,s);
 }else obj=procedural(s);
 const {wrapper,size}=frame(obj),w=336,h=300,yaw=m.id==='arm'?1.04:m.id==='quad'||m.id==='rover'?.72:.5,tilt=m.id==='x2'||m.id==='rp1'||m.id==='rp1-pro'?.085:.18;
 const cam=cameraFor(size,w,h,yaw,tilt,1,framing(size,w,h,tilt,yaw));
 const data=pixels(wrapper,cam,w,h);
 fs.writeFileSync('./dist/models/'+m.id+'.png',png(data,w,h));
}
