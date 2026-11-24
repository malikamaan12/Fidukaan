export function inspectTriangles(v) {
  if (!v.length||v.length%9||v.length>1800000) throw Error('mesh');
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<v.length;i++) {
    const n=v[i],axis=i%3;if(!Number.isFinite(n)||Math.abs(n)>1e8) throw Error('mesh');
    min[axis]=Math.min(min[axis],n);max[axis]=Math.max(max[axis],n);
  }
  const size=max.map((n,i)=>n-min[i]),extent=Math.max(...size);
  if(!extent) throw Error('mesh');
  const precision=1/(extent*1e-7),keys=new Map(),edges=new Float64Array(v.length/3),stride=v.length/3+1;
  function vertex(i) {
    const key=[0,1,2].map(a=>Math.round((v[i+a]-min[a])*precision)).join(',');
    let id=keys.get(key);if(id===undefined){id=keys.size;keys.set(key,id);}return id;
  }
  let usedEdges=0;
  function edge(a,b) {
    const key=Math.min(a,b)*stride+Math.max(a,b);
    edges[usedEdges++]=key*2+(a<b?1:0);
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
  // Sort packed edge IDs and direction bits in bounded storage for browser and Worker validation.
  const packed=edges.subarray(0,usedEdges);packed.sort();
  for(let i=0;i<packed.length;){
    const first=i,key=Math.floor(packed[i]/2);let forward=0;
    do{forward+=packed[i]%2;i++;}while(i<packed.length&&Math.floor(packed[i]/2)===key);
    const count=i-first;
    if(count===1)boundary++;else if(count!==2)nonManifold++;else if(forward!==1)winding++;
  }
  return {size,area,volume:Math.abs(signed),triangles:v.length/9,boundary,nonManifold,winding,degenerate};
}
