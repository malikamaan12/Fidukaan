import test from 'node:test';
import assert from 'node:assert/strict';
import { FrontSide, MeshPhysicalMaterial, Raycaster, Vector3 } from 'three';
import { traceName } from '../experience/name-outline.js';
import { disposeNecklace, finishMetal, makeNecklace, nameBridges, necklaceEyelets } from '../experience/necklace-model.js';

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
  const counter=profile.polygons.find(rings=>rings.length===2)[1];
  const centre=counter.reduce(([x,y],p)=>[x+p[0]/counter.length,y+p[1]/counter.length],[0,0]);
  pendant.geometry.computeBoundingBox();
  const box=pendant.geometry.boundingBox;
  assert.ok(box.max.z-box.min.z>.065);
  const wallX=Math.min(...counter.map(p=>p[0]))-.025;
  for (const side of [-1,1]) {
    const ray=new Raycaster(new Vector3(...centre,side),new Vector3(0,0,-side));
    assert.equal(ray.intersectObject(pendant).length,0);
    ray.ray.origin.x=wallX;
    assert.ok(ray.intersectObject(pendant).length);
  }
  const chain=model.getObjectByName('linked chain');
  assert.ok(chain.geometry.boundingSphere.radius>2);
  assert.ok(chain.geometry.attributes.position.count>100);
  disposeNecklace(model); material.dispose();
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
