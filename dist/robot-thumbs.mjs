// Build thumbnails one at a time off the UI thread. No external model requests.
import {GLTFLoader} from './vendor/studio.mjs';
import {frame,framing,cameraFor} from './shapes.mjs';
import {pixels} from './raster.mjs';

async function thumbnail(file){
 const source=await new GLTFLoader().parseAsync(await file.arrayBuffer(),'');
 const obj=source.scene;
 obj.updateMatrixWorld(true);
 obj.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();o.computeBoundingBox();o.computeBoundingSphere();}});
 const {wrapper,size}=frame(obj);
 const w=240,h=220,tilt=.14,yaw=.53;
 const camera=cameraFor(size,w,h,yaw,tilt,1,framing(size,w,h,tilt,yaw));
 const c=new OffscreenCanvas(w,h);
 c.getContext('2d').putImageData(new ImageData(pixels(wrapper,camera,w,h),w,h),0,0);
 return c.convertToBlob();
}
self.onmessage=async e=>{
 const {id,file}=e.data;
 try{self.postMessage({id,image:await thumbnail(file)});}
 catch{self.postMessage({id});}
};
