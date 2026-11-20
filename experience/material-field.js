import { Group, Mesh, Vector2, Vector3, MathUtils } from 'three';
import { fieldGeometries, lacquer, palette } from './models.js';

const { lerp, smoothstep } = MathUtils;
const TAU = Math.PI * 2;

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function letterSlot(i, count) {
  const distance = i / count * 4.88;
  if (distance < 1.48) return [-.57, -.74 + distance];
  if (distance < 1.99) return [-.57 + distance - 1.48, .74];
  if (distance < 4.37) {
    const angle = Math.PI / 2 - (distance - 1.99) / 2.38 * Math.PI;
    return [-.06 + .76 * Math.cos(angle), .74 * Math.sin(angle)];
  }
  return [-.06 - (distance - 4.37), -.74];
}

export function createField() {
  const group = new Group();
  const random = seededRandom(174);
  const geometries = fieldGeometries();
  const finishes = palette.map((color, i) => lacquer(color, i === 2 || i === 6 ? .72 : .45));
  const order = [0, 2, 1, 0, 3, 6, 4, 0, 2, 5, 1];
  const count = 36;
  const pieces = Array.from({length:count}, (_, i) => {
    const mesh = new Mesh(geometries[i % geometries.length], finishes[order[(i * 7) % order.length]]);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return {
      mesh, slot:letterSlot(i, count), phase:random() * TAU, size:.82 + random() * .34,
      jitterX:random() - .5, jitterY:random() - .5, depth:(random() - .5) * 1.65,
      rest:new Vector3(), target:new Vector3(), displacement:new Vector2(), velocity:new Vector2(),
      radius:1, angleX:(random() - .5) * 1.75, angleY:(random() - .5) * 2.15
    };
  });
  const stamp = new Mesh(geometries[1], finishes[0]);
  stamp.castShadow = stamp.receiveShadow = true;
  group.add(stamp);
  const releaseTarget = new Vector2();
  const grabOffset = new Vector2();
  const ripples = [];
  let grabbed = null, width = 14, height = 8, mobile = false, rtl = false, tile = 1;

  function resize(w, h, compact, rightToLeft) {
    width = w; height = h; mobile = compact; rtl = rightToLeft;
    const columns = Math.max(3, Math.ceil(Math.sqrt(count * w / h * 1.14)));
    const rows = Math.ceil(count / columns);
    const cellW = w * 1.04 / columns, cellH = h * .81 / rows;
    tile = Math.min(cellW, cellH) * .76;
    pieces.forEach((piece, i) => {
      const x = ((i % columns) + .5 - columns / 2 + piece.jitterX * .50) * cellW;
      const y = ((rows - 1) / 2 - Math.floor(i / columns) + piece.jitterY * .5) * cellH;
      piece.rest.set(x, y - h * .065, piece.depth);
    });
  }

  function step(progress, time, dt, pointer, active) {
    const gather = smoothstep(progress, .36, .94);
    const swirl = Math.sin(Math.PI * smoothstep(progress, .02, .86));
    const unit = mobile ? Math.min(height * .215, width * .47) : Math.min(height * .33, width * .225);
    const centerX = mobile ? 0 : width * .225 * (rtl ? -1 : 1);
    const centerY = mobile ? -height * .15 : -.04;
    const rigidity = smoothstep(progress, .83, 1);
    stamp.visible = progress > .75;
    // The front face stays behind the individual pieces as the backing grows.
    stamp.position.set(centerX, centerY, -unit * .42);
    stamp.rotation.set(-.052, -.075 * (rtl ? -1 : 1), -.03);
    stamp.scale.setScalar(unit * smoothstep(progress, .75, .98));

    if(active) {
      for(const wave of ripples) {
        wave.radius += dt * height * 2.0;
        for(const piece of pieces) {
          if(wave.touched.has(piece))continue;
          const dx=piece.mesh.position.x-wave.x, dy=piece.mesh.position.y-wave.y;
          const distance=Math.hypot(dx,dy);
          if(distance>wave.radius || distance>wave.reach)continue;
          wave.touched.add(piece);
          const kick=(1-distance/wave.reach)*10*(1-rigidity*.7);
          const angle=distance>.04 ? Math.atan2(dy,dx) : piece.phase;
          piece.velocity.x+=Math.cos(angle)*kick; piece.velocity.y+=Math.sin(angle)*kick;
        }
      }
      while(ripples.length && ripples[0].radius>=ripples[0].reach)ripples.shift();
    }
    for (const piece of pieces) {
      const a = piece.phase;
      const angle = a + progress * 3.10 + time * .038;
      const orbit = .6 + (piece.depth + 1) * .29;
      const aimX = Math.cos(angle) * width * .48 * orbit;
      const aimY = Math.sin(angle) * height * .42 * orbit;
      const ambient = (1 - gather) * .093;
      const x = lerp(lerp(piece.rest.x, aimX, swirl), centerX + piece.slot[0] * unit, gather);
      const y = lerp(lerp(piece.rest.y, aimY, swirl), centerY + piece.slot[1] * unit, gather);
      piece.target.set(x + Math.sin(time * .52 + a) * ambient, y + Math.cos(time * .61 + a) * ambient,
        lerp(piece.depth + swirl * (1.55 + Math.sin(a) * 1.2), .12 + piece.depth * .095, gather));
      const scale = lerp(tile * piece.size * (1 + .17 * swirl), unit * .155, gather);
      piece.radius = scale * .71;
      const delta = piece.displacement, velocity = piece.velocity;
      if (active) {
        let forceX = -delta.x * 31, forceY = -delta.y * 31;
        if (piece === grabbed) {
          forceX = (releaseTarget.x + grabOffset.x - x - delta.x) * 115;
          forceY = (releaseTarget.y + grabOffset.y - y - delta.y) * 115;
        } else if (pointer.active) {
          const dx = x + delta.x - pointer.x, dy = y + delta.y - pointer.y;
          const distance = Math.max(.02, Math.hypot(dx, dy));
          const reach = Math.max(tile * 2.5, height * .19);
          const impulse = Math.max(0, 1 - distance / reach) ** 1.6 * 104 * (1 - rigidity * .63);
          forceX += dx / distance * impulse; forceY += dy / distance * impulse;
        }
        const damping = Math.exp(-dt * (piece === grabbed ? 10 : 5.7));
        velocity.set((velocity.x + forceX * dt) * damping, (velocity.y + forceY * dt) * damping);
        delta.addScaledVector(velocity, dt);
        delta.clampLength(0, width);
      }
      piece.mesh.position.copy(piece.target);
      piece.mesh.position.x += delta.x; piece.mesh.position.y += delta.y;
      piece.mesh.rotation.set(
        lerp(piece.angleX + time * .14 + swirl * 1.9, -.1, gather) + delta.y * .34,
        lerp(piece.angleY + Math.sin(time * .24 + a) * .36 + swirl * 2.6, -.12, gather) + delta.x * .4,
        a + (time * .10 + swirl * 2.1) * (1-gather) + delta.x * .22
      );
      piece.mesh.scale.setScalar(scale);
    }
    // Transfer a shove to neighbouring pieces while keeping the assembled mark legible.
    if (active && !rigidity) for (let i = 0; i < count; i++) {
      const a = pieces[i];
      for (let j = i + 1; j < count; j++) {
        const b = pieces[j], pa = a.mesh.position, pb = b.mesh.position;
        if (Math.abs(pa.z - pb.z) > .68) continue;
        const dx = pb.x-pa.x, dy = pb.y-pa.y, distance = Math.hypot(dx,dy);
        const overlap = a.radius+b.radius-distance;
        if (overlap <= 0 || distance < .01) continue;
        const strength = Math.min(overlap, 1.2) * dt * 17 / distance;
        if (a !== grabbed) { a.velocity.x -= dx * strength; a.velocity.y -= dy * strength; }
        if (b !== grabbed) { b.velocity.x += dx * strength; b.velocity.y += dy * strength; }
      }
    }
  }

  return {
    group, resize, step, meshes:pieces.map(piece => piece.mesh),
    grab(mesh, point) {
      grabbed = pieces.find(piece => piece.mesh === mesh);
      if (!grabbed) return;
      grabOffset.set(mesh.position.x - point.x, mesh.position.y - point.y);
      releaseTarget.copy(point);
    },
    pull(point) { releaseTarget.copy(point); },
    release(flick) {
      if(grabbed && flick)grabbed.velocity.addScaledVector(flick,.72).clampLength(0,20);
      grabbed = null;
    },
    ripple(point) {
      if(ripples.length===4)ripples.shift();
      ripples.push({x:point.x,y:point.y,radius:0,reach:height*.68,touched:new Set()});
    },
    nudge(direction = 1) {
      pieces.forEach((p,i) => {
        p.velocity.x += Math.cos(p.phase + i * .11) * 8 * direction;
        p.velocity.y += Math.sin(p.phase) * 6;
      });
    }
  };
}
