import { printFace, reliefPlanes } from './print-faces.js';
import { faceLayout } from './print-logo.js';

export function qrPanel(shape,side){
  if(shape?.kind!=='keytag')return null;
  const face=printFace(shape,side);
  if(!face.qr)return null;
  const box=faceLayout(face).qr,levels=reliefPlanes(shape,side);
  return {box,sign:side==='back'?-1:1,base:levels.base,end:levels.qr,url:face.qr.url};
}
// Source STL coordinates are in mm, including when the customer rotates or scales the view.
export function qrTriangle(v,i,p){
  if(!p)return 0;
  const {box,sign,base,end}=p,half=box.width/2;
  const x=(v[i]+v[i+3]+v[i+6])/3,y=(v[i+1]+v[i+4]+v[i+7])*sign/3;
  if(Math.abs(x-box.x)>half+.00001||Math.abs(y-box.y)>half+.00001)return 0;
  const z0=v[i+2],z1=v[i+5],z2=v[i+8],at=z=>Math.abs(z0-z)<.00002&&Math.abs(z1-z)<.00002&&Math.abs(z2-z)<.00002;
  const facing=sign*((v[i+3]-v[i])*(v[i+7]-v[i+1])-(v[i+4]-v[i+1])*(v[i+6]-v[i]));
  if(at(end)&&facing>0)return 3;
  if(at(base)&&facing>0)return 2;
  const low=Math.min(base,end)-.00002,high=Math.max(base,end)+.00002;
  return [z0,z1,z2].every(z=>z>=low&&z<=high)&&Math.abs(facing)<.000001?4:0;
}
// Orthographic raster of the actual relief caps. The scanner never receives an encoded reference bitmap.
export function qrRaster(points,panel,scale,pixelsPerMM=12){
  const {box,sign}=panel;
  const width=Math.max(16,Math.min(40*pixelsPerMM,Math.round(box.width*scale/100*pixelsPerMM)));
  const data=new Uint8ClampedArray(width*width*4).fill(255),px=width/box.width;
  const left=box.x-box.width/2,top=box.y+box.width/2;
  const edge=(ax,ay,bx,by,x,y)=>(bx-ax)*(y-ay)-(by-ay)*(x-ax);
  for(let i=0;i<points.length;i+=9){
    if(qrTriangle(points,i,panel)!==3)continue;
    const ax=(points[i]-left)*px,ay=(top-sign*points[i+1])*px;
    const bx=(points[i+3]-left)*px,by=(top-sign*points[i+4])*px;
    const cx=(points[i+6]-left)*px,cy=(top-sign*points[i+7])*px;
    const orient=Math.sign(edge(ax,ay,bx,by,cx,cy));
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(width-1,Math.floor(Math.max(ay,by,cy)-.5));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const u=x+.5,v=y+.5;
      if(orient*edge(ax,ay,bx,by,u,v)<-1e-7||orient*edge(bx,by,cx,cy,u,v)<-1e-7||orient*edge(cx,cy,ax,ay,u,v)<-1e-7)continue;
      const k=(y*width+x)*4;data[k]=data[k+1]=data[k+2]=20;
    }
  }
  return {data,width};
}
export async function scanQrFace(points,shape,side,scale,material){
  const panel=qrPanel(shape,side);
  if(!panel)return {reason:'missing'};
  const {default:decode}=await import('jsqr');
  const read=image=>decode(image.data,image.width,image.width,{inversionAttempts:'dontInvert'});
  let pixels=qrRaster(points,panel,scale),found=read(pixels);
  // Resample the same relief at a second distance if finder detection misses on a pixel boundary.
  if(!found){pixels=qrRaster(points,panel,scale,15);found=read(pixels);}
  if(!found||found.data!==panel.url)return {pixels,reason:'unreadable'};
  // Sample production limits per module. A physical proof still depends on the chosen process.
  const pitch=panel.box.width*scale/100/(17+4*found.version+8);
  if(pitch<(material==='resin'?.25:.40))return {pixels,reason:'small',pitch};
  return {pixels,url:found.data,pitch};
}
export function sourceStlVertices(buffer){
  if(buffer.byteLength<84)return null;
  const view=new DataView(buffer),count=view.getUint32(80,true);
  if(!count||count>200000||buffer.byteLength!==84+50*count)return null;
  const points=new Float32Array(count*9);
  for(let i=0;i<count;i++)for(let k=0;k<9;k++){
    const v=view.getFloat32(96+i*50+k*4,true);
    if(!Number.isFinite(v))return null;
    points[i*9+k]=v;
  }
  return points;
}

