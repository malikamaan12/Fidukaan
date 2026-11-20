import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector2 } from 'three';
import { createField } from '../experience/material-field.js';

const idle = { active: false, x: 0, y: 0 };
const dt = 1 / 60;

function prepare(width = 14, compact = false, rtl = false) {
  const field = createField();
  field.resize(width, 8, compact, rtl);
  field.step(0, 0, dt, idle, false);
  return field;
}

test('a nearby cursor displaces a piece and a held piece follows a drag', () => {
  const active = prepare(), untouched = prepare();
  const piece = active.meshes[15], control = untouched.meshes[15];
  const pointer = { active: true, x: piece.position.x - .15, y: piece.position.y };
  for (let frame = 0; frame < 24; frame++) {
    active.step(0, frame * dt, dt, pointer, true);
    untouched.step(0, frame * dt, dt, idle, true);
  }
  assert.ok(piece.position.x > control.position.x + .3);
  const start = new Vector2(piece.position.x, piece.position.y);
  active.grab(piece, start);
  active.pull(start.clone().add(new Vector2(2, 1.5)));
  for (let frame = 24; frame < 90; frame++) active.step(0, frame * dt, dt, idle, true);
  assert.ok(piece.position.x > start.x + 1.6);
  assert.ok(piece.position.y > start.y + 1.1);
  active.release();
  for (let frame = 90; frame < 240; frame++) active.step(0, frame * dt, dt, idle, true);
  assert.ok(piece.position.x < start.x + .5);
});

test('scroll gathers every piece into the mark and restores their original positions in reverse', () => {
  for (const [width, compact, rtl] of [[14, false, false], [14, false, true], [4, true, true]]) {
    const field = prepare(width, compact, rtl);
    const start = field.meshes.map(mesh => mesh.position.clone());
    field.step(.45, 0, dt, idle, false);
    assert.ok(field.meshes.some((mesh, i) => mesh.position.distanceTo(start[i]) > 1));
    field.step(1, 0, dt, idle, false);
    const averageX = field.meshes.reduce((sum, mesh) => sum + mesh.position.x, 0) / field.meshes.length;
    if (compact) assert.ok(Math.abs(averageX) < .3);
    else assert.ok((rtl ? -averageX : averageX) > width * .16);
    field.step(0, 0, dt, idle, false);
    field.meshes.forEach((mesh, i) => assert.ok(mesh.position.distanceTo(start[i]) < .00001));
  }
});

test('a tap sends an outward pulse and a flick retains its release velocity', () => {
  const field=prepare(), control=prepare(), index=12;
  const piece=field.meshes[index], resting=control.meshes[index];
  const origin=new Vector2(piece.position.x-.22,piece.position.y);
  field.ripple(origin);
  for(let frame=0;frame<9;frame++){
    field.step(0,frame*dt,dt,idle,true);
    control.step(0,frame*dt,dt,idle,true);
  }
  assert.ok(piece.position.x>resting.position.x+.22);
  const thrown=prepare(), dropped=prepare();
  for(const sim of [thrown,dropped]){
    const mesh=sim.meshes[index];
    sim.grab(mesh,new Vector2(mesh.position.x,mesh.position.y));
  }
  thrown.release(new Vector2(10,0));dropped.release();
  for(let frame=0;frame<6;frame++){
    thrown.step(0,frame*dt,dt,idle,true);
    dropped.step(0,frame*dt,dt,idle,true);
  }
  assert.ok(thrown.meshes[index].position.x>dropped.meshes[index].position.x+.3);
});
