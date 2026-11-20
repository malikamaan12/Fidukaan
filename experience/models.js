import * as T from 'three';

const TAU = Math.PI * 2;
export const palette = [0x175aee, 0x2937a3, 0xe2e6fb, 0xa39ae9, 0xecf528, 0xec9dc1, 0x373952];
export const worldAccents = {
  '3d-printing': 0xffac64, 'uv-printing': 0xed82db, gifts: 0xeeadc7, decor: 0xf1c7a2,
  seo: 0xaeec92, social: 0xf9a2c9, websites: 0x80a1ff, software: 0x78d9ce,
  ai: 0xbd9aff, video: 0xff9483
};

function roundedShape(width, height, radius, x = -width / 2, y = -height / 2) {
  const shape = new T.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function bore(shape, x, y, radius) {
  const hole = new T.Path();
  hole.absarc(x, y, radius, 0, TAU, true);
  shape.holes.push(hole);
  return shape;
}

function solid(shape, depth, bevel = .07, segments = 8) {
  const geometry = new T.ExtrudeGeometry(shape, {
    depth, steps: 1, curveSegments: segments, bevelEnabled: bevel > 0,
    bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3
  });
  return geometry.translate(0, 0, -depth / 2);
}

function letterD() {
  const shape = new T.Shape();
  shape.moveTo(-.82, -.96); shape.lineTo(-.04, -.96);
  shape.bezierCurveTo(1.15, -.96, 1.17, .96, -.04, .96);
  shape.lineTo(-.82, .96); shape.closePath();
  const hole = new T.Path();
  hole.moveTo(-.29, .45); hole.lineTo(-.06, .45);
  hole.bezierCurveTo(.48, .45, .49, -.45, -.06, -.45);
  hole.lineTo(-.29, -.45); hole.closePath(); shape.holes.push(hole);
  return solid(shape, .48, .065, 12);
}

// A milled rosette, a square spool and a letter punch are the studio's three dies.
function rosette() {
  const shape = new T.Shape();
  for (let i = 0; i <= 72; i++) {
    const angle = TAU * i / 72;
    const radius = .82 + .19 * Math.cos(angle * 6);
    const x = radius * Math.cos(angle), y = radius * Math.sin(angle);
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  return solid(bore(shape, 0, 0, .31), .52, .075);
}

function frame(width, height, rim, depth) {
  const shape = roundedShape(width, height, Math.min(.28, height / 4));
  shape.holes.push(roundedShape(width - rim * 2, height - rim * 2, Math.min(.17, rim)));
  return solid(shape, depth, Math.min(.07, rim / 4));
}

function plate(width, height, depth, radius = .12) {
  return solid(roundedShape(width, height, radius), depth, .045);
}

export function fieldGeometries() {
  return [rosette(), letterD(), frame(1.75, 1.58, .39, .55),
    solid(bore(roundedShape(1.64, 1.18, .48), -.43, 0, .24), .56, .08)];
}

export function lacquer(color, metallic = .48) {
  return new T.MeshStandardMaterial({ color, metalness: metallic, roughness: metallic > .68 ? .2 : .27 });
}

// Components carry an exploded position as well as their assembled position.
export function serviceSpecimen(id) {
  const group = new T.Group();
  const accent = lacquer(worldAccents[id]);
  const light = lacquer(0xe5e8ff, .37), dark = lacquer(0x293553, .68);
  const blue = lacquer(0x245bf4), foil = lacquer(0xdce3fa, .87);
  const parts = [];
  function add(geometry, material, position, offset, rotation = [0, 0, 0]) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.fromArray(position); mesh.rotation.set(...rotation);
    group.add(mesh);
    parts.push({mesh, home:mesh.position.clone(), offset:new T.Vector3(...offset)});
    return mesh;
  }
  const ring = (radius, tube = .11) => new T.TorusGeometry(radius, tube, 12, 56);
  const bar = (width, height) => plate(width, height, .055, Math.min(height / 2, .10));
  if (id === '3d-printing' || id === 'decor') {
    const count = id === 'decor' ? 11 : 16;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const radius = id === 'decor' ? .76 + .55 * Math.sin(Math.PI * (u + .08)) : 1.09 - .52 * Math.sin(Math.PI * u) + .16 * u;
      const geometry = new T.CylinderGeometry(radius, radius * .98, 2.32 / count, id === 'decor' ? 7 : 32, 1, true);
      const y = (u - .5) * 2.30;
      add(geometry, i === count - 1 ? foil : accent, [0, y, 0], [0, (u - .5) * 1.9, 0], [0, i * .09, 0]);
      add(ring(radius, .049), i % 4 === 0 ? light : accent, [0, y + .07, 0], [0, (u - .5) * 1.9, 0], [Math.PI / 2, 0, 0]);
    }
  } else if (id === 'gifts') {
    add(plate(2.05, 1.55, 1.28), accent, [0, -.18, 0], [0, -.3, 0]);
    add(plate(2.16, .32, 1.39), light, [0, .73, 0], [0, .75, 0]);
    add(plate(.31, 1.60, 1.31), blue, [0, -.17, .009], [0, -.3, .09]);
    add(plate(.31, .33, 1.43), blue, [0, .74, 0], [0, .76, 0]);
    for (const side of [-1, 1]) {
      const loop = add(ring(.37,.095), blue, [side * .35,1.09,.03], [side * .16,1.25,.1], [.15,0,side * .42]);
      loop.scale.set(1.25,.63,1);
    }
  } else if (id === 'uv-printing') {
    for (let i = 0; i < 4; i++) {
      const tag = bore(roundedShape(1.65,2.35,.21),-.49,.84,.17);
      add(solid(tag,.12), [blue,accent,light,dark][i], [i * .13 - .2,i * .035,i * .18 - .25], [(i - 1.5) * .56,0,(i - 1.5) * .48], [0,0,(i - 1.5) * -.20]);
    }
    add(ring(.27,.055),foil,[-.48,.85,.22],[-.9,.45,.6],[.6,.2,0]);
  } else if (id === 'seo') {
    add(plate(2.15,1.7,.13), dark, [0,-.13,-.32], [0,-.28,-.65]);
    for (let i=0;i<3;i++) add(bar(1.23-i*.16,.10),i===0?accent:light,[-.12,.22-i*.3,-.19],[0,-.28,-.64]);
    add(ring(.68,.15),accent,[-.17,.25,.22],[-.17,.26,.65]);
    add(plate(.22,.85,.18),foil,[.53,-.47,.22],[-.17,.26,.65],[0,0,.76]);
  } else if (id === 'websites' || id === 'software') {
    const isWeb = id === 'websites';
    for (let i=0;i<3;i++) {
      const z=(i-1)*.26, y=(i-1)*.14, x=(i-1)*-.13;
      const geometry = i===2 && isWeb ? frame(2.55,1.78,.15,.08) : plate(2.48,1.72,.10);
      add(geometry,[dark,accent,light][i],[x,y,z],[(1-i)*.32,(i-1)*.20,(i-1)*1.12]);
    }
    if (isWeb) {
      add(bar(1.90,.08),foil,[-.13,.65,.32],[-.32,.20,1.12]);
      add(plate(.72,.54,.055),blue,[-.47,.06,.17],[0,0,.34]);
      for (let i=0;i<3;i++) add(bar(.74-i*.12,.075),light,[.42,.25-i*.16,.18],[0,0,.34]);
    } else {
      add(plate(.83,.71,.18),blue,[0,0,.47],[0,.15,1.54]);
      for(let i=0;i<8;i++) for(const sign of [-1,1]) add(bar(.13,.05),foil,[(i-3.5)*.24,sign*.93,0],[0,0,0]);
    }
  } else if (id === 'social') {
    for (let i=0;i<2;i++) {
      const x=i*.60-.30, y=.30-i*.65, z=(1-i)*.38;
      add(plate(1.95,1.06,.24,.30),i?blue:accent,[x,y,z],[(i-.5)*.8,(.5-i)*.65,(.5-i)*1.2]);
      add(new T.ConeGeometry(.29,.40,3),i?blue:accent,[x-.45,y-.52,z],[(i-.5)*.8,(.5-i)*.65,(.5-i)*1.2],[0,0,Math.PI]);
      for(let j=0;j<3;j++) add(new T.SphereGeometry(.095,12,8),light,[x+(j-1)*.32,y,z+.16],[(i-.5)*.8,(.5-i)*.65,(.5-i)*1.2+.22]);
    }
  } else if (id === 'ai') {
    add(new T.IcosahedronGeometry(.55,1),accent,[0,0,0],[0,0,0]);
    for(let i=0;i<3;i++) {
      add(ring(.93+i*.14,.055),i===1?accent:foil,[0,0,0],[0,(i-1)*.26,0],[.7+i*.64,.25+i*.7,i*.75]);
      const a=i*TAU/3;
      add(new T.IcosahedronGeometry(.19,1),blue,[Math.cos(a),Math.sin(a),.2],[Math.cos(a)*.42,Math.sin(a)*.42,.1]);
    }
  } else {
    const reel= new T.Shape();
    reel.absarc(0,0,.98,0,TAU,false); bore(reel,0,0,.12);
    for(let i=0;i<5;i++){const a=i*TAU/5; bore(reel,Math.cos(a)*.53,Math.sin(a)*.53,.25);}
    for(let i=0;i<2;i++) add(solid(reel,.12,.045),i?foil:accent,[0,.17,(i-.5)*.48],[0,0,(i-.5)*1.7]);
    add(new T.CylinderGeometry(.48,.48,.46,32),dark,[0,.17,0],[0,0,0],[Math.PI/2,0,0]);
    add(plate(1.55,.16,.44),accent,[.40,-.86,0],[.50,-.35,0],[0,0,-.24]);
  }
  return {group,parts};
}
