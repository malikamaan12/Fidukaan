import assert from 'node:assert/strict';
import test from 'node:test';
import {LineCurve3,MeshPhysicalMaterial,TorusGeometry,Vector3} from 'three';
import {prepareUploadedChain} from '../experience/uploaded-chain-source.js';
import {makeUploadedChainGeometry,uploadedThumbnailGeometry} from '../experience/uploaded-chain-geometry.js';
import {makeNecklace,setNecklaceLength,usePhotoChain,disposeNecklace} from '../experience/necklace-model.js';

const style='custom', key='c'.repeat(64);
const name={width:2,height:.8,baseline:0,polygons:[[[[-1,-.4],[1,-.4],[1,.4],[-1,.4]]]]};
function donor({opening=0,detailed=false,tilted=false}={}) {
  const mesh=new TorusGeometry(2,.04,detailed?50:8,detailed?600:96,Math.PI*2-opening);
  mesh.rotateZ(-Math.PI/2+opening/2);mesh.scale(.74,1,1);
  if(tilted){mesh.rotateX(.71);mesh.rotateY(-.27);mesh.translate(14,-21,9);}
  const data={positions:mesh.attributes.position.array,normals:mesh.attributes.normal.array,indices:mesh.index.array};
  mesh.dispose();return data;
}
function nearest(geometry,point){
  const p=new Vector3(),pos=geometry.attributes.position,indices=geometry.index?.array;let distance=Infinity;
  for(let i=0;i<(indices?.length??pos.count);i++)distance=Math.min(distance,p.fromBufferAttribute(pos,indices?indices[i]:i).distanceTo(point));
  return distance;
}
function checkFinite(geometry) {
  assert.ok(geometry.attributes.position.array.every(Number.isFinite));
  assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
}

test('whole open and closed, tilted donor chains register to both ends of an independent fitting curve',()=>{
  const left=new Vector3(-2,1,1),right=new Vector3(2,0,1),curve=new LineCurve3(left,right);
  for(const opening of [0,.73]){
    const asset=prepareUploadedChain(donor({opening,tilted:true}),{mode:'whole',turn:180,key});
    assert.equal(asset.closed,opening===0);
    assert.ok(asset.length>7 && asset.length<13);
    const result=makeUploadedChainGeometry(curve,asset,{surface:'flat'});
    checkFinite(result);
    assert.equal(result.userData.uploadedChain.copies,1);
    assert.ok(nearest(result,left)<.09 && nearest(result,right)<.09);
    if(!opening)assert.ok(result.index.count<asset.indices.length,'The pendant opening cuts triangles across the donor seam.');
    result.dispose();
  }
});

test('the retained surface of the first and last interlocking rings reaches each real pendant eyelet',()=>{
  const vertices=[],normals=[];
  for(let i=0;i<42;i++){
    const a=.31+(Math.PI*2-.62)*i/41,dx=-1.52*Math.cos(a),dy=1.95*Math.sin(a);
    const ring=new TorusGeometry(1,.18,6,18);
    ring.scale(.068,.162,.11);ring.rotateY(i%2?1.02:-.25);ring.rotateZ(Math.atan2(-dx,dy));
    ring.translate(-1.52*Math.sin(a),-1.95*Math.cos(a),0);
    const triangles=ring.toNonIndexed();
    vertices.push(...triangles.attributes.position.array);normals.push(...triangles.attributes.normal.array);
    triangles.dispose();ring.dispose();
  }
  const asset=prepareUploadedChain({positions:Float32Array.from(vertices),normals:Float32Array.from(normals)},{mode:'whole',key});
  const metal=new MeshPhysicalMaterial();
  for(const size of [24,40]){
    const model=makeNecklace(name,metal,45,size,34,style,'cable',asset);
    for(const length of [40,50]){
      setNecklaceLength(model,metal,length);model.updateMatrixWorld(true);
      const data=model.userData;
      for(const eye of data.anchors){
        const contact=eye.clone().applyMatrix4(data.pendant.matrixWorld);
        assert.ok(nearest(data.chain.geometry,contact)<.00001,'Surface misses its fitted pendant eyelet');
      }
    }
    disposeNecklace(model);
  }
  metal.dispose();
});

test('the source model stays visible through length, size and fit changes with the real nape cropped from camera views',()=>{
  const asset=prepareUploadedChain(donor(),{mode:'repeat',key}),metal=new MeshPhysicalMaterial();
  assert.ok(asset.singleLoop);
  for(const size of [24,40]){
    const model=makeNecklace(name,metal,40,size,34,style,'cable',asset),data=model.userData;
    const first=data.chain.geometry.userData.uploadedChain.copies;
    assert.ok(first>1);
    setNecklaceLength(model,metal,50);
    assert.ok(data.chain.geometry.userData.uploadedChain.copies>first);
    assert.ok(Math.abs(data.fit.length-50)<.012);
    usePhotoChain(model,true,.36);
    assert.equal(data.frontChain.geometry.attributes.position,data.chain.geometry.attributes.position);
    assert.ok(data.frontChain.geometry.index.count>0 && data.frontChain.geometry.index.count<data.chain.geometry.index.count);
    setNecklaceLength(model,metal,40,false,52);
    assert.ok(data.fit.gapCm>0 && data.frontChain.visible);
    checkFinite(data.chain.geometry);
    assert.ok(nearest(data.chain.geometry,data.fit.curve.getPointAt(0))<.18);
    assert.ok(nearest(data.chain.geometry,data.fit.curve.getPointAt(1))<.18);
    disposeNecklace(model);
  }
  metal.dispose();
});

test('a high detail uploaded segment and its flat thumbnail remain bounded when repeated around the wearer',()=>{
  const mesh=donor({detailed:true}),asset=prepareUploadedChain(mesh,{mode:'repeat',key});
  const curve=new LineCurve3(new Vector3(-23,0,1),new Vector3(23,0,1));
  const result=makeUploadedChainGeometry(curve,asset,{surface:'flat'});
  assert.ok(result.userData.uploadedChain.copies>60);
  assert.ok(result.index.count<=48_000*3 && result.index.count>1000);
  assert.ok(result.attributes.position.count<=48_000*3);
  const thumb=uploadedThumbnailGeometry(asset);
  assert.ok((thumb.index?.count??thumb.attributes.position.count)<=12_000*3);
  const rotated=uploadedThumbnailGeometry(prepareUploadedChain(mesh,{mode:'whole',turn:90,key}));
  const first=thumb.boundingBox.getSize(new Vector3()),other=rotated.boundingBox.getSize(new Vector3());
  assert.ok(Math.abs(first.x-other.y)<.06 && Math.abs(first.y-other.x)<.06);
  checkFinite(result);checkFinite(thumb);
  result.dispose();thumb.dispose();rotated.dispose();
});
