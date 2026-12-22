// Optional offline turntables. Supply FFMPEG and a SKU. No runtime dependencies.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import sharp from 'sharp';
import * as T from 'three';
import {buildPiece} from '../experience/print-models.js';

const sku=process.argv[2],sample=process.argv.includes('--sample');
const dst=sample?'outputs/turn':'public/site/shop-media/turn';
await mkdir(dst,{recursive:true});
const width=sample?540:1440,N=width*width;
const group=buildPiece(sku),size=new T.Box3().setFromObject(group).getSize(new T.Vector3());
const isLamp=sku.includes('falcon'),isCharm=sku.includes('fox'),isDragon=sku.includes('dragon');
const warm=sku.includes('led-shell')||isLamp;
const chars=[],lights=[];
const span=Math.max(size.y,Math.hypot(size.x,size.z)*.8);
group.traverse(o=>{
  if(o.isLight)lights.push({position:o.getWorldPosition(new T.Vector3()),intensity:o.intensity});
  if(!o.isMesh)return;
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld),m=o.material;
  const a=m.flatShading&&g.index?g.toNonIndexed():g;
  if(m.flatShading)a.computeVertexNormals();
  const p=a.attributes.position,n=a.attributes.normal,c=a.attributes.color;
  const v=new Float32Array(p.count*6);
  const mat=m.color,emit=m.emissive||mat,energy=m.emissiveIntensity??1;
  const col=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const j=i*3;
    col[j]=mat.r*(c?c.getX(i):1);
    col[j+1]=mat.g*(c?c.getY(i):1);
    col[j+2]=mat.b*(c?c.getZ(i):1);
  }
  chars.push({pos:p.array,n:n.array,v,indices:a.index?.array||Uint32Array.from({length:p.count},(_,j)=>j),col,
    emit:[emit.r*energy,emit.g*energy,emit.b*energy],metal:m.metalness||0});
});
const z=new Float32Array(N),linear=new Float32Array(3*N),pixels=new Uint8Array(N*3);
const gamma=Float32Array.from({length:16384},(_,i)=>{const x=i/4096;return Math.min(255,255*Math.pow((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),1/2.2));});
const palette=x=>gamma[Math.min(16383,Math.max(0,x*4096|0))];
function frame(t){
  const angle=(isDragon?.91:isLamp?.84:.36)+Math.PI*2*t;
  const tilt=(isLamp?.25:isCharm?.14:.27)+.11*Math.sin(2*Math.PI*t);
  const ca=Math.cos(angle),sa=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt);
  const scale=(isLamp?.636:.742)*width/span,mid=width*.5;
  z.fill(-9999);
  for(const {pos:p,n,v,indices,col,metal,emit} of chars){
    for(let i=0,k=0;i<p.length;i+=3,k+=6){
      const depth=p[i]*sa+p[i+2]*ca;
      const nz=n[i]*sa+n[i+2]*ca;
      v[k]=mid+scale*(p[i]*ca-p[i+2]*sa);v[k+1]=width*.478-scale*(ct*p[i+1]-st*depth);v[k+2]=(ct*depth+st*p[i+1])*scale;
      v[k+3]=ca*n[i]-sa*n[i+2];v[k+4]=ct*n[i+1]-st*nz;v[k+5]=ct*nz+st*n[i+1];
    }
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*6,b=indices[i+1]*6,c=indices[i+2]*6;
      const x=v[a],y=v[a+1],dx=v[b]-x,dy=v[b+1]-y,ex=v[c]-x,ey=v[c+1]-y;
      const det=dx*ey-dy*ex;if(Math.abs(det)<.000001)continue;
      const left=Math.max(0,Math.ceil(Math.min(x,x+dx,x+ex))),right=Math.min(width-1,Math.floor(Math.max(x,x+dx,x+ex)));
      const low=Math.max(0,Math.ceil(Math.min(y,y+dy,y+ey))),high=Math.min(width-1,Math.floor(Math.max(y,y+dy,y+ey)));
      for(let r=low;r<=high;r++)for(let j=left;j<=right;j++){
        const u=((j-x)*ey-(r-y)*ex)/det,l=(dx*(r-y)-dy*(j-x))/det,m=1-u-l;
        if(u<0||l<0||m<0)continue;
        const h=r*width+j,d=v[a+2]*m+v[b+2]*u+v[c+2]*l;if(d<z[h])continue;
        z[h]=d;
        let nx=m*v[a+3]+u*v[b+3]+l*v[c+3],ny=m*v[a+4]+u*v[b+4]+l*v[c+4],nz=m*v[a+5]+u*v[b+5]+l*v[c+5];
        const len=(nz<0?-1:1)/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-9);
        nx*=len;ny*=len;nz*=len;
        const diffuse=Math.max(0,-.61*nx+.66*ny+.44*nz);
        const rim=Math.max(0,.86*nx+.44*ny-.25*nz);
        const key=Math.pow(Math.max(0,-.36*nx+.41*ny+.837*nz),29)*(.086+.5*metal);
        const spec=key+Math.pow(rim,4)*(.2+.53*metal)+.064*Math.pow(1-nz,4);
        const ambient=(warm?.205:.36)+.152*ny+.78*diffuse+.39*rim;
        let glow=0;
        for(const light of lights){
          const q=light.position,px=m*p[a/2]+u*p[b/2]+l*p[c/2]-q.x,py=m*p[a/2+1]+u*p[b/2+1]+l*p[c/2+1]-q.y,pz=m*p[a/2+2]+u*p[b/2+2]+l*p[c/2+2]-q.z;
          glow+=.215*light.intensity/(.092+px*px+py*py+pz*pz);
        }
        for(let k=0;k<3;k++){
          const albedo=m*col[a/2+k]+u*col[b/2+k]+l*col[c/2+k];
          linear[3*h+k]=albedo*(ambient*(1-k*.027)+glow*(k===0?1:k===1?.445:.085))+spec+emit[k];
        }
      }
    }
  }
  // Short-range screen-space ambient occlusion and an elliptical studio contact shadow.
  const floor=width*.478+scale*size.y*.5*ct,radius=scale*Math.max(size.x,size.z)*.5;
  const offsets=[.006,.018,.045].flatMap(r=>Array.from({length:8},(_,i)=>Math.round(width*r*Math.cos(i*Math.PI/4))+width*Math.round(width*r*Math.sin(i*Math.PI/4))));
  for(let r=0;r<width;r++)for(let j=0;j<width;j++){
    const h=r*width+j,i=h*3,xx=(j-mid)/width,yy=(r-mid)/width;
    if(z[h]<-9000){
      const shade=(isLamp||isCharm)?0:Math.exp(-((r-floor)**2/(radius*radius*.068)+(j-mid)**2/(radius*radius*1.24)))*.26;
      const amb=1-.5*(xx*xx+yy*yy)-.07*xx;
      const f=warm?(.72*amb+.24*Math.exp(-8*xx*xx-6*yy*yy)-shade):(.958+.058*amb-shade);
      pixels[i]=(warm?75:243)*f;pixels[i+1]=(warm?58:241)*f;pixels[i+2]=(warm?47:237)*f;
    }else{
      let occlusion=0;
      for(let k=0;k<24;k++){
        const d=(z[h+offsets[k]]-z[h])/width;
        if(d>.001&&d<.135)occlusion+=Math.min(1,(d-.001)/(k<8?.01:k<16?.028:.06))*(1-d/.135);
      }
      const exposure=(warm?.93:1.06)*(1-.036*occlusion);
      for(let k=0;k<3;k++)pixels[i+k]=palette(linear[i+k]*exposure);
    }
  }
  return pixels;
}
if(sample){
  await sharp(frame(0),{raw:{width,height:width,channels:3}}).webp({quality:96}).toFile(dst+'/'+sku+'.webp');
}else{
  const ff=spawn(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-y','-f','rawvideo','-s',width+'x'+width,'-pix_fmt','rgb24','-r','30','-i','pipe:0',
    '-vf','scale=1080:1080:flags=lanczos:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-c:v','libx264','-threads','3','-preset','fast','-crf','16','-movflags','+faststart','-an',dst+'/'+sku+'.mp4'],{stdio:['pipe','ignore','inherit']});
  const exit=once(ff,'exit');
  for(let i=0;i<240;i++){
    const rgb=frame(i/240);
    if(i===0||i===47)await sharp(rgb,{raw:{width,height:width,channels:3}}).webp({quality:93}).toFile(dst+'/'+sku+(i?'-side':'')+'.webp');
    if(!ff.stdin.write(Buffer.from(rgb)))await once(ff.stdin,'drain');
  }
  ff.stdin.end();if((await exit)[0]!==0)throw Error('Encode failed');
}
