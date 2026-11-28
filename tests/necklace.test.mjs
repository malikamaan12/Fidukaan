import test from 'node:test';
import * as ServiceQuotes from '../lib/service-quotes.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { FrontSide, LineCurve3, MeshPhysicalMaterial, Raycaster, Vector3 } from 'three';
import { traceName } from '../experience/name-outline.js';
import { bustFront, makeDisplayBust, resizeDisplayBust, sizeNameProfile } from '../experience/necklace-fit.js';
import { disposeNecklace, finishMetal, makeChainGeometry, makeNecklace, nameBridges, necklaceEyelets, setNecklaceLength, usePhotoChain } from '../experience/necklace-model.js';

// A loop, counter, separate letter and dot exercise the same topology as a shaped name.
function letterProfile() {
  const size=60, alpha=new Uint8Array(size*size);
  function fill(x1,y1,x2,y2,value) {
    for (let y=y1;y<y2;y++) alpha.fill(value,y*size+x1,y*size+x2);
  }
  fill(4,20,28,46,255); fill(10,26,22,40,0);
  fill(35,18,44,45,255); fill(35,7,43,13,255);
  return traceName(alpha,size,size,39);
}
test('name contours preserve a hollow counter, separated island and dot',()=>{
  const profile=letterProfile(), regions=profile.polygons;
  assert.equal(regions.length,3);
  assert.equal(regions.filter(polygon=>polygon.length===2).length,1);
  assert.equal(nameBridges(regions).length,2);
  const dot=regions.find(([outer])=>{
    const ys=outer.map(p=>p[1]);
    return Math.max(...ys)-Math.min(...ys)<profile.height*.25;
  });
  assert.ok(dot);
  assert.ok(necklaceEyelets(profile).every(({tip})=>!dot[0].includes(tip)), 'The chain must bypass the separate dot');
  assert.ok(profile.width<=2.681 && profile.height<=.971);
  assert.equal(traceName(new Uint8Array(4),2,2),null);
});
test('the name has physical edges and faces on both sides, with an open counter',()=>{
  const profile=letterProfile(), material=new MeshPhysicalMaterial({side:FrontSide});
  const model=makeNecklace(profile,material), pendant=model.getObjectByName('name pendant');
  model.updateMatrixWorld(true);
  const counter=sizeNameProfile(profile,32).polygons.find(rings=>rings.length===2)[1];
  const centre=counter.reduce(([x,y],p)=>[x+p[0]/counter.length,y+p[1]/counter.length],[0,0]);
  pendant.geometry.computeBoundingBox();
  const box=pendant.geometry.boundingBox;
  assert.ok(box.max.z-box.min.z>.065);
  const wallX=Math.min(...counter.map(p=>p[0]))-.025;
  for (const side of [-1,1]) {
    const ray=new Raycaster(new Vector3(...centre,side),new Vector3(0,0,-side));
    ray.ray.applyMatrix4(pendant.matrixWorld);
    assert.equal(ray.intersectObject(pendant).length,0);
    ray.ray.origin.set(wallX,centre[1],side);
    ray.ray.direction.set(0,0,-side);
    ray.ray.applyMatrix4(pendant.matrixWorld);
    assert.ok(ray.intersectObject(pendant).length);
  }
  const chain=model.getObjectByName('linked chain');
  assert.ok(chain.geometry.boundingSphere.radius>2);
  assert.ok(chain.geometry.attributes.position.count>100);
  disposeNecklace(model); material.dispose();
});
test('the same sizing rule preserves the aspect ratio of wide names and tall initials',()=>{
  const vertical=new Uint8Array(32*32);
  for (let y=2;y<30;y++) vertical.fill(255,y*32+9,y*32+14);
  const initial=traceName(vertical,32,32,28);
  for (const size of [25,32,40]) {
    for (const outline of [letterProfile(),initial]) {
      const sized=sizeNameProfile(outline,size);
      const edges=sized.polygons.flatMap(([outer])=>outer);
      const spans=[0,1].map(axis=>Math.max(...edges.map(p=>p[axis]))-Math.min(...edges.map(p=>p[axis])));
      assert.ok(Math.abs(Math.max(...spans)*10-size)<1e-8);
      assert.ok(Math.abs(sized.width/sized.height-outline.width/outline.height)<1e-8);
    }
  }
});
test('the drape measures the selected length and keeps its ends and lettering on the display',()=>{
  const material=new MeshPhysicalMaterial(), outline=letterProfile();
  const bust=makeDisplayBust();
  bust.geometry.computeBoundingBox();
  for (const size of [25,32,40]) {
    const model=makeNecklace(outline,material,40,size);
    const data=model.userData, pendant=model.getObjectByName('name pendant');
    const initialGeometry=pendant.geometry;
    let previous=Infinity;
    for (const length of [40,45,50]) {
      setNecklaceLength(model,material,length);
      model.updateMatrixWorld(true);
      const fit=data.fit, path=fit.curve, first=path.getPoint(0), last=path.getPoint(1);
      assert.ok(Math.abs(path.getLength()+first.distanceTo(last)-length)<.012);
      assert.ok(fit.centre.y<previous-1.5); previous=fit.centre.y;
      assert.ok(first.distanceTo(data.pendant.localToWorld(data.anchors[0].clone()))<1e-7);
      assert.ok(last.distanceTo(data.pendant.localToWorld(data.anchors[1].clone()))<1e-7);
      assert.equal(pendant.geometry,initialGeometry);
      for (const p of data.backPoints) {
        const v=data.pendant.localToWorld(p.clone());
        assert.ok(v.z>=bustFront(v.x,v.y)+.08);
      }
      assert.ok(fit.centre.y>bust.geometry.boundingBox.min.y);
    }
    disposeNecklace(model);
  }
  bust.geometry.dispose(); bust.material.bumpMap.dispose(); bust.material.dispose(); material.dispose();
});
test('a moving necklace can change length again from its visible position',()=>{
  const metal=new MeshPhysicalMaterial(), model=makeNecklace(letterProfile(),metal,40,32);
  const data=model.userData, startY=data.pendant.position.y;
  const extend=setNecklaceLength(model,metal,50,true), endY=data.fit.centre.y;
  assert.equal(data.pendant.position.y,startY);
  extend(.45);
  const middleY=data.pendant.position.y, leftLink=data.chain.geometry.userData.centres.slice(0,3);
  assert.ok(middleY<startY && middleY>endY);
  const shorten=setNecklaceLength(model,metal,45,true);
  assert.equal(data.pendant.position.y,middleY);
  const nextLink=data.chain.geometry.userData.centres.slice(0,3);
  assert.ok(Math.hypot(...leftLink.map((x,i)=>x-nextLink[i]))<.05);
  shorten(1);
  assert.ok(data.pendant.position.distanceTo(data.fit.centre)<1e-10);
  assert.ok(Math.abs(data.fit.length-45)<.012);
  disposeNecklace(model); metal.dispose();
});
test('tone and surface finish are independent material properties',()=>{
  const metal=new MeshPhysicalMaterial();
  finishMetal(metal,'gold','polished');
  const gold=metal.color.getHex(), gloss=metal.roughness;
  finishMetal(metal,'rose','polished');
  assert.notEqual(metal.color.getHex(),gold);
  assert.equal(metal.roughness,gloss);
  finishMetal(metal,'gold','satin');
  assert.equal(metal.color.getHex(),gold);
  assert.ok(metal.roughness>gloss);
  metal.dispose();
});

test('changing the chain replaces its links in the fitted and try-on views while retaining the pendant',()=>{
  const metal=new MeshPhysicalMaterial(), model=makeNecklace(letterProfile(),metal,45,32,34);
  const data=model.userData, pendant=model.getObjectByName('name pendant');
  const signatures=new Set();
  for (const style of Object.keys(ServiceQuotes.chainStyles)) {
    setNecklaceLength(model,metal,45,false,34,style);
    const geometry=data.chain.geometry, count=geometry.userData.centres.length/3;
    signatures.add(count+'|'+geometry.index.count);
    assert.equal(data.chainStyle,style);
    assert.equal(model.getObjectByName('name pendant'),pendant);
    assert.ok(Math.abs(data.fit.length-45)<.012);
    usePhotoChain(model,true,.36);
    assert.equal(data.frontChain.geometry.attributes.position,geometry.attributes.position);
    assert.ok(data.frontChain.geometry.index.count>0 && data.frontChain.geometry.index.count<geometry.index.count);
    assert.equal(data.frontChain.geometry.index.count%(geometry.index.count/count),0);
    setNecklaceLength(model,metal,40,false,52);
    assert.equal(data.chainStyle,style);
    assert.ok(data.fit.gapCm>0);
  }
  assert.equal(signatures.size,4);
  disposeNecklace(model);metal.dispose();
});

test('every chain pattern has independently adjustable link width, pitch and wire thickness',()=>{
  const path=new LineCurve3(new Vector3(0,0,0),new Vector3(0,10,0));
  function firstLink(profile) {
    const geometry=makeChainGeometry(path,profile), position=geometry.attributes.position;
    const count=geometry.userData.centres.length/3, vertices=position.count/count;
    const min=new Vector3(Infinity,Infinity,Infinity), max=min.clone().negate(), v=new Vector3();
    for(let i=0;i<vertices;i++) { v.fromBufferAttribute(position,i); min.min(v); max.max(v); }
    const span=max.sub(min);
    geometry.dispose();return {span,count};
  }
  for(const pattern of ['cable','curb','figaro','ball','paperclip']) {
    const base=firstLink({pattern}), wide=firstLink({pattern,width:155});
    const long=firstLink({pattern,length:175}), thick=firstLink({pattern,thickness:145});
    assert.equal(wide.count,base.count,pattern);
    assert.ok(wide.span.x>base.span.x*1.14,pattern+' width');
    assert.ok(long.count<base.count && long.span.y>base.span.y*1.4,pattern+' pitch');
    assert.equal(thick.count,base.count,pattern);
    assert.ok(thick.span.z>base.span.z+.002,pattern+' wire');
  }
  const paperclip=makeChainGeometry(path,'paperclip'), vertices=paperclip.attributes.position;
  const centres=[];
  for(let i=0;i<vertices.count/(paperclip.userData.centres.length/3);i+=8) {
    const centre=new Vector3();
    for(let j=i;j<i+8;j++) centre.add(new Vector3().fromBufferAttribute(vertices,j));
    centres.push(centre.divideScalar(8));
  }
  const rails=centres.filter((point,i)=>{
    const next=centres[(i+1)%centres.length];
    return Math.abs(next.y-point.y)>.26 && Math.hypot(next.x-point.x,next.z-point.z)<.00001;
  });
  assert.equal(rails.length,2,'A paperclip link has two long parallel sides between its rounded ends.');
  paperclip.dispose();
});

test('custom chain profiles follow length changes and photo occlusion, including an edited profile under the same code',()=>{
  const metal=new MeshPhysicalMaterial(), style='studio-paperclip';
  const profile={pattern:'paperclip',width:146,length:161,thickness:127};
  const model=makeNecklace(letterProfile(),metal,45,32,34,style,profile), data=model.userData;
  const pendant=data.pendant;
  usePhotoChain(model,true,-.34);
  setNecklaceLength(model,metal,50);
  assert.deepEqual(data.chainProfile,profile);
  assert.ok(Math.abs(data.fit.length-50)<.012);
  assert.equal(data.frontChain.geometry.attributes.position,data.chain.geometry.attributes.position);
  assert.ok(data.frontChain.visible && data.frontChain.geometry.index.count>0);
  const count=data.chain.geometry.userData.centres.length;
  const revised={...profile,length:82};
  assert.equal(setNecklaceLength(model,metal,50,true,34,style,revised),null);
  assert.deepEqual(data.chain.geometry.userData.chainProfile,revised);
  assert.ok(data.chain.geometry.userData.centres.length>count);
  assert.equal(data.frontChain.geometry.attributes.position,data.chain.geometry.attributes.position);
  assert.equal(data.pendant,pendant);
  disposeNecklace(model); metal.dispose();
});
test('entered neck measurements survive both numeral systems and the blank sample stays optional',()=>{
  const context={lang:'en',Intl,ServiceQuotes};
  const source=readFileSync(new URL('../public/site/jewellery-builder.js',import.meta.url),'utf8');
  const [parse,label]=runInNewContext(source+'\n;[jewelleryNeckValue,jewelleryLabel]',context);
  for (const text of ['38.5','٣٨٫٥','۳۸,۵',' ٣٨،٥ سم ','38.50 CM']) assert.equal(parse(text),38.5);
  assert.equal(parse(' '),null);
  for (const text of ['0','9.99','100.01','3e1','-42','hello','٣٨٫٥٫١','1,000']) assert.equal(parse(text),undefined);
  for (const cm of [10,38.25,100]) assert.equal(parse(String(cm)),cm);
  assert.equal(label('neckCircumference',38.25),'38.25 cm');
  context.lang='ar';
  assert.equal(label('neckCircumference',38.25),'٣٨٫٢٥ سم');
  assert.equal(label('neckCircumference',null),undefined);
});
test('the rendered neck has the entered circumference at the measuring plane',()=>{
  const bust=makeDisplayBust();
  for (const neck of [10,34,38.5,52,100]) {
    resizeDisplayBust(bust,neck);
    const p=bust.geometry.attributes.position, ring=[];
    for (let i=0;i<p.count;i++) if (p.getY(i)===0) ring.push(new Vector3().fromBufferAttribute(p,i));
    assert.ok(ring.length>60);
    let circumference=0;
    for (let i=1;i<ring.length;i++) circumference+=ring[i].distanceTo(ring[i-1]);
    assert.ok(Math.abs(circumference-neck)<.04, String(circumference));
  }
  bust.geometry.dispose(); bust.material.bumpMap.dispose(); bust.material.dispose();
});
test('personal drapes preserve every chain length and pendant size, including a real opening for short chains',()=>{
  const outline=letterProfile(), material=new MeshPhysicalMaterial();
  for (const size of [25,32,40]) {
    const model=makeNecklace(outline,material,45,size);
    const data=model.userData, lettering=model.getObjectByName('name pendant').geometry;
    let previousDrop=-Infinity;
    for (const neck of [10,30,38.5,40,42,45,50,51,100]) {
      for (const length of [40,45,50]) {
        setNecklaceLength(model,material,length,false,neck); model.updateMatrixWorld(true);
        const {curve,segments,gapCm,centre}=data.fit;
        const available=segments.reduce((sum,[from,to])=>sum+to-from,0)*curve.getLength();
        const across=curve.getPoint(0).distanceTo(curve.getPoint(1));
        assert.ok(Math.abs(available+across-length)<.012);
        assert.equal(model.getObjectByName('name pendant').geometry,lettering);
        for (const t of [0,1]) assert.ok(curve.getPoint(t).distanceTo(data.pendant.localToWorld(data.anchors[t].clone()))<1e-7);
        for (const pt of data.backPoints) {
          const v=data.pendant.localToWorld(pt.clone());
          assert.ok(v.z>=bustFront(v.x,v.y,neck)+.08);
        }
        if (length===45 && neck<=42) { assert.ok(centre.y>previousDrop); previousDrop=centre.y; }
        if (length>=neck+4) assert.equal(gapCm,0);
        if (length<=neck) {
          assert.ok(gapCm>0);
          const [[a,b],[c,d]]=segments;
          assert.ok(a===0 && d===1 && b>0 && c<1 && b<c);
          assert.ok(Math.abs((c-b)*curve.getLength()-gapCm)<1e-6);
          if (gapCm>4) {
            const nape=curve.getPoint(.5), p=new Vector3(), centres=data.chain.geometry.userData.centres;
            for (let i=0;i<centres.length;i+=3) assert.ok(p.fromArray(centres,i).distanceTo(nape)>1.7);
          }
        }
      }
    }
    setNecklaceLength(model,material,40);
    assert.equal(data.neckCm,100);
    assert.ok(data.fit.gapCm>50);
    disposeNecklace(model);
  }
  material.dispose();
});
