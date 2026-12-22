import * as T from 'three';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {editions} from '../lib/print-editions.js';
import {buildPiece,builders} from './print-models.js';

// DKN1 stores a reference camera plus two meshoptimizer streams. RGB is sRGB,
// positions are signed 16-bit, and normals are recalculated in object space.
export async function decodeSurface(buffer,sku){
  const head=new DataView(buffer);
  const size=head.getUint32(4,true),count=head.getUint32(8,true),bytes=head.getUint32(12,true);
  const azimuth=head.getFloat32(16,true),elevation=head.getFloat32(20,true);
  if(head.getUint32(0)!==0x444b4e31||!size||size>100000||!count||count>500000||count%3||
    !bytes||bytes+24>=buffer.byteLength||!Number.isFinite(azimuth+elevation))throw Error('Invalid surface');
  await MeshoptDecoder.ready;
  const vertices=new Uint8Array(size*12),indices=new Uint32Array(count);
  MeshoptDecoder.decodeVertexBuffer(vertices,size,12,new Uint8Array(buffer,24,bytes));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer),count,4,new Uint8Array(buffer,24+bytes));
  const xyz=new Int16Array(vertices.buffer);
  const pos=new Float32Array(3*size),pigment=new Float32Array(3*size);
  const rgb=new T.Color();
  const orb=sku==='reader-orb-led-shell';
  for(let j=0;j<size;j++){
    const offset=12*j+6;
    for(let k=0;k<3;k++)pos[3*j+k]=xyz[6*j+k]/16380;
    rgb.setRGB(vertices[offset]/255,vertices[offset+1]/255,vertices[offset+2]/255,T.SRGBColorSpace).toArray(pigment,3*j);
  }
  if(indices.some(index=>index>=size))throw Error('Invalid triangle');
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('color',new T.BufferAttribute(pigment,3));
  geo.setIndex(new T.BufferAttribute(indices,1));
  geo.computeVertexNormals();
  const item=new T.Mesh(geo,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.438,metalness:/dragon|turbo/.test(sku)?.15:.012
  }));
  item.castShadow=true;
  item.receiveShadow=true;
  const group=new T.Group();
  group.add(item);
  if(orb){
    const cap=[],body=[];
    for(let j=0;j<count;j+=3){
      const tri=indices.subarray(j,j+3);
      const height=tri.reduce((s,k)=>s+pos[k*3+1],0)/3;
      (height>.33?cap:body).push(...tri);
    }
    geo.setIndex([...body,...cap]);
    geo.addGroup(0,body.length,0);
    geo.addGroup(body.length,cap.length,1);
    const shade=item.material.clone();
    shade.emissive.setRGB(1.44,.87,.268);
    item.material=[item.material,shade];
  }
  if(orb||sku==='orbit-lattice-led-shell'){
    const source=new T.PointLight('#ffb45b',orb?.62:1.58,3);
    source.position.set(0,orb?.228:-.254,orb?.139:0);
    group.add(source);
  }
  group.userData.camera={azimuth,elevation};
  group.position.sub(new T.Box3().setFromObject(group).getCenter(new T.Vector3()));
  return group;
}

export async function loadPiece(sku,signal){
  if(!editions.includes(sku))throw Error('Unknown product');
  if(Object.hasOwn(builders,sku))return buildPiece(sku);
  const response=await fetch('./shop-media/models/'+sku+'.bin',{signal});
  if(!response.ok)throw Error('Surface unavailable');
  return decodeSurface(await response.arrayBuffer(),sku);
}
