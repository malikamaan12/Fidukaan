import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const bodyColours = { ivory: '#e9ddc6', rose: '#d9a9a5', sage: '#a6b7a0' };
const edgeColours = { ivory: '#b6a487', rose: '#a37475', sage: '#768974' };
export const giftSurfaces = {
  'gift-box': { width: 1.94, height: 1.94, y: 0, z: .386 },
  keychain: { width: 1.26, height: 1.17, y: -.37, z: .095 },
  acrylic: { width: 2.30, height: 1.29, y: .075, z: .132 }
};

const solid = (colour, roughness, metalness = 0, extras = {}) =>
  new T.MeshStandardMaterial({ color: colour, roughness, metalness, ...extras });

export function paperGrain() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  let seed = 13;
  for (let n = 0; n < pixels.length; n += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = 219 + (seed >>> 27);
    pixels[n] = pixels[n + 1] = pixels[n + 2] = value;
    pixels[n + 3] = 255;
  }
  const grain = new T.DataTexture(pixels, size, size);
  grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.repeat.set(4, 4);
  grain.magFilter = T.LinearFilter; grain.minFilter = T.LinearMipmapLinearFilter;
  grain.generateMipmaps = true; grain.needsUpdate = true;
  return grain;
}

export function makeGift(product, colour, printMaterial, grain) {
  const group = new T.Group();
  const base = bodyColours[colour] || bodyColours.ivory;
  const edge = edgeColours[colour] || edgeColours.ivory;
  function add(geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  function box(w, h, d, bevel, material, y, z) {
    return add(new RoundedBoxGeometry(w, h, d, 3, bevel), material, 0, y, z);
  }
  if (product === 'gift-box') {
    // An overhanging paper-wrapped lid, a fine reveal and a separate base.
    const wrap = grain ? { map: grain, roughnessMap: grain, bumpMap: grain, bumpScale: .01 } : {};
    box(2.23, 2.23, .49, .052, solid(base, .84, 0, wrap), 0, -.096);
    box(2.20, 2.20, .055, .015, solid(edge, .91), 0, .162);
    box(2.31, 2.31, .20, .048, solid(base, .7, 0, wrap), 0, .284);
  } else if (product === 'keychain') {
    const medallion = new T.Shape();
    medallion.absarc(0, 0, .883, 0, Math.PI * 2, false);
    const hole = new T.Path();
    hole.absarc(0, .72, .072, 0, Math.PI * 2, true);
    medallion.holes.push(hole);
    const cut = new T.ExtrudeGeometry(medallion, {
      depth: .132, bevelEnabled: true, bevelThickness: .026, bevelSize: .023, bevelSegments: 3, curveSegments: 40
    });
    add(cut, solid(base, .51), 0, -.34, -.066);
    const brass = solid('#ce9d4f', .23, .84);
    add(new T.TorusGeometry(.324, .031, 12, 64), brass, 0, 1.00, .022);
    const link = add(new T.TorusGeometry(.115, .026, 10, 40), brass, 0, .545, .038);
    link.rotation.y = .94;
    link.scale.y = 1.88;
  } else {
    const glass = new T.MeshPhysicalMaterial({ color: '#d9e6e3', roughness: .15, metalness: .15,
      clearcoat: 1, transparent: true, opacity: .49, depthWrite: false });
    // The ivory insert reads through a crystal bevel and a clear display foot.
    box(2.66, 1.65, .235, .047, solid(base, .44, .05), .075, .012);
    box(2.75, 1.73, .216, .045, glass, .075, -.015);
    box(1.60, .13, .57, .038, glass, -.845, -.02);
    box(1.40, .075, .17, .023, solid(edge, .47, .27), -.766, -.01);
  }
  const surface = giftSurfaces[product];
  const print = add(new T.PlaneGeometry(surface.width, surface.height), printMaterial, 0, surface.y, surface.z);
  print.userData.printSurface = true;
  return group;
}

export function disposeGift(group, printMaterial) {
  const materials = new Set();
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    if (mesh.material !== printMaterial) materials.add(mesh.material);
  });
  materials.forEach(material => material.dispose());
}
