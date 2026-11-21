import { Matrix3, Matrix4, Vector3 } from 'three';

// Orthographic projection keeps the print plane affine at every angle. This also
// lets the canvas path use the real meshes and artwork on devices without WebGL.
export function giftCanvasRenderer(canvas, artwork, getFinish) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const glint = document.createElement('canvas');
  const geometries = new WeakMap(), palettes = new WeakMap();
  const projection = new Matrix4(), matrix = new Matrix4(), normals = new Matrix3();
  const normal = new Vector3(), point = new Vector3();
  const key = new Vector3(-.47, .66, .74).normalize(), halfway = key.clone().add(new Vector3(0, 0, 1)).normalize();
  let width = 1, height = 1;
  function palette(material) {
    const hex = material.color.getHex(), metal = material.metalness, roughness = material.roughness;
    const previous = palettes.get(material);
    if (previous && previous.hex === hex && previous.metal === metal && previous.roughness === roughness) return previous.table;
    const table = Array.from({ length: 96 }, (_, i) => {
      const light = (metal > .8 ? .29 + .23 * roughness : .39) + i / 95 * .82;
      const sheen = Math.pow(i / 95, metal > .5 ? 4 + (1-roughness)*4 : 16) * (metal * 111 * (1-roughness) + 28);
      const channel = n => Math.min(255, Math.round(((hex >> n) & 255) * light + sheen));
      return 'rgb(' + channel(16) + ',' + channel(8) + ',' + channel(0) + ')';
    });
    palettes.set(material, { hex, metal, roughness, table });
    return table;
  }
  function geometryData(geometry) {
    if (geometries.has(geometry)) return geometries.get(geometry);
    const { position, normal: n } = geometry.attributes;
    const indices = geometry.index?.array;
    const faces = [], points = new Float32Array(position.count * 3);
    for (let i = 0, length = indices?.length ?? position.count; i < length; i += 3) {
      const a = indices ? indices[i] : i, b = indices ? indices[i + 1] : i + 1, c = indices ? indices[i + 2] : i + 2;
      const axis = new Vector3(n.getX(a) + n.getX(b) + n.getX(c), n.getY(a) + n.getY(b) + n.getY(c),
        n.getZ(a) + n.getZ(b) + n.getZ(c)).normalize();
      faces.push({ a: a * 3, b: b * 3, c: c * 3, axis, points });
    }
    const data = { position, points, faces };
    geometries.set(geometry, data);
    return data;
  }
  function drawPrint(mesh, view) {
    const size = mesh.geometry.parameters;
    const corner = (x, y) => {
      point.set(x * size.width, y * size.height, 0).applyMatrix4(mesh.matrixWorld).project(view);
      return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
    };
    const tl = corner(-.5, .5), tr = corner(.5, .5), bl = corner(-.5, -.5);
    const u = [tr[0] - tl[0], tr[1] - tl[1]], v = [bl[0] - tl[0], bl[1] - tl[1]];
    if (u[0] * v[1] - u[1] * v[0] < 1) return;
    let ink = artwork;
    const finish = getFinish();
    if (finish === 'gloss' || finish === 'foil') {
      if (glint.width !== artwork.width || glint.height !== artwork.height) {
        glint.width = artwork.width; glint.height = artwork.height;
      }
      const paint = glint.getContext('2d');
      paint.clearRect(0, 0, glint.width, glint.height); paint.drawImage(artwork, 0, 0);
      const nx = normal.set(0, 0, 1).transformDirection(mesh.matrixWorld).x;
      const w = glint.width, h = glint.height;
      const shift = (.42 + nx * .92) * w;
      const stripe = paint.createLinearGradient(shift - .40*w, 0, shift + .37*w, .5*h);
      stripe.addColorStop(0, '#25183300'); stripe.addColorStop(.35, '#ffffff05');
      stripe.addColorStop(.50, finish === 'foil' ? '#fff5d6da' : '#ffffff76');
      stripe.addColorStop(.68, '#ffffff12'); stripe.addColorStop(1, '#522d0900');
      paint.globalCompositeOperation = 'source-atop'; paint.fillStyle = stripe; paint.fillRect(0, 0, w, h);
      paint.globalCompositeOperation = 'source-over'; ink = glint;
    }
    ctx.save();
    ctx.transform(u[0] / ink.width, u[1] / ink.width, v[0] / ink.height, v[1] / ink.height, ...tl);
    ctx.drawImage(ink, 0, 0); ctx.restore();
  }
  return {
    mode: 'canvas',
    resize(w, h) {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvas.width = Math.max(1, Math.round(w * ratio));
      height = canvas.height = Math.max(1, Math.round(h * ratio));
    },
    draw(scene, view) {
      ctx.clearRect(0, 0, width, height);
      scene.updateMatrixWorld(true); view.updateMatrixWorld();
      projection.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
      const triangles = [];
      let print;
      scene.traverseVisible(mesh => {
        if (!mesh.isMesh) return;
        if (mesh.userData.printSurface) { print = mesh; return; }
        const { position, points, faces } = geometryData(mesh.geometry);
        matrix.multiplyMatrices(projection, mesh.matrixWorld);
        normals.getNormalMatrix(mesh.matrixWorld);
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(matrix);
          points[i*3] = (point.x + 1) * width / 2; points[i*3+1] = (1 - point.y) * height / 2; points[i*3+2] = point.z;
        }
        const material = mesh.material, shades = palette(material);
        for (const face of faces) {
          const { a, b, c } = face;
          if ((points[a] < 0 && points[b] < 0 && points[c] < 0) ||
              (points[a] > width && points[b] > width && points[c] > width) ||
              (points[a+1] < 0 && points[b+1] < 0 && points[c+1] < 0) ||
              (points[a+1] > height && points[b+1] > height && points[c+1] > height)) continue;
          const area = (points[b] - points[a]) * (points[c+1] - points[a+1]) - (points[b+1] - points[a+1]) * (points[c] - points[a]);
          if (area >= -.015) continue;
          normal.copy(face.axis).applyMatrix3(normals).normalize();
          const diffuse = Math.max(0, normal.dot(key)), spec = Math.max(0, normal.dot(halfway));
          const intensity = .18 + .63 * diffuse + .13 * Math.max(0, normal.z) +
            Math.pow(spec, 7 + 20*(1-material.roughness)) * (.06 + .30 * material.metalness);
          face.z = points[a+2] + points[b+2] + points[c+2];
          face.fill = shades[Math.min(95, Math.round(intensity * 95))];
          face.alpha = material.transparent ? .65 : 1;
          face.lineWidth = mesh.userData.solidBackdrop ? 1.6 : .65;
          triangles.push(face);
        }
      });
      triangles.sort((a, b) => b.z - a.z);
      ctx.lineJoin = 'round';
      for (const { a, b, c, points: p, fill, alpha, lineWidth } of triangles) {
        ctx.lineWidth = lineWidth;
        ctx.globalAlpha = alpha; ctx.fillStyle = ctx.strokeStyle = fill;
        ctx.beginPath(); ctx.moveTo(p[a], p[a+1]); ctx.lineTo(p[b], p[b+1]); ctx.lineTo(p[c], p[c+1]); ctx.closePath();
        ctx.fill(); if (alpha === 1) ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (print) drawPrint(print, view);
    },
    dispose() { canvas.width = canvas.height = glint.width = glint.height = 1; }
  };
}
