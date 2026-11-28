import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chainTriangleLimit,readNecklaceChainMesh} from '../lib/necklace-chain-file.js';

function glb(doc,data) {
  const json=Buffer.from(JSON.stringify({...doc,asset:{version:'2.0'},buffers:[{byteLength:data.length}]}));
  const padded=n=>Math.ceil(n/4)*4,first=padded(json.length),second=padded(data.length);
  const bytes=Buffer.alloc(28+first+second);
  bytes.write('glTF');bytes.writeUInt32LE(2,4);bytes.writeUInt32LE(bytes.length,8);
  bytes.writeUInt32LE(first,12);bytes.write('JSON',16);bytes.fill(32,20,20+first);json.copy(bytes,20);
  bytes.writeUInt32LE(second,20+first);bytes.write('BIN\0',24+first);data.copy(bytes,28+first);
  return bytes;
}
const read=readNecklaceChainMesh;
test('GLB, ASCII STL, and binary STL preserve the same geometry',()=>{
  const get=name=>readFileSync(new URL('./fixtures/tetrahedron.'+name,import.meta.url));
  const reference=read(get('glb')),ascii=read(get('stl')),binary=Buffer.alloc(84+reference.triangles*50);
  binary.write('solid header can be binary');binary.writeUInt32LE(reference.triangles,80);
  for(let t=0;t<reference.triangles;t++)for(let i=0;i<9;i++)binary.writeFloatLE(reference.positions[9*t+i],96+t*50+i*4);
  const third=read(binary);
  assert.equal(reference.triangles,4);
  for(const stl of [ascii,third]){
    assert.equal(stl.format,'stl');assert.deepEqual(stl.positions,reference.positions);assert.deepEqual(stl.normals,reference.normals);
  }
});

test('interleaved, indexed attributes follow the scene hierarchy and reflect normals and winding',()=>{
  const bytes=Buffer.alloc(55),vertices=[[0,0,0],[1,0,-1],[0,1,-1]];
  for(let i=0;i<3;i++){
    for(let k=0;k<3;k++)bytes.writeFloatLE(vertices[i][k],4+i*16+k*4);
    bytes.fill(73,4+i*16+12,4+i*16+15);
  }
  bytes.set([0,1,2],52);
  const doc={
    extensionsUsed:['KHR_mesh_quantization'],scenes:[{nodes:[0]},{nodes:[2]}],scene:0,
    nodes:[{translation:[10,1,2],children:[1]},{translation:[2,-1,0],scale:[-2,3,4],mesh:0},{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2}]}],
    bufferViews:[{buffer:0,byteOffset:4,byteLength:48,byteStride:16},{buffer:0,byteOffset:52,byteLength:3}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:0,byteOffset:12,componentType:5120,
      normalized:true,count:3,type:'VEC3'},{bufferView:1,componentType:5121,count:3,type:'SCALAR'}]
  };
  const output=read(glb(doc,bytes));assert.equal(output.triangles,1);
  assert.deepEqual([...output.positions],[12,0,2,12,3,-2,10,0,-2]);
  const correct=[-1/2,1/3,1/4],length=Math.hypot(...correct);
  correct.forEach((n,i)=>assert.ok(Math.abs(n/length-output.normals[i])<1e-6));
  doc.nodes[1].children=[0];assert.throws(()=>read(glb(doc,bytes)),{code:'invalid_model'});
});

test('a sparse accessor overlays its zero base; external, animated and oversized models are rejected',()=>{
  const data=Buffer.alloc(28);
  data.set([1,2]);data.writeFloatLE(1,4);data.writeFloatLE(1,20);
  const doc={nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    bufferViews:[{buffer:0,byteLength:2},{buffer:0,byteOffset:4,byteLength:24}],
    accessors:[{type:'VEC3',componentType:5126,count:3,sparse:{count:2,indices:{bufferView:0,componentType:5121},values:{bufferView:1}}}]};
  const valid=glb(doc,data);assert.deepEqual([...read(valid).positions],[0,0,0,1,0,0,0,1,0]);
  assert.throws(()=>read(valid.subarray(0,-1)),{code:'invalid_model'});
  for(const change of [{images:[{uri:'external.png'}]},{animations:[{}]},{extensionsRequired:['KHR_draco_mesh_compression']}]){
    assert.throws(()=>read(glb({...doc,...change},data)),{code:'unsupported_model'});
  }
  const count=chainTriangleLimit+1,oversized=Buffer.alloc(84+count*50);oversized.writeUInt32LE(count,80);
  assert.throws(()=>read(oversized),{code:'model_too_complex'});
});
