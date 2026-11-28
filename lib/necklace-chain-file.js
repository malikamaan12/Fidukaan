export const chainModelLimit=8*1024*1024;
export const chainTriangleLimit=80000;
const vertexLimit=3*chainTriangleLimit;
const coordinateLimit=1e8;
const invalid=()=>{throw new ChainAssetError('invalid_model');};
const unsupported=()=>{throw new ChainAssetError('unsupported_model');};
const complex=()=>{throw new ChainAssetError('model_too_complex');};
export class ChainAssetError extends Error {
  constructor(code){super(code);this.code=code;}
}
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const coord=v=>Number.isFinite(v)&&Math.abs(v)<=coordinateLimit;
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function list(value,limit) {
  if(value===undefined)return [];
  if(!Array.isArray(value))invalid();
  if(value.length>limit)complex();
  return value;
}
function entry(values,index) {
  if(!integer(index,0,values.length-1)||!isObject(values[index]))invalid();
  return values[index];
}

// Meshes are returned as world-space, non-indexed triangles. One normal accompanies every position.
// Keep model units and axes intact so the renderer can fit any chain to the same necklace anchors.
function triangleWriter(initial) {
  let positions=new Float32Array(Math.max(1,initial)*9),normals=new Float32Array(positions.length);
  let length=0,seen=0;
  const vertices=new Float64Array(9),shading=new Float64Array(9);
  return {
    vertices,shading,
    append(useNormals) {
      if(++seen>chainTriangleLimit)complex();
      for(let i=0;i<9;i++){if(!coord(vertices[i]))invalid();vertices[i]=Math.fround(vertices[i]);}
      const ax=vertices[3]-vertices[0],ay=vertices[4]-vertices[1],az=vertices[5]-vertices[2];
      const bx=vertices[6]-vertices[0],by=vertices[7]-vertices[1],bz=vertices[8]-vertices[2];
      const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,len=Math.hypot(x,y,z);
      if(!len)return;
      if(length+9>positions.length){
        const capacity=Math.min(chainTriangleLimit*9,positions.length*2);
        const p=new Float32Array(capacity),n=new Float32Array(capacity);
        p.set(positions);n.set(normals);positions=p;normals=n;
      }
      positions.set(vertices,length);
      for(let i=0;i<9;i+=3){
        const s=useNormals?Math.hypot(shading[i],shading[i+1],shading[i+2]):0;
        if(!Number.isFinite(s))invalid();
        normals[length+i]=s?shading[i]/s:x/len;
        normals[length+i+1]=s?shading[i+1]/s:y/len;
        normals[length+i+2]=s?shading[i+2]/s:z/len;
      }
      length+=9;
    },
    finish(format){
      if(!length)invalid();
      return {positions:positions.subarray(0,length),normals:normals.subarray(0,length),format,triangles:length/9};
    }
  };
}

function binarySTL(data,count) {
  if(!count)invalid();
  if(count>chainTriangleLimit)complex();
  const mesh=triangleWriter(count);
  for(let i=0;i<count;i++){
    const base=84+50*i;
    for(let j=0;j<3;j++)if(!Number.isFinite(data.getFloat32(base+4*j,true)))invalid();
    for(let j=0;j<9;j++)mesh.vertices[j]=data.getFloat32(base+12+4*j,true);
    mesh.append(false);
  }
  return mesh.finish('stl');
}
function asciiSTL(bytes) {
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{unsupported();}
  // Names can contain spaces. Consume only the remainder of each solid/endsolid header line.
  let pos=0,solids=0;
  const token=/\s*(\S+)/y,number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const mesh=triangleWriter(64);
  function next(){token.lastIndex=pos;const match=token.exec(text);if(!match)return '';pos=token.lastIndex;return match[1];}
  function expect(word){if(next().toLowerCase()!==word)invalid();}
  function scalar(){const word=next();if(word.length>64||!number.test(word))invalid();const v=Number(word);if(!coord(v))invalid();return v;}
  function endLine(){while(pos<text.length&&text[pos]!=='\r'&&text[pos]!=='\n')pos++;}
  let keyword=next().toLowerCase();
  while(keyword==='solid'){
    if(++solids>4096)complex();
    endLine();keyword=next().toLowerCase();
    while(keyword==='facet'){
      expect('normal');for(let i=0;i<3;i++)scalar();
      expect('outer');expect('loop');
      for(let v=0;v<3;v++){expect('vertex');for(let j=0;j<3;j++)mesh.vertices[3*v+j]=scalar();}
      expect('endloop');expect('endfacet');mesh.append(false);
      keyword=next().toLowerCase();
    }
    if(keyword!=='endsolid')invalid();
    endLine();keyword=next().toLowerCase();
  }
  if(!solids)unsupported();if(keyword)invalid();
  return mesh.finish('stl');
}

const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function vector(value,count,fallback) {
  if(value===undefined)return fallback;
  if(!Array.isArray(value)||value.length!==count||!value.every(Number.isFinite))invalid();
  return value;
}
function localMatrix(node) {
  if(node.matrix!==undefined){
    if(node.translation!==undefined||node.rotation!==undefined||node.scale!==undefined)invalid();
    const m=vector(node.matrix,16);
    if(m[3]!==0||m[7]!==0||m[11]!==0||m[15]!==1)unsupported();
    return m;
  }
  const t=vector(node.translation,3,[0,0,0]),s=vector(node.scale,3,[1,1,1]),q=vector(node.rotation,4,[0,0,0,1]);
  const len=Math.hypot(...q);if(!len||Math.abs(len-1)>0.01)invalid();
  const [x,y,z,w]=q.map(v=>v/len);
  return [
    (1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0,
    2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0,
    2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0,
    t[0],t[1],t[2],1
  ];
}
function multiply(a,b) {
  const m=new Float64Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++){
    let sum=0;for(let k=0;k<4;k++)sum+=a[k*4+r]*b[c*4+k];
    if(!Number.isFinite(sum)||Math.abs(sum)>1e16)invalid();m[4*c+r]=sum;
  }
  return m;
}
function normalMatrix(m) {
  const [a,d,g,,b,e,h,,c,f,i]=m;
  const n=[e*i-f*h,f*g-d*i,d*h-e*g,c*h-b*i,a*i-c*g,b*g-a*h,b*f-c*e,c*d-a*f,a*e-b*d];
  const determinant=a*n[0]+b*n[1]+c*n[2];
  // Dividing by |det| is unnecessary before normalizing; its sign must be preserved.
  if(determinant<0)for(let k=0;k<9;k++)n[k]=-n[k];
  return {n,flip:determinant<0,valid:determinant!==0};
}

function containers(doc,bin) {
  const views=list(doc.bufferViews,16384),accessors=list(doc.accessors,16384),cache=new Map();
  const quantized=(doc.extensionsUsed||[]).includes('KHR_mesh_quantization');
  const widths={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
  const getValue=(kind,p)=>{
    switch(kind){
      case 5120:return bin.getInt8(p);
      case 5121:return bin.getUint8(p);
      case 5122:return bin.getInt16(p,true);
      case 5123:return bin.getUint16(p,true);
      case 5125:return bin.getUint32(p,true);
      default:return bin.getFloat32(p,true);
    }
  };
  function storage(index,offset,count,components,kind,packed) {
    const v=entry(views,index),width=widths[kind],element=width*components;
    const start=v.byteOffset??0,stride=v.byteStride??element;
    if(v.buffer!==0||!integer(start,0,bin.byteLength)||!integer(v.byteLength,1,bin.byteLength-start)||
      !integer(offset,0,v.byteLength)||!integer(stride,element,252)||(start+offset)%width||stride%width||
      (v.byteStride!==undefined&&(packed||stride%4))||offset+(count-1)*stride+element>v.byteLength)invalid();
    return {start:start+offset,stride};
  }
  let sparseTotal=0;
  function accessor(index,role) {
    const cacheKey=role+':'+index;
    if(cache.has(cacheKey))return cache.get(cacheKey);
    const a=entry(accessors,index),kind=a.componentType,count=a.count;
    if(!Number.isSafeInteger(count)||count<1)invalid();if(count>vertexLimit)complex();
    const indexRole=role==='index',components=indexRole?1:3,width=widths[kind];
    if(a.type!==(indexRole?'SCALAR':'VEC3')||!width)invalid();
    if(indexRole){if(![5121,5123,5125].includes(kind)||a.normalized)invalid();}
    else if(kind!==5126){
      if(!quantized||!(role==='normal'?[5120,5122]:[5120,5121,5122,5123]).includes(kind))unsupported();
      if(role==='normal'&&!a.normalized)invalid();
    }else if(a.normalized)invalid();
    const base=a.bufferView===undefined?null:storage(a.bufferView,a.byteOffset??0,count,components,kind,indexRole);
    if(!base && a.byteOffset)invalid();
    let sparseIndices=null,sparseValues;
    if(a.sparse!==undefined){
      const s=a.sparse,inds=s?.indices,vals=s?.values;
      if(!isObject(s)||!integer(s.count,1,count)||!isObject(inds)||!isObject(vals)||![5121,5123,5125].includes(inds.componentType))invalid();
      sparseTotal+=s.count;if(sparseTotal>vertexLimit*2)complex();
      const where=storage(inds.bufferView,inds.byteOffset??0,s.count,1,inds.componentType,true);
      sparseValues=storage(vals.bufferView,vals.byteOffset??0,s.count,components,kind,true);
      sparseIndices=new Uint32Array(s.count);
      for(let i=0;i<s.count;i++){
        const id=getValue(inds.componentType,where.start+i*where.stride);
        if(id>=count||(i&&id<=sparseIndices[i-1]))invalid();sparseIndices[i]=id;
      }
    }
    const divisor=a.normalized?({5120:127,5121:255,5122:32767,5123:65535})[kind]:0;
    const result={count,address(id){
      if(!integer(id,0,count-1))invalid();
      if(sparseIndices){
        let lo=0,hi=sparseIndices.length-1;
        while(lo<=hi){const mid=(hi+lo)>>>1,v=sparseIndices[mid];
          if(v<id)lo=mid+1;else if(v>id)hi=mid-1;else return sparseValues.start+mid*sparseValues.stride;}
      }
      return base?base.start+id*base.stride:-1;
    },read(addr,component=0){
      if(addr<0)return 0;
      const val=getValue(kind,addr+width*component);
      if(!Number.isFinite(val))invalid();return divisor?Math.max(-1,val/divisor):val;
    }};
    cache.set(cacheKey,result);return result;
  }
  return accessor;
}

function drawPrimitive(writer,part,world) {
  const {positions,normals,indices,count}=part,{n,flip,valid}=normalMatrix(world);
  const useNormals=Boolean(normals)&&valid;
  for(let t=0;t<count;t+=3){
    for(let k=0;k<3;k++){
      const item=t+(flip&&k?3-k:k),id=indices?indices.read(indices.address(item)):item;
      const pos=positions.address(id),x=positions.read(pos),y=positions.read(pos,1),z=positions.read(pos,2),j=k*3;
      writer.vertices[j]=world[0]*x+world[4]*y+world[8]*z+world[12];
      writer.vertices[j+1]=world[1]*x+world[5]*y+world[9]*z+world[13];
      writer.vertices[j+2]=world[2]*x+world[6]*y+world[10]*z+world[14];
      if(useNormals){
        const at=normals.address(id),u=normals.read(at),v=normals.read(at,1),w=normals.read(at,2);
        for(let r=0;r<3;r++)writer.shading[j+r]=n[r*3]*u+n[r*3+1]*v+n[r*3+2]*w;
      }
    }
    writer.append(useNormals);
  }
}
function readScene(doc,bin) {
  if(!isObject(doc)||doc.asset?.version!=='2.0'||(doc.asset.minVersion&&doc.asset.minVersion!=='2.0'))unsupported();
  const knownMaterial=e=>typeof e==='string'&&(/^KHR_materials_/.test(e)||['KHR_texture_transform','KHR_lights_punctual',
    'KHR_mesh_quantization','EXT_texture_webp','KHR_texture_basisu'].includes(e));
  const required=list(doc.extensionsRequired,128),used=list(doc.extensionsUsed,128);
  if(required.some(e=>!knownMaterial(e))||used.some(e=>['KHR_draco_mesh_compression','EXT_meshopt_compression',
    'KHR_meshopt_compression','EXT_mesh_gpu_instancing','MSFT_lod'].includes(e)))unsupported();
  if(list(doc.animations,4096).length||list(doc.skins,4096).length)unsupported();
  if(list(doc.images,4096).some(im=>!isObject(im)||(im.uri!==undefined&&
    (typeof im.uri!=='string'||!/^data:image\/(?:png|jpeg|webp|ktx2);base64,/i.test(im.uri)))))unsupported();
  const views=list(doc.bufferViews,16384);
  for(const v of views)if(!isObject(v)||v.extensions?.EXT_meshopt_compression||v.extensions?.KHR_meshopt_compression)unsupported();
  const nodes=list(doc.nodes,4096),meshes=list(doc.meshes,4096),scenes=list(doc.scenes,256);
  const read=containers(doc,bin),meshParts=new Map(),work=[],visited=new Set();
  let triangles=0;
  function parts(index) {
    if(meshParts.has(index))return meshParts.get(index);
    const mesh=entry(meshes,index);
    if(mesh.weights!==undefined)unsupported();
    const result=list(mesh.primitives,4096).map(p=>{
      if(!isObject(p)||!isObject(p.attributes))invalid();
      if((p.mode??4)!==4||p.targets!==undefined||p.extensions?.KHR_draco_mesh_compression||
        Object.keys(p.attributes).some(k=>/^(JOINTS|WEIGHTS)_/.test(k)))unsupported();
      const positions=read(p.attributes.POSITION,'position');
      const normals=p.attributes.NORMAL===undefined?null:read(p.attributes.NORMAL,'normal');
      const indices=p.indices===undefined?null:read(p.indices,'index');
      const count=indices?indices.count:positions.count;
      if(count%3||(normals&&normals.count!==positions.count))invalid();
      return {positions,normals,indices,count};
    });
    if(!result.length)invalid();meshParts.set(index,result);return result;
  }
  function visit(index,parent,depth) {
    if(depth>128)complex();
    const node=entry(nodes,index);
    if(visited.has(index))invalid();visited.add(index);
    if(node.skin!==undefined||node.weights!==undefined||node.extensions?.EXT_mesh_gpu_instancing||node.extensions?.MSFT_lod)unsupported();
    const world=multiply(parent,localMatrix(node));
    if(node.mesh!==undefined)for(const p of parts(node.mesh)){
      triangles+=p.count/3;if(triangles>chainTriangleLimit||work.length>=16384)complex();
      work.push([p,world]);
    }
    for(const child of list(node.children,4096))visit(child,world,depth+1);
  }
  if(scenes.length){
    const selected=entry(scenes,doc.scene??0);
    for(const root of list(selected.nodes,4096))visit(root,identity,0);
  }else{
    if(doc.scene!==undefined)invalid();
    const childIds=new Set();
    for(const node of nodes){
      if(!isObject(node))invalid();
      for(const child of list(node.children,4096)){entry(nodes,child);childIds.add(child);}
    }
    for(let i=0;i<nodes.length;i++)if(!childIds.has(i))visit(i,identity,0);
    if(visited.size!==nodes.length)invalid();
  }
  if(!triangles)invalid();
  const output=triangleWriter(triangles);
  for(const [p,world] of work)drawPrimitive(output,p,world);
  return output.finish('glb');
}

function glbMesh(bytes,view) {
  if(bytes.length<28||view.getUint32(4,true)!==2)unsupported();
  if(view.getUint32(8,true)!==bytes.length)invalid();
  const jsonBytes=view.getUint32(12,true);
  if(jsonBytes>1024*1024)complex();
  if(view.getUint32(16,true)!==0x4e4f534a||jsonBytes%4||20+jsonBytes>bytes.length)invalid();
  let doc;
  try{doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,20+jsonBytes)));}catch{invalid();}
  if(!isObject(doc))invalid();
  if(!Array.isArray(doc.buffers)||doc.buffers.length!==1||!isObject(doc.buffers[0])||doc.buffers[0].uri!==undefined)unsupported();
  if(20+jsonBytes+8>bytes.length)invalid();
  const start=20+jsonBytes,len=view.getUint32(start,true);
  if(view.getUint32(start+4,true)!==0x004e4942||len%4||start+8+len!==bytes.length)invalid();
  const size=doc.buffers[0].byteLength;
  if(!integer(size,1,len)||len-size>3)invalid();
  const bin=new DataView(bytes.buffer,bytes.byteOffset+start+8,size);
  return readScene(doc,bin);
}

export function readNecklaceChainMesh(buffer) {
  if(!(buffer instanceof ArrayBuffer)&&!(buffer instanceof Uint8Array))invalid();
  const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
  if(bytes.length>chainModelLimit)throw new ChainAssetError('asset_too_large');
  if(bytes.length<6)invalid();
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0)===0x676c5446)return glbMesh(bytes,view);
  if(bytes.length>=84){
    const count=view.getUint32(80,true);
    if(84+count*50===bytes.length)return binarySTL(view,count);
  }
  return asciiSTL(bytes);
}
