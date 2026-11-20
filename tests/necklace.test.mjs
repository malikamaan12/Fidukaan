import test from 'node:test';
import assert from 'node:assert/strict';
import { FrontSide, MeshPhysicalMaterial, Raycaster, Vector3 } from 'three';
import { traceName } from '../experience/name-outline.js';
import { bustFront, makeDisplayBust, sizeNameProfile } from '../experience/necklace-fit.js';
import { disposeNecklace, finishMetal, makeNecklace, nameBridges, necklaceEyelets, setNecklaceLength } from '../experience/necklace-model.js';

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
