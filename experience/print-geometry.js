import { ShapeUtils, Vector2 } from 'three';

// All meshes here use right-handed printer coordinates with Z pointing up.
export function designTriangles(s,profile) {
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
      // Earcut may omit collinear boundary vertices. Retain them on adjacent caps too.
      const rings=[outer,...holes],flat=rings.flat(),indices=ShapeUtils.triangulateShape(outer,holes);
      for(const [a,b,c] of indices) {
        const p=flat[a],q=flat[b],r=flat[c];
        const positive=(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)>0;
        if (positive===up) triangle([p.x,p.y,z],[q.x,q.y,z],[r.x,r.y,z]);
        else triangle([p.x,p.y,z],[r.x,r.y,z],[q.x,q.y,z]);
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
    const margin=s.kind==='keytag'?s.hole+7:0;
    if (s.kind==='keytag') holes.push(contour(Array.from({length:40},(_,i)=>{
      const a=i*Math.PI/20;return [-w+4+s.hole/2+Math.cos(a)*s.hole/2,Math.sin(a)*s.hole/2];
    }),false));
    const letters=profile?.polygons?.map(region=>{
      const factor=Math.min((s.width-margin-8)/profile.width,(s.depth-8)/profile.height);
      return region.map((ring,i)=>contour(ring.map(([x,y])=>[x*factor+margin/2,y*factor]),i===0));
    })||[];
    cap(base,holes,0,false);wall(base,0,s.wall);
    for (const ring of holes) wall(ring,0,s.wall);
    cap(base,[...holes,...letters.map(r=>r[0].slice().reverse())],s.wall,true);
    const end=s.wall+(s.lettering==='engraved'?-s.relief:s.relief);
    for (const [outer,...counters] of letters) {
      wall(outer,s.wall,end);for(const c of counters){wall(c,s.wall,end);cap(c.slice().reverse(),[],s.wall,true);}
      cap(outer,counters,end,true);
    }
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
