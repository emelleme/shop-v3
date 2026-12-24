// Orthographic software renderer for preview tiles and browsers without WebGL 2.
import * as T from './vendor/studio.mjs';
export function pixels(obj,cam,W,H){
 const rgba=new Uint8ClampedArray(W*H*4),Z=new Float32Array(W*H).fill(-Infinity);
 const mat=new T.Matrix4(),nm=new T.Matrix3(),p=new T.Vector3(),n=new T.Vector3(),rgb=new T.Color();
 const key=new T.Vector3(-.44,.75,.62).normalize(),rim=new T.Vector3(.65,.35,-.71).normalize(),half=new T.Vector3(-.21,.52,.92).normalize();
 const xf=W/(cam.right-cam.left),yf=H/(cam.top-cam.bottom);
 obj.updateMatrixWorld(true);
 obj.traverseVisible(m=>{
  if(!m.isMesh)return;
  const geom=m.geometry,pts=geom.attributes.position,norm=geom.attributes.normal,idx=geom.index?.array;
  if(!pts)return;
  mat.multiplyMatrices(cam.matrixWorldInverse,m.matrixWorld);nm.getNormalMatrix(mat);
  const a=new Float32Array(pts.count*5);
  for(let i=0;i<pts.count;i++){
    m.getVertexPosition(i,p).applyMatrix4(mat);
    if(norm)n.fromBufferAttribute(norm,i).applyNormalMatrix(nm);else n.set(0,0,1);
    const j=i*5;
    a[j]=p.x*xf+W*.5;a[j+1]=H*.5-p.y*yf;a[j+2]=p.z;
    a[j+3]=.62+.14*n.y+.34*Math.max(0,n.dot(key))+.31*Math.max(0,n.dot(rim));
    a[j+4]=Math.pow(Math.max(0,n.dot(half)),44)*.31+.25*Math.pow(1-Math.abs(n.z),4);
  }
  const ranges=Array.isArray(m.material)?geom.groups:[{start:0,count:idx?.length||pts.count}];
  for(const range of ranges){
    const surf=Array.isArray(m.material)?m.material[range.materialIndex]:m.material;
    rgb.copy(surf?.color||new T.Color('#eceee9')).convertLinearToSRGB();
    let R=rgb.r*255,G=rgb.g*255,B=rgb.b*255;
    if(surf?.name==='Display texture'){R=18;G=37;B=57;}
    const limit=range.start+range.count;
    for(let i=range.start;i<limit;i+=3){
      let ia=(idx?idx[i]:i)*5,ib=(idx?idx[i+1]:i+1)*5,ic=(idx?idx[i+2]:i+2)*5;
      let ax=a[ia],ay=a[ia+1],bx=a[ib],by=a[ib+1],cx=a[ic],cy=a[ic+1];
      const l=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),rt=Math.min(W-1,Math.floor(Math.max(ax,bx,cx))),t=Math.max(0,Math.ceil(Math.min(ay,by,cy))),bt=Math.min(H-1,Math.floor(Math.max(ay,by,cy)));
      if(l>rt||t>bt)continue;
      const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(Math.abs(det)<1e-7)continue;
      const ux=(by-cy)/det,uy=(cx-bx)/det,vx=(cy-ay)/det,vy=(ax-cx)/det;
      for(let y=t;y<=bt;y++)for(let x=l;x<=rt;x++){
        const u=ux*(x-cx)+uy*(y-cy),v=vx*(x-cx)+vy*(y-cy),w=1-u-v;
        if(u<-.00001||v<-.00001||w<-.00001)continue;
        const z=a[ia+2]*u+a[ib+2]*v+a[ic+2]*w,px=y*W+x;
        if(z<=Z[px])continue;
        Z[px]=z;
        const light=a[ia+3]*u+a[ib+3]*v+a[ic+3]*w,spec=255*(a[ia+4]*u+a[ib+4]*v+a[ic+4]*w),j=px*4;
        rgba[j]=R*light+spec;rgba[j+1]=G*light+spec;rgba[j+2]=B*light+spec;rgba[j+3]=255;
      }
    }
  }
 });
 return rgba;
}
