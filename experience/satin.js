// Product modelling vocabulary. +Z faces the shopper. All dimensions are display units.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const pi=Math.PI, turn=2*pi, half=pi/2;
export const {sin,cos,sqrt,abs}=Math;
export const ivory='#f4e6cd',sage='#87946b',rose='#df9993',black='#262429',ink='#141316',stone='#c5a584',blue='#163ba5',white='#fff8e8',red='#a12320';
export const metal=(color,metalness=.74,roughness=.3)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
export const gold=metal('#e1b775'),chrome=metal('#d4dae0'),steel=metal('#65646a');
export const both=f=>[-1,1].forEach(f);
export const repeat=(n,f)=>{for(let j=0;j<n;j++)f(j,j*turn/n)};
export const vec=p=>new T.Vector3(...p);
export function place(g,node,p=[0,0,0],rz=0,rx=0,ry=0){
  node.position.set(...p);
  node.rotation.set(rx,ry,rz,'YXZ');
  g.add(node);
  return node;
}
export const group=(g,...args)=>place(g,new T.Group(),...args);
export function part(g,c,geometry,...args){
  const mat=c?.isMaterial?c:new T.MeshStandardMaterial({color:c,roughness:.44,side:T.DoubleSide});
  return place(g,new T.Mesh(geometry,mat),...args);
}
export const box=(g,c,p,w,h,d,r=.034,...rot)=>part(g,c,r?new RoundedBoxGeometry(w,h,d,3,Math.min(w/2,h/2,d/2,r)):new T.BoxGeometry(w,h,d),p,...rot);
export function ball(g,c,p,x,y=x,z=x,...rot){
  const fine=Math.max(x,y,z)>.15;
  const b=part(g,c,new T.SphereGeometry(1,fine?44:22,fine?28:14),p,...rot);
  b.scale.set(x,y,z);return b;
}
export function cyl(g,c,p,r,h,rt=r,n=56,...rot){
  return part(g,c,new T.CylinderGeometry(rt,r,h,n),p,...rot);
}
export function disk(g,c,p,r,d,segments=72){
  return cyl(g,c,p,r,d,r,segments,0,half);
}
export function ring(g,c,p,r,t,rx=0,ry=0){
  return part(g,c,new T.TorusGeometry(r,t,14,r>.2?92:36),p,0,rx,ry);
}
export function rod(g,c,a,b,r,s=r,n=18){
  const l=vec(a),h=vec(b),m=cyl(g,c,l.clone().lerp(h,.5).toArray(),r,l.distanceTo(h),s,n);
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),h.sub(l).normalize());return m;
}
export function pipe(g,c,points,r,cap=true,n=32){
  const path=new T.CatmullRomCurve3(points.map(vec));
  if(cap)for(const p of [points[0],points.at(-1)])ball(g,c,p,r);
  return part(g,c,new T.TubeGeometry(path,n,r,14));
}
export function path(points){
  const a=new T.Shape();
  a.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)a.lineTo(...points[i]);
  a.closePath();return a;
}
export function rect(w,h,r=.04,x=0,y=0){
  const s=new T.Shape(),a=w/2,b=h/2;
  r=Math.min(a,b,r);
  s.moveTo(x+a-r,y+b);s.lineTo(x-a+r,y+b);s.quadraticCurveTo(x-a,y+b,x-a,y+b-r);
  s.lineTo(x-a,y-b+r);s.quadraticCurveTo(x-a,y-b,x-a+r,y-b);
  s.lineTo(x+a-r,y-b);s.quadraticCurveTo(x+a,y-b,x+a,y-b+r);
  s.lineTo(x+a,y+b-r);s.quadraticCurveTo(x+a,y+b,x+a-r,y+b);
  return s;
}
export function circle(r,x=0,y=0){
  const p=new T.Shape();p.absarc(x,y,r,0,turn,false);return p;
}
export function cut(g,c,p,s,d,bevel=.007,...rot){
  const shape=Array.isArray(s)?path(s):s;
  const m=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:12});
  return part(g,c,m.translate(0,0,-d/2),p,...rot);
}
export function rim(g,c,p,w,h,r,thick,depth,rx=0){
  const s=rect(w,h,r);
  s.holes.push(rect(w-2*thick,h-2*thick,Math.max(.01,r-thick)));
  return cut(g,c,p,s,depth,.006,0,rx);
}
export function tray(g,c,p,w,d,h,r=.09,t=.04){
  const q=group(g,p);
  cut(q,c,[0,t/2,0],rect(w,d,r),t,.007,0,-half);
  rim(q,c,[0,h/2,0],w,d,r,t,h,-half);
  return q;
}
export function fabric(g,c,sample,n=96,m=40){
  const v=[],idx=[];
  for(let i=0;i<=m;i++)for(let j=0;j<n;j++){
    v.push(...sample(turn*j/n,i/m));
    if(i===m)continue;
    const a=i*n+j,b=i*n+(j+1)%n;
    idx.push(a,a+n,b,b,a+n,b+n);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();
  return part(g,c,geo);
}
export function cup(g,c,p,h,profile,t=.04,n=112){
  const body=group(g,p);
  const xyz=(a,b,k)=>{const r=profile(a,b)-k;return [r*cos(a),h*b,r*sin(a)]};
  fabric(body,c,(a,b)=>xyz(a,b,0),n);
  fabric(body,c,(a,b)=>xyz(a,1-b,t),n,26);
  fabric(body,c,(a,b)=>{const v=xyz(a,1,t*(1-cos(pi*b))/2);v[1]+=sin(pi*b)*t*.38;return v},n,8);
  fabric(body,c,(a,b)=>{const r=profile(a,0)*b;return [r*cos(a),0,r*sin(a)]},n,2);
  return body;
}
// Batch repeated details by finish to keep the mobile viewer responsive.
export function batch(g){
  const sets=new Map();
  g.updateMatrixWorld(true);
  g.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material,key=[m.color.getHex(),m.roughness,m.metalness,m.emissive.getHex(),m.emissiveIntensity].join('/');
    if(!sets.has(key))sets.set(key,[]);
    sets.get(key).push(o);
  });
  for(const items of sets.values()){
    if(items.length<3)continue;
    const geo=items.map(it=>{
      const mesh=it.geometry.index?it.geometry.toNonIndexed():it.geometry;
      mesh.applyMatrix4(it.matrixWorld);
      mesh.deleteAttribute('uv');
      it.removeFromParent();it.geometry.dispose();
      return mesh;
    });
    part(g,items[0].material,mergeGeometries(geo));
  }
}
