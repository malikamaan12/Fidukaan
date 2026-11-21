import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {MeshPhysicalMaterial} from 'three';
import {neckWidthAtTape} from '../experience/necklace-fit.js';
import {disposeNecklace,makeNecklace,setNecklaceLength,usePhotoChain} from '../experience/necklace-model.js';

const source=readFileSync(new URL('../public/site/jewellery-photo.js',import.meta.url),'utf8');
function controller(globals={}) {
  return runInNewContext(source+'\n;({state:necklacePhoto,layout:necklacePhotoLayout,read:readNecklacePhoto,replace:replaceNecklacePhoto})',
    {Event,EventTarget,...globals});
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' ≠ '+b);

test('tape endpoints follow oriented photo pixels across tilt, zoom, device rotation and neck measurement',()=>{
  const {layout}=controller();
  for (const [iw,ih] of [[850,1500],[1900,800],[1254,1254]]) {
    const img={width:iw,height:ih,points:[{x:.33,y:.28},{x:.61,y:.31}]};
    for (const [width,height] of [[790,480],[289,240],[340,620]]) for (const close of [false,true]) {
      const f=layout(width,height,img,close);
      near(f.w/f.h,iw/ih);
      if (!close) { assert.ok(f.x>=-1e-8 && f.y>=-1e-8); near(Math.min(width-f.w,height-f.h),0); }
      for (const cm of [25,34,46]) {
        const diameter=neckWidthAtTape(cm);
        near(diameter,11.16*cm/34);
        for (const [i,pt] of img.points.entries()) {
          const cmFromMiddle=(i-.5)*diameter, pxPerCm=f.span/diameter;
          near(f.cx+cmFromMiddle*pxPerCm*Math.cos(f.angle),f.x+pt.x*f.w);
          near(f.cy+cmFromMiddle*pxPerCm*Math.sin(f.angle),f.y+pt.y*f.h);
        }
      }
    }
  }
});
test('photo mode draws only forward links in the live metal and preserves the complete 3D chain',()=>{
  const profile={width:2,height:1,baseline:0,polygons:[[[[-1,-.5],[-1,.5],[1,.5],[1,-.5]]]]};
  const metal=new MeshPhysicalMaterial(), model=makeNecklace(profile,metal);
  usePhotoChain(model,true);
  let replaced=0;
  for (const [length,cm] of [[45,34],[50,34],[40,54]]) {
    const motion=setNecklaceLength(model,metal,length,true,cm); motion?.(.5); motion?.(1);
    const {chain,frontChain}=model.userData, {centres,frontLinks}=chain.geometry.userData;
    assert.equal(frontChain.geometry.attributes.position,chain.geometry.attributes.position);
    assert.equal(frontChain.geometry.attributes.normal,chain.geometry.attributes.normal);
    assert.equal(frontChain.material,metal);
    assert.equal(chain.visible,false); assert.equal(frontChain.visible,true);
    assert.ok(frontLinks.length && frontLinks.length<centres.length/3);
    const indices=chain.geometry.index, photoIndices=frontChain.geometry.index;
    const perLink=indices.count/(centres.length/3);
    assert.equal(photoIndices.count,perLink*frontLinks.length);
    for (let n=0;n<frontLinks.length;n++) {
      const i=frontLinks[n];
      assert.ok(centres[i*3+2]>=0);
      assert.deepEqual(photoIndices.array.subarray(n*perLink,(n+1)*perLink),indices.array.subarray(i*perLink,(i+1)*perLink));
    }
    usePhotoChain(model,false); assert.equal(chain.visible,true); assert.equal(frontChain.visible,false);
    usePhotoChain(model,true); assert.equal(model.userData.frontChain,frontChain);
    frontChain.geometry.addEventListener('dispose',()=>replaced++);
  }
  disposeNecklace(model); metal.dispose();
  assert.equal(replaced,3);
});
test('only the latest decoded photo wins and failed or superseded object URLs are released',async()=>{
  const pending=new Map(),revoked=[]; let serial=0;
  class Image {
    naturalWidth=640; naturalHeight=900;
    decode() { return new Promise((resolve,reject)=>pending.set(this.src,{resolve,reject})); }
  }
  const {state,read,replace}=controller({Image,URL:{
    createObjectURL:()=>'blob:test-'+(++serial),revokeObjectURL:url=>revoked.push(url)
  }});
  const jpeg=new Blob([Uint8Array.from([255,216,255,224])]), view={view:'neck'};
  const first=read(jpeg,view), second=read(jpeg,view);
  await new Promise(resolve=>setImmediate(resolve));
  pending.get('blob:test-2').resolve(); await second;
  pending.get('blob:test-1').resolve(); await first;
  assert.equal(view.view,'photo'); assert.equal(state.image.url,'blob:test-2');
  assert.deepEqual(revoked,['blob:test-1']);
  const fail=read(jpeg,view); await new Promise(resolve=>setImmediate(resolve));
  pending.get('blob:test-3').reject(new Error()); await fail;
  assert.equal(state.error,'decode'); assert.equal(state.image.url,'blob:test-2');
  await read(new Blob(['text']),view); assert.equal(state.error,'type');
  await read({size:22*1024*1024},view); assert.equal(state.error,'size');
  const late=read(jpeg,view); await new Promise(resolve=>setImmediate(resolve));
  ++state.viewChoice; view.view='pendant';
  pending.get('blob:test-4').resolve(); await late; assert.equal(view.view,'pendant');
  assert.equal(state.image.url,'blob:test-4');
  replace(null); assert.equal(state.image,null); assert.equal(state.first,null);
  assert.deepEqual(revoked,['blob:test-1','blob:test-3','blob:test-2','blob:test-4']);
});
