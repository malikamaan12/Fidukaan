import { qrPatch } from './print-qr-art.js';
import { ShapeUtils, Vector2 } from 'three';
import { printFace, reliefPlanes } from '../lib/print-faces.js';
import { faceLayout } from '../lib/print-logo.js';

function insideRing(ring,p){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
function regionsTouch(a,b){
  const bounds=ring=>ring.reduce((box,p)=>[Math.min(box[0],p.x),Math.min(box[1],p.y),Math.max(box[2],p.x),Math.max(box[3],p.y)],
    [Infinity,Infinity,-Infinity,-Infinity]);
  const disjoint=(p,q)=>p[2]<q[0]-1e-8||q[2]<p[0]-1e-8||p[3]<q[1]-1e-8||q[3]<p[1]-1e-8;
  if(disjoint(bounds(a.outer),bounds(b.outer)))return false;
  const filled=(f,p)=>insideRing(f.outer,p)&&!f.holes.some(h=>insideRing(h,p));
  if(filled(a,b.outer[0])||filled(b,a.outer[0]))return true;
  const turn=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  const sameSide=(x,y)=>(x>1e-8&&y>1e-8)||(x< -1e-8&&y< -1e-8);
  function edges(f){
    return [f.outer,...f.holes].flatMap(ring=>ring.map((p,i)=>{
      const q=ring[(i+1)%ring.length];return {p,q,box:bounds([p,q])};
    }));
  }
  const other=edges(b);
  for(const {p,q,box} of edges(a))for(const {p:r,q:t,box:second} of other){
    if(!disjoint(box,second)&&!sameSide(turn(p,q,r),turn(p,q,t))&&!sameSide(turn(r,t,p),turn(r,t,q)))return true;
  }
  return false;
}

// All meshes here use right-handed printer coordinates with Z pointing up.
export function designTriangles(s,profile,logoOutline,backProfiles={}) {
  const vertices=[],pt=(v,z)=>[v[0],v[1],z];
  function triangle(a,b,c){vertices.push(...a,...b,...c);}
  function band(a,b) {
    for (let i=0;i<a.length;i++) {
      const j=(i+1)%a.length;
      triangle(a[i],a[j],b[j]);triangle(a[i],b[j],b[i]);
    }
  }
  if (s.kind==='organiser') {
    const steps=120,levels=18;
    function ring(z,inside) {
      const t=z/s.depth,angle=s.twist*Math.PI/180*t;
      return Array.from({length:steps},(_,i)=>{
        const a=2*Math.PI*i/steps;
        const ripple=s.flutes?(.5+.5*Math.cos(s.flutes*(a-angle)))*.10:0;
        const r=s.width*.5*(.83+.17*t)*(1-ripple)-(inside?s.wall:0);
        return [r*Math.cos(a),r*Math.sin(a),z];
      });
    }
    let outer=ring(0,false),inner=ring(s.wall,true);
    for(let i=0;i<steps;i++){
      const j=(i+1)%steps;
      triangle([0,0,0],outer[j],outer[i]);triangle([0,0,s.wall],inner[i],inner[j]);
    }
    for(let k=1;k<=levels;k++){
      const up=ring(s.depth*k/levels,false),down=ring(s.wall+(s.depth-s.wall)*k/levels,true);
      band(outer,up);band(down,inner);outer=up;inner=down;
    }
    band(outer,inner);
    // Keep the requested outer diameter exact when twist places a flute between axis extrema.
    let x=0,y=0;
    for(let i=0;i<vertices.length;i+=3){x=Math.max(x,Math.abs(vertices[i]));y=Math.max(y,Math.abs(vertices[i+1]));}
    for(let i=0;i<vertices.length;i+=3){vertices[i]*=s.width/(2*x);vertices[i+1]*=s.width/(2*y);}
  } else {
    function contour(points,ccw) {
      const ring=points.map(p=>new Vector2(...p));
      if ((ShapeUtils.area(ring)>0)!==ccw) ring.reverse();
      return ring;
    }
    function cap(outer,holes,z,up) {
      const rings=[outer,...holes],flat=rings.flat(),length=flat.length;
      const edgeKey=(a,b)=>Math.min(a,b)*length+Math.max(a,b);
      const normal=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
      const faces=ShapeUtils.triangulateShape(outer,holes).filter(([a,b,c])=>Math.abs(normal(flat[a],flat[b],flat[c]))>1e-12);
      // Earcut can bridge aligned islands with one long edge. Match every original
      // boundary segment so the vertical relief and the cap share actual STL edges.
      const counts=new Map(),expected=new Set(),splits=new Map();let offset=0;
      for(const ring of rings){
        for(let i=0;i<ring.length;i++)expected.add(edgeKey(offset+i,offset+(i+1)%ring.length));
        offset+=ring.length;
      }
      for(const face of faces)for(let i=0;i<3;i++){
        const key=edgeKey(face[i],face[(i+1)%3]);counts.set(key,(counts.get(key)||0)+1);
      }
      for(const [key,count] of counts){
        if(count!==1||expected.has(key))continue;
        const a=Math.floor(key/length),b=key%length,p=flat[a],q=flat[b],dx=q.x-p.x,dy=q.y-p.y,len=dx*dx+dy*dy,inside=[];
        for(let i=0;i<length;i++){
          const v=flat[i],t=((v.x-p.x)*dx+(v.y-p.y)*dy)/len;
          if(t>1e-8&&t<1-1e-8&&Math.abs(normal(p,q,v))<1e-8*Math.sqrt(len))inside.push([t,i]);
        }
        if(inside.length)splits.set(key,inside.sort((a,b)=>a[0]-b[0]).map(v=>v[1]));
      }
      function face(p,q,r){
        if((normal(p,q,r)>0)===up)triangle([p.x,p.y,z],[q.x,q.y,z],[r.x,r.y,z]);
        else triangle([p.x,p.y,z],[r.x,r.y,z],[q.x,q.y,z]);
      }
      for(const f of faces){
        const border=[];
        for(let i=0;i<3;i++){
          const a=f[i],b=f[(i+1)%3],intermediate=splits.get(edgeKey(a,b));border.push(flat[a]);
          if(intermediate)for(const j of (a<b?intermediate:[...intermediate].reverse()))border.push(flat[j]);
        }
        if(border.length===3){face(...border);continue;}
        const centre=new Vector2().add(flat[f[0]]).add(flat[f[1]]).add(flat[f[2]]).multiplyScalar(1/3);
        for(let i=0;i<border.length;i++)face(centre,border[i],border[(i+1)%border.length]);
      }
    }
    function wall(ring,z1,z2){const p=ring.map(v=>[v.x,v.y]);band(p.map(v=>pt(v,z1)),p.map(v=>pt(v,z2)));}
    const w=s.width/2,h=s.depth/2,r=Math.min(h*.56,8);
    const points=[];
    for (const [cx,cy,start] of [[w-r,h-r,0],[-w+r,h-r,90],[-w+r,-h+r,180],[w-r,-h+r,270]]) {
      for(let k=0;k<=8;k++) {
        const a=(start+k*90/8)*Math.PI/180;points.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);
      }
    }
    const base=contour(points,true),holes=[];
    if (s.kind==='keytag') holes.push(contour(Array.from({length:40},(_,i)=>{
      const a=i*Math.PI/20;return [-w+4+s.hole/2+Math.cos(a)*s.hole/2,Math.sin(a)*s.hole/2];
    }),false));
    function makeFace(side,textProfile,logoProfile){
      const face=printFace(s,side),layout=faceLayout(face,textProfile),levels=reliefPlanes(s,side);
      const up=side==='front',direction=up?1:-1,features=[];
      function add(outline,x,y,sx,sy,end){
        // A half-turn around the tag's long axis preserves reading direction and the ring end.
        for(const region of outline.polygons){
          const [outer,...inner]=region.map((ring,i)=>contour(ring.map(([px,py])=>[x+px*sx,direction*(y+py*sy)]),i===0));
          features.push({outer,holes:inner,end});
        }
      }
      if(textProfile&&layout.text){
        const {x,y,scale}=layout.text;
        add(textProfile,x,y,scale,scale,levels.text);
      }
      if(layout.logo){
        if(!logoProfile)throw Error('logoImage');
        const {x,y,width,height}=layout.logo;
        add(logoProfile,x,y,width/logoProfile.width,height/logoProfile.height,levels.logo);
      }
      let qr=null;
      if(layout.qr){
        const box=layout.qr,{x,y,width}=box,r=width/2;
        const rim=contour([[x-r,direction*(y-r)],[x+r,direction*(y-r)],[x+r,direction*(y+r)],[x-r,direction*(y+r)]],false);
        qr={rim,draw:()=>qrPatch(face,box,levels.base,side,triangle)};
      }
      return {up,base:levels.base,features,qr};
    }
    function drawFace(face){
      const background={ring:base,holes:[...holes]},counters=face.features.flatMap(f=>f.holes.map(hole=>({
        ring:hole.slice().reverse(),holes:[],area:Math.abs(ShapeUtils.area(hole))
      }))).sort((a,b)=>a.area-b.area);
      if(face.qr){background.holes.push(face.qr.rim);face.qr.draw();}
      for(const f of face.features){
        const surrounding=counters.find(c=>insideRing(c.ring,f.outer[0]))||background;
        surrounding.holes.push(f.outer.slice().reverse());
        const z1=face.up?face.base:f.end,z2=face.up?f.end:face.base;
        wall(f.outer,z1,z2);for(const hole of f.holes)wall(hole,z1,z2);
        cap(f.outer,f.holes,f.end,face.up);
      }
      for(const gap of [background,...counters])cap(gap.ring,gap.holes,face.base,face.up);
    }
    const front=makeFace('front',profile,logoOutline);
    const back=s.kind==='keytag'?makeFace('back',backProfiles.text,backProfiles.logo):{up:false,base:0,features:[]};
    // Only cuts whose actual footprints meet can break through the tag.
    for(const a of front.features)for(const b of back.features){
      if(a.end<=b.end+1e-8&&regionsTouch(a,b))throw Error('opposingCuts');
    }
    wall(base,back.base,front.base);for(const ring of holes)wall(ring,back.base,front.base);
    drawFace(back);drawFace(front);
  }
  return new Float32Array(vertices);
}

export function inspectTriangles(v) {
  if (!v.length||v.length%9||v.length>1800000) throw Error('mesh');
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<v.length;i++) {
    const n=v[i],axis=i%3;if(!Number.isFinite(n)||Math.abs(n)>1e8) throw Error('mesh');
    min[axis]=Math.min(min[axis],n);max[axis]=Math.max(max[axis],n);
  }
  const size=max.map((n,i)=>n-min[i]),extent=Math.max(...size);
  if(!extent) throw Error('mesh');
  const precision=1/(extent*1e-7),keys=new Map(),edges=new Map(),stride=v.length/3+1;
  function vertex(i) {
    const key=[0,1,2].map(a=>Math.round((v[i+a]-min[a])*precision)).join(',');
    let id=keys.get(key);if(id===undefined){id=keys.size;keys.set(key,id);}return id;
  }
  function edge(a,b) {
    const key=Math.min(a,b)*stride+Math.max(a,b);
    const e=edges.get(key);if(e){e.count++;e.sign+=a<b?1:-1;}else edges.set(key,{count:1,sign:a<b?1:-1});
  }
  let area=0,signed=0,degenerate=0;
  for(let i=0;i<v.length;i+=9){
    const ax=v[i]-min[0],ay=v[i+1]-min[1],az=v[i+2]-min[2];
    const dx=v[i+3]-v[i],dy=v[i+4]-v[i+1],dz=v[i+5]-v[i+2];
    const ex=v[i+6]-v[i],ey=v[i+7]-v[i+1],ez=v[i+8]-v[i+2];
    const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex;
    const cross=Math.hypot(nx,ny,nz),a=vertex(i),b=vertex(i+3),c=vertex(i+6);
    if(!cross||a===b||b===c||c===a){degenerate++;continue;}
    edge(a,b);edge(b,c);edge(c,a);
    area+=cross/2;signed+=(ax*nx+ay*ny+az*nz)/6;
  }
  let boundary=0,nonManifold=0,winding=0;
  for(const e of edges.values()){
    if(e.count===1)boundary++;else if(e.count!==2)nonManifold++;else if(e.sign)winding++;
  }
  return {size,area,volume:Math.abs(signed),triangles:v.length/9,boundary,nonManifold,winding,degenerate};
}
export function preparePrintVertices(vertices,axis,factor) {
  const out=new Float32Array(vertices.length),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<out.length;i+=3) {
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
    const p=axis==='x'?[-z,y,x]:axis==='y'?[x,-z,y]:axis==='flip'?[x,-y,-z]:[x,y,z];
    for(let a=0;a<3;a++){out[i+a]=p[a]*factor;lo[a]=Math.min(lo[a],out[i+a]);hi[a]=Math.max(hi[a],out[i+a]);}
  }
  const cx=(lo[0]+hi[0])/2,cy=(lo[1]+hi[1])/2;
  for(let i=0;i<out.length;i+=3){out[i]-=cx;out[i+1]-=cy;out[i+2]-=lo[2];}
  return out;
}
export function binarySTL(v) {
  const buffer=new ArrayBuffer(84+v.length/9*50),data=new DataView(buffer);
  data.setUint32(80,v.length/9,true);
  for(let i=0,p=84;i<v.length;i+=9,p+=50){
    const a=v[i+3]-v[i],b=v[i+4]-v[i+1],c=v[i+5]-v[i+2],d=v[i+6]-v[i],e=v[i+7]-v[i+1],f=v[i+8]-v[i+2];
    const nx=b*f-c*e,ny=c*d-a*f,nz=a*e-b*d,len=Math.hypot(nx,ny,nz)||1;
    data.setFloat32(p,nx/len,true);data.setFloat32(p+4,ny/len,true);data.setFloat32(p+8,nz/len,true);
    for(let k=0;k<9;k++)data.setFloat32(p+12+k*4,v[i+k],true);
  }
  return buffer;
}
export function crossSection(v,height) {
  const result=[];
  for(let i=0;i<v.length;i+=9){
    const hits=[];
    for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]) {
      const za=v[a+2],zb=v[b+2];
      if((za<=height)===(zb<=height))continue;
      const t=(height-za)/(zb-za);hits.push(v[a]+(v[b]-v[a])*t,v[a+1]+(v[b+1]-v[a+1])*t);
    }
    if(hits.length===4)result.push(...hits);
  }
  return result;
}
