import * as T from './vendor/studio.mjs';
import {makeMesh,frame,framing,cameraFor} from './shapes.mjs';
import {pixels} from './raster.mjs';
export {exportMesh} from './shapes.mjs';
export function viewer(host){
 const c=host.querySelector('canvas'),shadow=host.querySelector('.contact'),loading=host.querySelector('.load-state');
 let web,ctx;
 try{const gl=c.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});if(gl)web=new T.WebGLRenderer({canvas:c,context:gl,antialias:true,alpha:true,preserveDrawingBuffer:true});}catch{}
 if(!web)ctx=c.getContext('2d');
 const scene=new T.Scene();
 scene.add(new T.HemisphereLight(0xfffefe,0xc3d0e6,1.55));
 function light(col,k,x,y,z){
  const a=new T.DirectionalLight(col,k);a.position.set(x,y,z);scene.add(a);return a;
 }
 const key=light(0xfff6e5,2.19,3.9,6.3,4.5);
 light(0xe9f7ff,1.47,-4.3,3,-2);light(0xc9e2ff,1.02,-4,.4,3);light(0xf5fffa,1.86,1.8,3.2,-3.3);
 if(web){
  web.shadowMap.enabled=true;web.shadowMap.type=T.PCFShadowMap;key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.00035;key.shadow.normalBias=.003;
 }
 let object=null,size=null,drag=null,rotating=false,zoom=1,yaw=.5,pitch=.14,keyId='',hash='',req=0,last=0,token=0,span=0,active=false,delay;
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
 function home(){
   yaw=keyId==='arm'?1.04:keyId==='quad'||keyId==='rover'?.69:.49;
   pitch=keyId==='x2'||keyId==='rp1'||keyId==='rp1-pro'?.088:keyId==='roo'?.102:.18;zoom=1;span=0;invalidate();
 }
 function draw(time=0){
   req=0;
   if(!active||!object||!c.clientWidth||!c.clientHeight)return;
   if(rotating&&!drag){if(last)yaw+=Math.min(.07,(time-last)*.00053);last=time;}
   const ratio=web?Math.min(2,devicePixelRatio||1):Math.min(1.5,(drag||rotating?540:1060)/Math.max(c.clientWidth,c.clientHeight));
   const w=Math.max(1,Math.round(c.clientWidth*ratio)),h=Math.max(1,Math.round(c.clientHeight*ratio));
   if(web){if(c.width!==w||c.height!==h)web.setSize(w,h,false);}else {if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;}
   if(!span)span=framing(size,w,h,pitch,yaw);
   const cam=cameraFor(size,w,h,yaw,pitch,zoom,span);
   if(web)web.render(scene,cam);
   else if(ctx)ctx.putImageData(new ImageData(pixels(object,cam,w,h),w,h),0,0);
   const floor=new T.Vector3(0,-size.y/2,0).project(cam);
   shadow.style.top=(1-floor.y)*50+'%';shadow.style.width=Math.min(87,Math.max(14,100*zoom*(.83*size.x+.33*size.z)*h/w/span))+'%';
   if(rotating&&!drag)invalidate();
 }
 function invalidate(){if(!req&&active)req=requestAnimationFrame(draw);}
 function rotate(value){
   rotating=value;last=0;
   host.querySelector('[data-robot="spin"]').setAttribute('aria-pressed',value);
   host.querySelector('.spin-text').textContent=value?'Pause':'Auto rotate';
   invalidate();
 }
 new ResizeObserver(()=>{span=0;invalidate();}).observe(c);
 const pointers=new Map();let pinch=0;
 const dist=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
 c.onpointerdown=e=>{
   c.setPointerCapture(e.pointerId);rotate(false);drag={x:e.clientX,y:e.clientY};pointers.set(e.pointerId,drag);if(pointers.size===2)pinch=dist();
 };
 c.onpointermove=e=>{
   if(!pointers.has(e.pointerId))return;
   const np={x:e.clientX,y:e.clientY};pointers.set(e.pointerId,np);
   if(pointers.size===2){const cur=dist();zoom=clamp(zoom*cur/Math.max(pinch,1),.64,2.8);pinch=cur;}
   else{yaw-=(np.x-drag.x)*.011;pitch=clamp(pitch+(np.y-drag.y)*.008,-.65,1.1);}
   drag=np;invalidate();
 };
 c.onlostpointercapture=c.onpointercancel=c.onpointerup=e=>{pointers.delete(e.pointerId);drag=[...pointers.values()][0]||null;invalidate();};
 function magnify(f){zoom=clamp(zoom*f,.64,2.8);invalidate();}
 c.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0012));},{passive:false});
 c.onkeydown=e=>{if(e.key==='ArrowLeft')yaw+=.25;else if(e.key==='ArrowRight')yaw-=.25;else if(e.key==='ArrowUp')pitch=clamp(pitch+.15,-.65,1.1);else if(e.key==='ArrowDown')pitch=clamp(pitch-.15,-.65,1.1);else if(e.key==='Home')home();else if(e.key==='+')magnify(1.25);else if(e.key==='-')magnify(.8);else return;e.preventDefault();rotate(false);invalidate();};
 return {
  async show(r){
   active=true;
   const signature=JSON.stringify([r.id,r.paint,r.trim,r.head,r.hands,r.vision,r.tool,r.base,r.pose,r.ears,r.tail,r.screen,r.antenna,r.body,r.prompt]);
   const n=++token;
   clearTimeout(delay);
   loading.textContent='';
   if(hash===signature&&object){invalidate();return;}
   delay=setTimeout(()=>{if(n===token)loading.textContent='Preparing 3D preview…';},180);
   try{
     const mesh=await makeMesh({...r});
     if(n!==token||!active)return;
     const out=frame(mesh);
     if(object)scene.remove(object);
     object=out.wrapper;size=out.size;
     object.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
     scene.add(object);
     const d=Math.max(size.x,size.y,size.z);
     Object.assign(key.shadow.camera,{left:-d,right:d,top:d,bottom:-d,near:.01,far:40});key.shadow.normalBias=.002*d;key.shadow.camera.updateProjectionMatrix();
     if(keyId!==r.id||r.pose!==JSON.parse(hash||'[]')[8]){keyId=r.id;home();}
     span=0;hash=signature;
     loading.textContent='';clearTimeout(delay);c.setAttribute('aria-label',r.name+' 3D preview. Drag or use arrow keys to rotate and plus or minus to zoom.');
     c.style.visibility='';shadow.hidden=false;
     draw();
   }catch(error){if(n===token){clearTimeout(delay);c.style.visibility='hidden';shadow.hidden=true;loading.textContent='This model couldn’t be displayed. Choose another model or a self-contained GLB.';hash='';console.warn(error.message);}}
  },
  pause(){active=false;++token;rotate(false);clearTimeout(delay);},
  action(key){if(key==='spin')rotate(!rotating);else if(key==='reset-view'){rotate(false);home();}else if(key==='magnify')magnify(1.22);else if(key==='shrink')magnify(.82);}
 };
}
