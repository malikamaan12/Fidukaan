import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { serviceSpecimen, worldAccents } from '../experience/models.js';
import { specimenFraming } from '../experience/specimen-framing.js';

test('every service part fits in the viewer throughout layer separation and rotation',()=>{
  for(const id of Object.keys(worldAccents)){
    const {group,parts}=serviceSpecimen(id), fit=specimenFraming(parts);
    for(const aspect of [.75,1.65])for(const spread of [0,.5,1])for(const yaw of [-1.2,.65]){
      group.rotation.set(.38,yaw,-.075);group.scale.setScalar(1-spread*.1);
      const camera=new PerspectiveCamera(35,aspect,.15,70);
      camera.position.z=fit(group,spread,camera,5,.045);
      for(const p of parts)p.mesh.position.copy(p.home).addScaledVector(p.offset,spread);
      group.updateMatrixWorld(true);camera.updateMatrixWorld();
      for(const {mesh} of parts){
        const {min,max}=mesh.geometry.boundingBox;
        for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
          const p=new Vector3(x,y,z).applyMatrix4(mesh.matrixWorld).project(camera);
          assert.ok(Math.abs(p.x)<.881 && Math.abs(p.y)<.801, id+' clipped at '+spread);
        }
      }
    }
  }
});
