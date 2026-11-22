import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LoadingManager, Vector3 } from 'three';
import { inspectTriangles } from './print-geometry.js';

function geometryOnlyGLB(bytes) {
  const view=new DataView(bytes);
  if(bytes.byteLength<28||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||
    view.getUint32(8,true)!==bytes.byteLength||view.getUint32(16,true)!==0x4e4f534a) throw Error('mesh');
  const jsonEnd=20+view.getUint32(12,true),blob=new Uint8Array(bytes);
  if(jsonEnd+8>bytes.byteLength||view.getUint32(jsonEnd+4,true)!==0x004e4942)throw Error('embedded');
  const doc=JSON.parse(new TextDecoder().decode(blob.subarray(20,jsonEnd)));
  if(doc.buffers?.length!==1||doc.buffers[0].uri||doc.images?.some(i=>i.uri&&!i.uri.startsWith('data:')))throw Error('embedded');
  if(doc.extensionsRequired?.length||doc.skins?.length||doc.nodes?.some(n=>n.extensions?.EXT_mesh_gpu_instancing))throw Error('unsupported');
  let count=0;
  for(const mesh of doc.meshes||[])for(const prim of mesh.primitives){
    if((prim.mode??4)!==4||prim.targets?.length||prim.extensions)throw Error('unsupported');
    const n=doc.accessors?.[prim.indices??prim.attributes.POSITION]?.count;
    if(!Number.isInteger(n)||n<3||n%3)throw Error('mesh');
    count+=n/3;
    if(count>200000)throw Error('complex');
    prim.attributes={POSITION:prim.attributes.POSITION};delete prim.material;
  }
  if(!count||doc.accessors?.some(a=>!Number.isInteger(a.count)||a.count>600000||a.count<0||a.sparse))throw Error('unsupported');
  delete doc.images;delete doc.textures;delete doc.materials;delete doc.animations;
  const json=new TextEncoder().encode(JSON.stringify(doc)),len=Math.ceil(json.length/4)*4;
  const rebuilt=new Uint8Array(20+len+blob.length-jsonEnd),header=new DataView(rebuilt.buffer);
  rebuilt.set(blob.subarray(0,20));header.setUint32(8,rebuilt.length,true);header.setUint32(12,len,true);
  rebuilt.fill(32,20,20+len);rebuilt.set(json,20);rebuilt.set(blob.subarray(jsonEnd),20+len);return rebuilt.buffer;
}
export async function readPrintFile(name,bytes) {
  if(!bytes.byteLength||bytes.byteLength>10000000)throw Error('size');
  let verts;
  if(/\.stl$/i.test(name)){
    const header=new DataView(bytes),count=bytes.byteLength>=84?header.getUint32(80,true):0;
    if(84+count*50!==bytes.byteLength&&!/^\s*solid/i.test(new TextDecoder().decode(bytes.slice(0,80))))throw Error('mesh');
    const geometry=new STLLoader().parse(bytes);verts=geometry.getAttribute('position').array;geometry.dispose();
  }else{
    const glb=/\.glb$/i.test(name);let root;
    if(glb){
      const manager=new LoadingManager();manager.setURLModifier(()=>{throw Error('embedded');});
      root=(await new GLTFLoader(manager).parseAsync(geometryOnlyGLB(bytes),'')).scene;
    }else if(/\.obj$/i.test(name)){
      const source=new TextDecoder().decode(bytes);
      let triangles=0;
      for(const match of source.matchAll(/^\s*f[ \t]+([^\r\n#]+)/gm)){
        triangles+=Math.max(0,match[1].trim().split(/\s+/).length-2);if(triangles>200000)throw Error('complex');
      }
      if(!triangles)throw Error('mesh');
      root=new OBJLoader().parse(source);
    }else throw Error('type');
    root.updateMatrixWorld(true);
    const meshes=[];let length=0;
    root.traverse(n=>{
      if(!n.isMesh)return;
      const pos=n.geometry.getAttribute('position'),indices=n.geometry.index,count=indices?.count??pos.count;
      if(!count||count%3||length+count>600000)throw Error('complex');
      meshes.push([n,pos,indices,count]);length+=count;
    });
    verts=new Float32Array(length*3);const point=new Vector3();let i=0;
    for(const [node,pos,indices,count] of meshes) {
      const reflected=node.matrixWorld.determinant()<0;
      for(let j=0;j<count;j++){
        const k=reflected?(j%3===1?j+1:j%3===2?j-1:j):j;
        point.fromBufferAttribute(pos,indices?indices.getX(k):k).applyMatrix4(node.matrixWorld);
        verts[i++]=point.x;verts[i++]=glb?-point.z:point.y;verts[i++]=glb?point.y:point.z;
      }
      node.geometry.dispose();
    }
  }
  return {vertices:verts,mesh:inspectTriangles(verts)};
}
