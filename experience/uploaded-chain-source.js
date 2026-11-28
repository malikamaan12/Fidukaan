import {Vector3} from 'three';
import {chainModelLimit,readNecklaceChainMesh} from '../lib/necklace-chain-file.js';

const TAU=2*Math.PI, stations=96;
const files=new Map(), pending=new Map(), queue=[];
let loading=0;
export function uploadedChainId(option) {
  return typeof option?.modelKey==='string' && /^[a-f0-9]{64}$/.test(option.modelKey)?option.modelKey:'';
}

async function readUpload(key) {
  const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),25_000);
  try {
    const response=await fetch('/api/catalogue/chain-asset?kind=model&id='+key,{signal:controller.signal,credentials:'same-origin'});
    if(!response.ok || Number(response.headers.get('content-length'))>chainModelLimit) throw Error('Chain model unavailable');
    const reader=response.body?.getReader();
    let bytes;
    if(reader) {
      const chunks=[];let length=0;
      try {
        for(;;) {
          const part=await reader.read();if(part.done)break;
          length+=part.value.byteLength;
          if(length>chainModelLimit){await reader.cancel();throw Error('Chain model exceeds size limit');}
          chunks.push(part.value);
        }
      } finally {reader.releaseLock();}
      bytes=new Uint8Array(length);
      let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    } else bytes=new Uint8Array(await response.arrayBuffer());
    if(!bytes.length||bytes.byteLength>chainModelLimit)throw Error('Invalid chain model size');
    return {mesh:readNecklaceChainMesh(bytes.buffer),variants:new Map()};
  } finally {clearTimeout(timeout);}
}

function drain() {
  while(loading<2 && queue.length) {
    const {key,resolve,reject}=queue.shift();loading++;
    readUpload(key).then(resolve,reject).finally(()=>{loading--;drain();});
  }
}

export async function loadUploadedChain(option) {
  const key=uploadedChainId(option);
  if(!key)throw Error('Missing chain model');
  let file=files.get(key);
  if(!file) {
    if(!pending.has(key)){
      const request=new Promise((resolve,reject)=>{queue.push({key,resolve,reject});drain();}).then(loaded=>{
        if(files.size>=3)files.delete(files.keys().next().value);
        files.set(key,loaded);return loaded;
      }).finally(()=>pending.delete(key));
      pending.set(key,request);
    }
    file=await pending.get(key);
  } else {files.delete(key);files.set(key,file);}
  const mode=option.modelMode==='repeat'?'repeat':'whole', turn=[90,180,270].includes(option.modelTurn)?option.modelTurn:0;
  const variant=mode+'-'+turn;
  if(!file.variants.has(variant)) {
    const asset=prepareUploadedChain(file.mesh,{mode,turn,key});
    if(file.variants.size>=2)file.variants.delete(file.variants.keys().next().value);
    file.variants.set(variant,asset);
  }
  return file.variants.get(variant);
}

// Fit the display plane to the smallest eigenvalue of the centered positions.
// Choose a consistent front for CAD XY, XZ and YZ planes before applying the staff quarter-turn.
function flatAxes(positions,turn) {
  const origin=new Vector3(), p=new Vector3(), count=positions.length/3, stride=Math.max(1,Math.ceil(count/12000));
  let samples=0;
  for(let i=0;i<count;i+=stride){origin.add(p.fromArray(positions,i*3));samples++;}
  origin.divideScalar(samples);
  let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0;
  for(let i=0;i<count;i+=stride) {
    const {x,y,z}=p.fromArray(positions,i*3).sub(origin);
    xx+=x*x;xy+=x*y;xz+=x*z;yy+=y*y;yz+=y*z;zz+=z*z;
  }
  const q=(xx+yy+zz)/3, ax=xx-q, ay=yy-q, az=zz-q;
  const scale=Math.sqrt((ax*ax+ay*ay+az*az+2*(xy*xy+xz*xz+yz*yz))/6);
  const det=ax*(ay*az-yz*yz)-xy*(xy*az-yz*xz)+xz*(xy*yz-ay*xz);
  const angle=Math.acos(Math.max(-1,Math.min(1,det/(2*scale**3)||0)))/3;
  const eigen=q+2*scale*Math.cos(angle+TAU/3);
  const rows=[new Vector3(xx-eigen,xy,xz),new Vector3(xy,yy-eigen,yz),new Vector3(xz,yz,zz-eigen)];
  const crosses=rows.map((row,i)=>new Vector3().crossVectors(row,rows[(i+1)%3]));
  let normal=crosses.reduce((a,b)=>a.lengthSq()>b.lengthSq()?a:b);
  if(!normal.lengthSq()||normal.length()<1e-12*q*q) normal=zz<=xx&&zz<=yy?new Vector3(0,0,1):yy<=xx?new Vector3(0,1,0):new Vector3(1,0,0);
  normal.normalize();
  const dominant=normal.toArray().reduce((a,b)=>Math.abs(a)>Math.abs(b)?a:b);
  if(dominant<0)normal.negate();
  const right=Math.abs(normal.x)<.82?new Vector3(1,0,0):new Vector3(0,0,-1);
  right.addScaledVector(normal,-right.dot(normal)).normalize().applyAxisAngle(normal,-turn*Math.PI/180);
  return {origin,right,up:new Vector3().crossVectors(normal,right),normal};
}

function bounds2D(flat) {
  let xx=0,yy=0,xy=0;
  for(let i=0;i<flat.length;i+=3){xx+=flat[i]**2;yy+=flat[i+1]**2;xy+=flat[i]*flat[i+1];}
  const angle=.5*Math.atan2(2*xy,xx-yy);
  let ax=Math.cos(angle), ay=Math.sin(angle);
  if((Math.abs(ax)>=Math.abs(ay)?ax:ay)<0){ax=-ax;ay=-ay;}
  let lo=Infinity,hi=-Infinity,left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
  for(let i=0;i<flat.length;i+=3){
    const x=flat[i],y=flat[i+1],z=flat[i+2],u=ax*x+ay*y,v=ay*x-ax*y;
    lo=Math.min(lo,u);hi=Math.max(hi,u);left=Math.min(left,v);right=Math.max(right,v);back=Math.min(back,z);front=Math.max(front,z);
  }
  const u=(lo+hi)/2,v=(left+right)/2;
  return {ax,ay,lo,hi,left,right,cx:u*ax+v*ay,cy:u*ay-v*ax,cz:(back+front)/2,width:right-left,depth:front-back};
}

function guidePath(flat,mode,b) {
  const {ax,ay,lo,hi,cx,cy}=b, low=new Float64Array(stations).fill(Infinity), high=new Float64Array(stations).fill(-Infinity);
  function angle(x,y){const a=Math.atan2(cx-x,cy-y);return a<0?a+TAU:a;}
  let interior=0;
  for(let i=0;i<flat.length;i+=3){
    const x=flat[i],y=flat[i+1],dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy);
    if(Math.hypot(2*(ax*dx+ay*dy)/(hi-lo||1),2*(ay*dx-ax*dy)/(b.width||1))<.4)interior++;
    const j=Math.min(stations-1,Math.floor(angle(x,y)/TAU*stations));
    low[j]=Math.min(low[j],r);high[j]=Math.max(high[j],r);
  }
  const filled=Array.from(low).filter(Number.isFinite).length;
  const hasInteriorOpening=filled>=16 && interior<flat.length/3*.035;
  const singleLoop=mode==='repeat' && hasInteriorOpening && filled>stations*.65 && hi-lo<b.width*4.6;
  const circular=mode==='whole' && hasInteriorOpening;
  let start=0, span=TAU, closed=false;
  const middle=new Float64Array(stations);
  if(circular) {
    let run=0,best=0,after=0;
    for(let j=0;j<stations*2;j++){
      if(Number.isFinite(low[j%stations]))run=0;
      else if(++run>best){best=run;after=(j+1)%stations;}
    }
    closed=best<=Math.max(4,2*stations/filled);
    if(!closed){
      start=after/stations*TAU;
      let first=Infinity,last=-Infinity;
      for(let i=0;i<flat.length;i+=3){const a=(angle(flat[i],flat[i+1])-start+TAU)%TAU;first=Math.min(first,a);last=Math.max(last,a);}
      start+=first;span=last-first;
    }
  } else {
    low.fill(Infinity);high.fill(-Infinity);
    for(let i=0;i<flat.length;i+=3){
      const x=flat[i],y=flat[i+1],u=(ax*x+ay*y-lo)/(hi-lo||1),v=ay*x-ax*y;
      const j=Math.max(0,Math.min(stations-1,Math.floor(u*stations)));
      low[j]=Math.min(low[j],v);high[j]=Math.max(high[j],v);
    }
  }
  for(let j=0;j<stations;j++){
    if(Number.isFinite(low[j])){middle[j]=(low[j]+high[j])/2;continue;}
    let a=j-1,d=j+1;
    while(a>j-stations&&(circular||a>=0)&&!Number.isFinite(low[(a+stations)%stations]))a--;
    while(d<j+stations&&(circular||d<stations)&&!Number.isFinite(low[d%stations]))d++;
    if(!circular){if(a<0)a=d;if(d>=stations)d=a;}
    const k=(a+stations)%stations,l=d%stations;
    const ra=(low[k]+high[k])/2,rb=(low[l]+high[l])/2;
    middle[j]=a===d?ra:ra+(rb-ra)*(j-a)/(d-a);
  }
  function at(i){return middle[circular?(i+stations)%stations:Math.max(0,Math.min(stations-1,i))];}
  function mid(t){
    const u=t*stations-.5,j=Math.floor(u),f=u-j;
    const a=(at(j-1)+2*at(j)+at(j+1))/4,b=(at(j)+2*at(j+1)+at(j+2))/4;
    return a+(b-a)*f;
  }
  const path=[];
  for(let j=0;j<=stations;j++){
    const t=j/stations;
    if(circular){
      const a=start+span*t,r=mid(((a/TAU)%1+1)%1);
      path.push([cx-Math.sin(a)*r,cy-Math.cos(a)*r]);
    }else{
      const u=lo+(hi-lo)*t,v=mode==='repeat'?(b.left+b.right)/2:mid(t);
      path.push([ax*u+ay*v,ay*u-ax*v]);
    }
  }
  const fraction=(x,y)=>circular ? ((angle(x,y)-start+TAU*2)%TAU)/span : (ax*x+ay*y-lo)/(hi-lo||1);
  return {path,closed,singleLoop,fraction};
}

export function prepareUploadedChain(mesh,{mode='whole',turn=0,key=''}={}) {
  const {right,up,normal,origin}=flatAxes(mesh.positions,turn),p=new Vector3();
  const flat=new Float32Array(mesh.positions.length), normals=mesh.normals&&new Float32Array(flat.length);
  function project(out,i){out[i]=p.dot(right);out[i+1]=p.dot(up);out[i+2]=p.dot(normal);}
  for(let i=0;i<flat.length;i+=3){
    p.fromArray(mesh.positions,i).sub(origin);project(flat,i);
    if(normals){p.fromArray(mesh.normals,i);project(normals,i);}
  }
  const bounds=bounds2D(flat),{path,closed,singleLoop,fraction}=guidePath(flat,mode,bounds),segments=[];
  let length=0;
  for(let j=0;j<stations;j++){
    const [x,y]=path[j],dx=path[j+1][0]-x,dy=path[j+1][1]-y,size=Math.hypot(dx,dy);
    segments.push({x,y,dx:dx/(size||1),dy:dy/(size||1),size,s:length}); length+=size;
  }
  if(!(length>0) || !Number.isFinite(length))throw Error('Chain model has no measurable span');
  const params=new Float32Array(flat.length),localNormals=normals&&new Float32Array(flat.length);
  let maxSide=0;
  for(let i=0;i<flat.length;i+=3){
    const x=flat[i],y=flat[i+1],phase=fraction(x,y),hint=Math.min(stations-1,Math.max(0,Math.floor(phase*stations)));
    let nearest=Infinity;
    for(let j=Math.max(0,hint-3);j<=Math.min(stations-1,hint+3);j++){
      const s=segments[j];if(!s.size)continue;
      const dx=x-s.x,dy=y-s.y,v=Math.max(0,Math.min(s.size,dx*s.dx+dy*s.dy));
      const ex=dx-v*s.dx,ey=dy-v*s.dy,d=ex*ex+ey*ey;
      if(d>=nearest)continue;
      nearest=d;params[i]=(s.s+v)/length;params[i+1]=ex*s.dy-ey*s.dx;params[i+2]=flat[i+2]-bounds.cz;
      if(normals){const nx=normals[i],ny=normals[i+1];localNormals[i]=nx*s.dy-ny*s.dx;localNormals[i+1]=nx*s.dx+ny*s.dy;localNormals[i+2]=normals[i+2];}
    }
    maxSide=Math.max(maxSide,Math.abs(params[i+1]));
  }
  return {key,mode,turn,closed,singleLoop,length,width:Math.max(maxSide*2,length*.0001),depth:bounds.depth,
    flat,params,normals,localNormals,indices:mesh.indices,variants:new Map()};
}
