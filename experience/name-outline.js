import { contours } from 'd3-contour';
import { letteringDirection } from './gift-artwork.js';

export const necklaceFont = '"Dukaan Names", Georgia, Tahoma, serif';

// Reduce sub-pixel samples before triangulating. Splitting closed rings at a
// distant vertex keeps small counters and isolated Arabic marks intact.
function simplifyRing(closed) {
  const ring = closed.slice(0, -1);
  if (ring.length < 5) return ring;
  let opposite = 1, far = 0;
  for (let i = 1; i < ring.length; i++) {
    const d = (ring[i][0]-ring[0][0])**2 + (ring[i][1]-ring[0][1])**2;
    if (d > far) { far = d; opposite = i; }
  }
  const keep = new Set([0, opposite, ring.length]);
  const spans = [[0, opposite], [opposite, ring.length]];
  while (spans.length) {
    const [a,b] = spans.pop(), [x,y] = closed[a];
    const dx = closed[b][0]-x, dy = closed[b][1]-y, length = dx*dx + dy*dy;
    let max = .45**2, split = -1;
    for (let i = a+1; i < b; i++) {
      const px = closed[i][0]-x, py = closed[i][1]-y;
      const t = length ? Math.max(0,Math.min(1,(px*dx+py*dy)/length)) : 0;
      const d = (px-t*dx)**2 + (py-t*dy)**2;
      if (d > max) { max = d; split = i; }
    }
    if (split !== -1) { keep.add(split); spans.push([a,split],[split,b]); }
  }
  const reduced = ring.filter((_,i) => keep.has(i));
  return reduced.length >= 3 ? reduced : ring;
}

export function traceName(alpha, width, height, baseline) {
  const regions = contours().size([width,height]).contour(alpha,115).coordinates;
  if (!regions.length) return null;
  const outlines = regions.map(region => region.map(simplifyRing));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [outer] of outlines) for (const [x,y] of outer) {
    minX=Math.min(minX,x); maxX=Math.max(maxX,x); minY=Math.min(minY,y); maxY=Math.max(maxY,y);
  }
  const w = maxX-minX, h = maxY-minY, scale = Math.min(2.68/w, .97/h);
  const cx = (minX+maxX)/2, cy = (minY+maxY)/2;
  const polygons = outlines.map(region => region.map(ring => ring.map(([x,y]) => [(x-cx)*scale,(cy-y)*scale])));
  return { polygons, width:w*scale, height:h*scale, baseline:Number.isFinite(baseline) ? (cy-baseline)*scale : 0 };
}

export function shapeName(canvas, value, family=necklaceFont) {
  let ctx = canvas.getContext('2d', { willReadFrequently:true });
  const rtl = letteringDirection(value) === 'rtl';
  const prepare = (pixels) => {
    ctx.font = pixels+'px '+family; ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  };
  let px = 160;
  prepare(px);
  let metrics = ctx.measureText(value);
  const length = metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight;
  if (length > 1280) { px *= 1280/length; prepare(px); metrics=ctx.measureText(value); }
  const pad = 7, w=Math.ceil(metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight)+pad*2;
  const h=Math.ceil(metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent)+pad*2;
  canvas.width=Math.max(w,1); canvas.height=Math.max(h,1); prepare(px);
  const x=pad+metrics.actualBoundingBoxLeft, y=pad+metrics.actualBoundingBoxAscent;
  ctx.lineWidth = px*(rtl ? .008 : .018); ctx.lineJoin='round';
  ctx.strokeText(value,x,y); ctx.fillText(value,x,y);
  const {data} = ctx.getImageData(0,0,canvas.width,canvas.height);
  const alpha = new Uint8Array(canvas.width*canvas.height);
  for (let i=0;i<alpha.length;i++) alpha[i]=data[i*4+3];
  return traceName(alpha,canvas.width,canvas.height,y);
}
