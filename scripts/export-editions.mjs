// Flatten the interactive pieces into linear-colour triangles for offline rendering.
import {globSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import * as T from 'three';
import {editions} from '../lib/print-editions.js';
import {builders,buildPiece} from '../experience/print-models.js';
import {decodeSurface} from '../experience/product-surface.js';
const root='outputs/meshes/';
mkdirSync(root,{recursive:true});
if(process.argv.includes('--references')){
  const refs=editions.map(sku=>{
    const paths=globSync('public/site/shop-media/edition-*/'+sku+'.webp');
    if(paths.length!==1)throw Error('Check input photo for '+sku);
    return {sku,image:paths[0].slice('public'.length).replaceAll('\\','/'),authored:Object.hasOwn(builders,sku)};
  });
  writeFileSync('outputs/reconstruct-refs.json',JSON.stringify(refs,null,2));
  process.exit(0);
}
const ids=process.argv.slice(2).map(Number);
if(ids.some(id=>!Number.isInteger(id)||!editions[id]))throw Error('Pass numeric edition IDs');
for(const [id,sku] of editions.entries()){
  if(ids.length&&!ids.includes(id))continue;
  const model=builders[sku]?buildPiece(sku):
    await decodeSurface(Uint8Array.from(readFileSync('public/site/shop-media/models/'+sku+'.bin')).buffer,sku);
  const box=new T.Box3().setFromObject(model,true);
  const extent=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
  const scale=2/Math.max(...extent.toArray());
  const vertices=[],parts=[],lights=[];
  const matrix=new T.Matrix4().makeScale(scale,scale,scale).multiply(new T.Matrix4().makeTranslation(...center.multiplyScalar(-1).toArray()));
  const pos=new T.Vector3(),normal=new T.Vector3();
  let radius=0;
  model.traverse(o=>{
    if(o.isPointLight) lights.push([...o.getWorldPosition(new T.Vector3()).applyMatrix4(matrix).toArray(),o.intensity*scale*scale]);
    if(!o.isMesh)return;
    const clone=o.geometry.clone().applyMatrix4(matrix.clone().multiply(o.matrixWorld));
    const g=clone.index?clone.toNonIndexed():clone;
    const ranges=Array.isArray(o.material)?g.groups:[{start:0,count:g.attributes.position.count}];
    for(const {start,count,materialIndex} of ranges){
      const mat=Array.isArray(o.material)?o.material[materialIndex]:o.material;
      if(mat.flatShading)g.computeVertexNormals();
      const {position,normal:n,color}=g.attributes;
      const rgb=mat.color.toArray(),emit=(mat.emissive||mat.color).toArray().map(v=>v*(mat.emissiveIntensity??1));
      const buf=new Float32Array(14*count);
      for(let i=start,k=0;i<start+count;i++){
        pos.fromBufferAttribute(position,i);normal.fromBufferAttribute(n,i);
        radius=Math.max(radius,Math.hypot(pos.x,pos.z));
        for(const a of [pos,normal]){buf[k++]=a.x;buf[k++]=a.y;buf[k++]=a.z;}
        for(let j=0;j<3;j++)buf[k++]=rgb[j]*(color?color.getComponent(i,j):1);
        for(let j=0;j<3;j++)buf[k++]=emit[j];
        buf[k++]=mat.roughness??.4;buf[k++]=mat.metalness??0;
      }
      parts.push([count,rgb,emit,mat.roughness??.4,mat.metalness??0,!!color]);
      vertices.push(Buffer.from(buf.buffer));
    }
  });
  const [w,h,d]=extent.multiplyScalar(scale).toArray();
  const tilt=model.userData.camera?.elevation??(h<.5?.98:h<.93?.67:h<1.38?.48:d<.48?.13:.26);
  const angle=model.userData.camera?.azimuth??(sku.includes('falcon')?.83:d<.45?.22:.34);
  writeFileSync(root+id+'.bin',Buffer.concat(vertices));
  writeFileSync(root+id+'.json',JSON.stringify({id,sku,parts,lights,size:[w,h,d],radius,angle,tilt}));
  console.log(id,sku,parts.length,Math.round(vertices.reduce((n,b)=>n+b.length,0)/168));
}
