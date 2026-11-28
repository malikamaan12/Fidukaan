import {BufferAttribute,BufferGeometry,Vector3} from 'three';

const triangleLimit=48_000, sampleCount=256;

// Vertex clustering collapses small faces with their neighbours. It retains closed surfaces and
// ornaments much better than dropping every nth triangle from a detailed CAD export.
function cluster(source,limit) {
  const {flat,params,normals,localNormals,indices}=source, size=flat.length/3;
  const count=(indices?.length??size)/3;
  if(count<=limit)return source;
  const bucket=2**Math.floor(Math.log2(limit));
  if(source.variants.has(bucket))return source.variants.get(bucket);
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<flat.length;i++) {const j=i%3;min[j]=Math.min(min[j],flat[i]);max[j]=Math.max(max[j],flat[i]);}
  const extent=Math.max(...max.map((n,i)=>n-min[i]));
  let grid=Math.min(384,Math.max(8,Math.ceil(Math.sqrt(bucket)*1.7)));
  for(;;) {
    const keys=new Map(), remap=new Uint32Array(size), counts=[],pos=[],coordinates=[],ns=[],local=[];
    const step=grid/extent, stride=grid+2;
    for(let i=0;i<size;i++){
      const j=i*3,x=Math.floor((flat[j]-min[0])*step),y=Math.floor((flat[j+1]-min[1])*step),z=Math.floor((flat[j+2]-min[2])*step);
      const cell=(x*stride+y)*stride+z;
      const key=source.closed?cell*2+Number(params[j]>.5):cell;
      let k=keys.get(key);
      if(k===undefined){
        k=counts.length;keys.set(key,k);counts.push(0);pos.push(0,0,0);coordinates.push(0,0,0);
        if(normals){ns.push(0,0,0);local.push(0,0,0);}
      }
      remap[i]=k;counts[k]++;
      for(let a=0;a<3;a++){
        const n=k*3+a;pos[n]+=flat[j+a];coordinates[n]+=params[j+a];
        if(normals){ns[n]+=normals[j+a];local[n]+=localNormals[j+a];}
      }
    }
    const faces=[];
    for(let i=0;i<count*3;i+=3){
      const a=remap[indices?indices[i]:i],b=remap[indices?indices[i+1]:i+1],c=remap[indices?indices[i+2]:i+2];
      if(a!==b&&a!==c&&b!==c)faces.push(a,b,c);
    }
    if(faces.length && faces.length<=limit*3){
      for(let i=0;i<pos.length;i++){pos[i]/=counts[Math.floor(i/3)];coordinates[i]/=counts[Math.floor(i/3)];}
      let out={flat:Float32Array.from(pos),params:Float32Array.from(coordinates),indices:Uint32Array.from(faces),
        normals:normals&&Float32Array.from(ns),localNormals:normals&&Float32Array.from(local)};
      if(counts.length>faces.length)out=compact(out,out.indices);
      if(source.variants.size>=3)source.variants.delete(source.variants.keys().next().value);
      source.variants.set(bucket,out);return out;
    }
    if(grid<=1 || !faces.length){
      // Keep representative original triangles if a pathological coincident mesh cannot collapse spatially.
      const n=Math.min(limit,count),sample=new Uint32Array(n*3);
      for(let i=0;i<n;i++){
        const from=Math.floor(i*count/n)*3;
        for(let a=0;a<3;a++)sample[i*3+a]=indices?indices[from+a]:from+a;
      }
      return compact(source,sample);
    }
    grid=Math.max(1,Math.min(grid-1,Math.floor(grid*Math.max(.45,Math.min(.82,Math.sqrt(bucket/(faces.length/3)))))));
  }
}

function compact(source,indices) {
  const remap=new Map(), chosen=[];
  for(let i=0;i<indices.length;i++){
    const old=indices[i];if(!remap.has(old)){remap.set(old,chosen.length);chosen.push(old);}
    indices[i]=remap.get(old);
  }
  function select(values){
    if(!values)return null;
    const out=new Float32Array(chosen.length*3);
    chosen.forEach((k,i)=>{for(let a=0;a<3;a++)out[i*3+a]=values[k*3+a];});
    return out;
  }
  return {flat:select(source.flat),params:select(source.params),normals:select(source.normals),localNormals:select(source.localNormals),indices};
}

export function uploadedThumbnailGeometry(source) {
  const mesh=cluster(source,12_000),geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(mesh.flat,3));
  if(mesh.indices)geometry.setIndex(new BufferAttribute(mesh.indices,1));
  if(mesh.normals){geometry.setAttribute('normal',new BufferAttribute(mesh.normals.slice(),3));geometry.normalizeNormals();}
  else geometry.computeVertexNormals();
  geometry.computeBoundingBox();return geometry;
}

function drapeFrames(curve,surface) {
  const points=[],frames=[];
  for(let j=0;j<=sampleCount;j++)points.push(curve.getPointAt(j/sampleCount,new Vector3()));
  for(let j=0;j<=sampleCount;j++){
    const t=new Vector3().subVectors(points[Math.min(sampleCount,j+1)],points[Math.max(0,j-1)]).normalize();
    const p=points[j],outside=surface==='neck'?new Vector3(p.x,0,p.z):new Vector3(0,0,1);
    const side=new Vector3().crossVectors(t,outside);
    if(side.lengthSq()<1e-12)side.crossVectors(t,Math.abs(t.y)<.8?new Vector3(0,1,0):new Vector3(1,0,0));
    side.normalize();frames.push({p,t,side,depth:new Vector3().crossVectors(side,t).normalize()});
  }
  return frames;
}

function terminalVertices(mesh,closed) {
  const p=mesh.params,ix=mesh.indices, size=ix?.length??p.length/3;
  let first=-1,last=-1;
  const distance=i=>p[i+1]**2+p[i+2]**2;
  for(let i=0;i<size;i+=3) {
    const a=(ix?ix[i]:i)*3,b=(ix?ix[i+1]:i+1)*3,c=(ix?ix[i+2]:i+2)*3;
    if(closed && Math.max(p[a],p[b],p[c])-Math.min(p[a],p[b],p[c])>.5)continue;
    for(const k of [a,b,c]){
      if(first<0 || p[k]<p[first] || (p[k]===p[first]&&distance(k)<distance(first)))first=k;
      if(last<0 || p[k]>p[last] || (p[k]===p[last]&&distance(k)<distance(last)))last=k;
    }
  }
  if(first<0||p[first]===p[last])throw Error('Chain model has no separated attachment points');
  return {first,last,start:p[first],span:p[last]-p[first]};
}

export function makeUploadedChainGeometry(curve,source,{surface='neck',gapCm=0,gapStart=1,displayScale=1}={}) {
  const arc=curve.getLength(),available=arc-gapCm, repeat=source.mode==='repeat';
  // STL has no unit metadata. A repeated sample is scaled to a 2.2 mm necklace width.
  // Miniature insert previews pass the scale of their display drape relative to the worn chain.
  const repeatScale=Math.min(.22*displayScale/source.width,.52*displayScale/(source.depth||1e-20));
  const pitch=Math.max(.16,Math.min(5,source.length*repeatScale/displayScale*.94))*displayScale;
  const copies=repeat?Math.max(1,Math.min(176,Math.round(available/pitch))):1;
  const cross=repeat?repeatScale:Math.min(available/source.length,2.2*displayScale/source.width,1.4*displayScale/(source.depth||1e-20));
  const mesh=cluster(source,Math.floor(triangleLimit/copies));
  const ends=terminalVertices(mesh,source.closed);
  // Register the actual retained mesh after detail reduction. A strand of separate links
  // can end on either side of the inferred guide's seam, away from its mathematical tips.
  const reach=Math.min(.10,Math.max(.008,source.width*cross*2/available));
  function influence(distance){const k=Math.max(0,1-distance/reach);return k*k*(3-2*k);}
  const perCopy=mesh.params.length/3, vertices=perCopy*copies, indexLength=mesh.indices?.length??perCopy;
  const positions=new Float32Array(vertices*3),normals=mesh.localNormals&&new Float32Array(vertices*3);
  const parameters=new Float32Array(vertices),indices=new Uint32Array(copies*indexLength);
  const frames=drapeFrames(curve,surface),hinge=gapStart*arc/available;
  let written=0;
  const pos=new Vector3(),tangent=new Vector3(),side=new Vector3(),depth=new Vector3(),n=new Vector3();
  for(let copy=0;copy<copies;copy++){
    const overlap=repeat?(source.singleLoop ? .12 : .025):0,from=copy-(copy>0?overlap/2:0),to=copy+1+(copy<copies-1?overlap/2:0);
    const roll=source.singleLoop&&copy%2?1.08:0,cos=Math.cos(roll),sin=Math.sin(roll);
    for(let j=0;j<perCopy;j++){
      const i=j*3,out=copy*perCopy+j;
      const local=Math.max(0,Math.min(1,(mesh.params[i]-ends.start)/ends.span));
      const u=(from+(to-from)*local)/copies;parameters[out]=u;
      const t=Math.min(1,Math.max(0,(u*available+(gapCm>0&&u>=hinge?gapCm:0))/arc));
      const station=t*sampleCount,lo=Math.floor(station),hi=Math.min(sampleCount,lo+1),v=station-lo,a=frames[lo],b=frames[hi];
      pos.lerpVectors(a.p,b.p,v);side.lerpVectors(a.side,b.side,v);depth.lerpVectors(a.depth,b.depth,v);
      const left=influence(u),right=influence(1-u);
      const w=mesh.params[i+1]-left*mesh.params[ends.first+1]-right*mesh.params[ends.last+1];
      const h=mesh.params[i+2]-left*mesh.params[ends.first+2]-right*mesh.params[ends.last+2];
      pos.addScaledVector(side,(cos*w-sin*h)*cross).addScaledVector(depth,(sin*w+cos*h)*cross).toArray(positions,out*3);
      if(normals){
        tangent.lerpVectors(a.t,b.t,v);
        const nx=mesh.localNormals[i],nz=mesh.localNormals[i+2];
        n.copy(side).multiplyScalar(cos*nx-sin*nz).addScaledVector(tangent,mesh.localNormals[i+1]).addScaledVector(depth,sin*nx+cos*nz).normalize().toArray(normals,out*3);
      }
    }
    for(let j=0;j<indexLength;j+=3){
      const base=copy*perCopy,a=base+(mesh.indices?mesh.indices[j]:j),b=base+(mesh.indices?mesh.indices[j+1]:j+1),c=base+(mesh.indices?mesh.indices[j+2]:j+2);
      const lo=Math.min(parameters[a],parameters[b],parameters[c]),hi=Math.max(parameters[a],parameters[b],parameters[c]);
      if((source.closed&&hi-lo>.5) || (gapCm>0&&lo<hinge&&hi>=hinge))continue;
      indices[written++]=a;indices[written++]=b;indices[written++]=c;
    }
  }
  if(!written)throw Error('Chain model has no visible faces');
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(positions,3));geometry.setIndex(new BufferAttribute(indices.subarray(0,written),1));
  if(normals)geometry.setAttribute('normal',new BufferAttribute(normals,3));else geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData.uploadedChain={key:source.key,mode:source.mode,turn:source.turn,copies};
  return geometry;
}
