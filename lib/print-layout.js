// All distances on the plate are in millimetres. Copy spacing is measured edge to edge.
export const printGaps = [2, 4, 6, 10];

export function orientedSize(size, axis) {
  if (axis === 'x') return [size[2], size[1], size[0]];
  if (axis === 'y') return [size[0], size[2], size[1]];
  return [...size];
}

export function turnOnBed(dims, bed) {
  const fits=(w,d)=>w<=bed[0]+.0001 && d<=bed[1]+.0001;
  return !fits(dims[0],dims[1]) && fits(dims[1],dims[0]);
}

export function fitScale(size, unit, axis, bed) {
  const [w,d,h] = orientedSize(size, axis).map(length=>length*unit);
  const ratio=(space,length)=>length>0?space/length:Infinity;
  const native=Math.min(ratio(bed[0],w),ratio(bed[1],d)), turned=Math.min(ratio(bed[0],d),ratio(bed[1],w));
  const largest=Math.min(Math.max(native,turned),ratio(bed[2],h));
  const scale = Math.min(500, Math.floor((largest * 100 + 1e-8) * 100) / 100);
  return scale >= 1 && Number.isFinite(scale) ? scale : null;
}

export function planPlate(dims, bed, quantity, gap = 4) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000 || !printGaps.includes(gap) ||
      dims.some(length => !Number.isFinite(length) || length <= 0) || dims[2] > bed[2]+.0001) return null;
  const [w, d] = dims;
  const across = (available, size) => Math.floor((available + gap + .0001) / (size + gap));
  const cols = across(bed[0], w), turnedCols = across(bed[0], d);
  const maxRows = cols ? across(bed[1], d) : 0;
  let capacity = 0, rows = 0, turnedRows = 0;
  // Try each split between straight and quarter-turned rows. Prefer straight rows on a tie.
  for (let straight = maxRows; straight >= 0; straight--) {
    const used = straight * (d + gap);
    const turned = turnedCols ? Math.max(0, across(bed[1] - used, w)) : 0;
    const count = straight * cols + turned * turnedCols;
    if (count > capacity) { capacity = count; rows = straight; turnedRows = turned; }
  }
  if (!capacity) return null;
  const builds = Math.ceil(quantity / capacity);
  return {bed, w, d, gap, cols, rows, turnedCols, turnedRows, capacity, builds,
    first: Math.min(quantity, capacity), last: quantity - (builds - 1) * capacity};
}

export function platePositions(layout, last = false) {
  const {bed, w, d, gap, cols, rows, turnedCols, turnedRows} = layout;
  let remaining = last ? layout.last : layout.first;
  const lines = [];
  for (let i = 0; i < rows + turnedRows && remaining > 0; i++) {
    const turn = i >= rows, width = turn ? d : w, depth = turn ? w : d;
    const count = Math.min(remaining, turn ? turnedCols : cols);
    lines.push({turn, width, depth, count}); remaining -= count;
  }
  const height = lines.reduce((total, line) => total + line.depth + gap, -gap);
  let y = (bed[1] - height) / 2;
  const positions = [];
  for (const {turn, width, depth, count} of lines) {
    const left = (bed[0] - count * width - (count - 1) * gap) / 2;
    for (let i = 0; i < count; i++) positions.push({x: left + width / 2 + i * (width + gap), y: y + depth / 2, turn});
    y += depth + gap;
  }
  return positions;
}

// Compare the four supported bases using outward triangle normals and the model's lowest plane.
// Downward faces are a geometric guide. Bridging, supports and sliced toolpaths require studio review.
export function inspectBases(vertices, mesh) {
  const axes = ['z', 'x', 'y', 'flip'], dims = [2, 0, 1, 2], signs = [1, 1, 1, -1];
  const result = Object.fromEntries(axes.map(axis => [axis, {contact: 0, downward: 0}]));
  if (mesh.boundary || mesh.nonManifold || mesh.degenerate || mesh.winding || mesh.volume <= 0) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 3) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], vertices[i+k]); hi[k] = Math.max(hi[k], vertices[i+k]);
  }
  const eps = Math.max(...mesh.size) * 1e-6;
  let signed = 0;
  for (let i = 0; i < vertices.length; i += 9) {
    const x=vertices[i], y=vertices[i+1], z=vertices[i+2];
    const bx=vertices[i+3], by=vertices[i+4], bz=vertices[i+5], cx=vertices[i+6], cy=vertices[i+7], cz=vertices[i+8];
    const nx = (by-y)*(cz-z)-(bz-z)*(cy-y), ny = (bz-z)*(cx-x)-(bx-x)*(cz-z), nz = (bx-x)*(cy-y)-(by-y)*(cx-x);
    signed += (x-lo[0])*nx + (y-lo[1])*ny + (z-lo[2])*nz;
    const normals = [nx, ny, nz], len = Math.hypot(nx, ny, nz);
    for (let j = 0; j < axes.length; j++) {
      const k = dims[j], sign = signs[j], low = sign > 0 ? lo[k] : hi[k];
      if (Math.abs(vertices[i+k]-low)<=eps && Math.abs(vertices[i+3+k]-low)<=eps && Math.abs(vertices[i+6+k]-low)<=eps) result[axes[j]].contact += len/2;
      else if (Math.abs(normals[k]) >= len * Math.SQRT1_2) {
        // Keep both winding directions until we know how the whole mesh is oriented.
        const field = normals[k]*sign < 0 ? 'downward' : 'inward';
        result[axes[j]][field] = (result[axes[j]][field] || 0) + len/2;
      }
    }
  }
  for (const base of Object.values(result)) {
    if (signed < 0) base.downward = base.inward || 0;
    delete base.inward;
  }
  return result;
}

export function compareBases(mesh, factor, bed, surfaces) {
  const scaled = mesh.size.map(length => length * factor);
  const candidates = ['z','x','y','flip'].map(axis => {
    const dims = orientedSize(scaled, axis);
    const base = surfaces?.[axis];
    return {axis, height:dims[2], fits:dims[2]<=bed[2]+.0001 && (dims.every((n,i) => n <= bed[i]+.0001)||turnOnBed(dims,bed)),
      downward:base ? base.downward * factor**2 : null, contact:base ? base.contact * factor**2 : null};
  });
  const sorted = [...candidates].sort((a,b) => Number(b.fits)-Number(a.fits) ||
    (surfaces ? Number(b.contact > 0)-Number(a.contact > 0) || a.downward-b.downward : 0) ||
    a.height-b.height || (b.contact || 0)-(a.contact || 0));
  return {candidates, suggested:sorted[0].axis};
}
