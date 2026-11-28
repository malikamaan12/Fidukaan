import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,MeshPhysicalMaterial,TorusGeometry,Vector3} from 'three';
import {makeDisplayBust,necklaceDisplayFrame,resizeDisplayBust} from '../experience/necklace-fit.js';
import {disposeNecklace,finishMetal,makeChainGeometry,makeNamePendant,makeNecklace,metals,setNecklaceLength,usePhotoChain} from '../experience/necklace-model.js';
import {arrangePackedNecklace} from '../experience/packed-products.js';
import {prepareUploadedChain} from '../experience/uploaded-chain-source.js';
import {makeUploadedChainGeometry} from '../experience/uploaded-chain-geometry.js';

function outline(w,h) {
  return {width:w,height:h,baseline:0,polygons:[[[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]]]};
}
const torus=new TorusGeometry(1,.09,6,30);
const donor={positions:torus.attributes.position.array,normals:torus.attributes.normal.array,indices:torus.index.array};
const sources=[null,prepareUploadedChain(donor,{mode:'whole'}),prepareUploadedChain(donor,{mode:'repeat'})];
torus.dispose();

test('offered chain lengths measure correctly and stay inside the rotating whole and fit views',()=>{
  const material=new MeshPhysicalMaterial(),point=new Vector3(),bust=makeDisplayBust();
  for(const source of sources){
    const model=makeNecklace(outline(2,.65),material,45,40,34,'cable','cable',source);
    for(const neck of [10,34,100]){
      for(const length of [20,20.1,40,45,50,57.5,80,119.9,120]){
        setNecklaceLength(model,material,length,false,neck);
        const {fit}=model.userData,available=fit.segments.reduce((n,[a,b])=>n+(b-a)*fit.curve.getLength(),0);
        assert.ok(Math.abs(available+fit.curve.getPointAt(0).distanceTo(fit.curve.getPointAt(1))-length)<.012);
        if(neck===34 && length===20)assert.ok(fit.gapCm>0 && fit.segments[0][1]<fit.segments[1][0]);
        model.updateMatrixWorld(true);
        for(const onBust of [false,true]){
          const view=necklaceDisplayFrame(fit,neck,onBust),limit=Math.min(view.width,view.height)/2;
          model.traverse(o=>{
            const attr=o.geometry?.attributes.position;
            if(!attr)return;
            for(let i=0;i<attr.count;i+=Math.max(1,Math.floor(attr.count/600))){
              const radius=point.fromBufferAttribute(attr,i).applyMatrix4(o.matrixWorld).add(view.position).length();
              assert.ok(radius<limit,'A rotation can crop the necklace at '+length+' cm');
            }
          });
          if(!onBust&&!source&&neck===34&&[40,45,50].includes(length)){
            assert.equal(view.width,22.9);assert.equal(view.height,23.4);
          }
        }
        resizeDisplayBust(bust,neck,fit.pendantBottom);
        assert.ok(bust.userData.bottom<fit.pendantBottom);
        usePhotoChain(model,true,.31);
        assert.equal(model.userData.frontChain.geometry.attributes.position,model.userData.chain.geometry.attributes.position);
        assert.ok(model.userData.frontChain.geometry.index.count>0);
        usePhotoChain(model,false);
      }
    }
    disposeNecklace(model);
  }
  bust.geometry.dispose();bust.material.bumpMap.dispose();bust.material.dispose();material.dispose();
});

test('long, short and fractional packed necklaces stay on the insert and retain each metal and finish',()=>{
  const material=new MeshPhysicalMaterial();
  for(const [w,h] of [[2,.65],[.55,2]]){
    const {pendant,anchors}=makeNamePendant(outline(w,h),material,40),arc=[];
    for(const length of [20,40,45,50,57.5,120]){
      const curve=arrangePackedNecklace(pendant,anchors,length);
      arc.push(curve.getLength());
      const bounds=new Box3().setFromObject(pendant);
      assert.ok(bounds.min.y>=-2.116 && bounds.max.y<=2.116);
      for(const t of [0,1])assert.ok(curve.getPointAt(t).distanceTo(anchors[t].clone().add(pendant.position))<.0001);
      for(const source of sources){
        const mesh=source?makeUploadedChainGeometry(curve,source,{surface:'flat',displayScale:curve.getLength()/(length-3)}):makeChainGeometry(curve);
        mesh.computeBoundingBox();
        assert.ok(mesh.boundingBox.max.x<2.775 && mesh.boundingBox.min.x> -2.775);
        assert.ok(mesh.boundingBox.max.y<2.225 && mesh.boundingBox.min.y> -2.225);
        mesh.dispose();
      }
    }
    assert.ok(arc.at(-1)>arc[3]+3 && arc[0]<arc[3]);
    for(const [code,hex] of Object.entries(metals))for(const finish of ['polished','satin']){
      finishMetal(material,code,finish);const face=pendant.getObjectByName('name pendant').material;
      assert.equal(face.color.getHexString(),hex.slice(1));assert.equal(face.roughness,finish==='satin'?.48:.17);
    }
    disposeNecklace(pendant);
  }
  material.dispose();
});
