import { binarySTL } from './print-geometry.js';
import { platePositions } from '../lib/print-layout.js';
export { inspectBases } from '../lib/print-layout.js';

// Limit generated meshes separately from the single model intake limit.
export const plateTriangleLimit = 1000000;

export const platePreviewLimit = 200000;
export function platePreview(points, layout, last) {
  const count=last?layout.last:layout.first;
  if (!points.length || !count || points.length/9 * count > platePreviewLimit) throw Error('plateLimit');
  const vertices=new Float32Array(points.length*count);
  let index=0;
  for(const {x,y,turn} of platePositions(layout,last)) {
    const cx=x-layout.bed[0]/2, cy=y-layout.bed[1]/2;
    for(let i=0;i<points.length;i+=3) {
      vertices[index++]=cx+(turn?-points[i+1]:points[i]);
      vertices[index++]=cy+(turn?points[i]:points[i+1]);
      vertices[index++]=points[i+2];
    }
  }
  return vertices;
}

export function plateSTL(points, layout, last) {
  const copies = last ? layout.last : layout.first, faces = points.length / 9;
  if (!faces || !Number.isInteger(faces) || !copies || faces*copies > plateTriangleLimit) throw Error('plateLimit');
  const placements = platePositions(layout,last);
  const source = new DataView(binarySTL(points));
  const output = new DataView(new ArrayBuffer(84+faces*copies*50));
  output.setUint32(80,faces*copies,true);
  let out = 84;
  for (const {x,y,turn} of placements) {
    for (let face=0; face<faces; face++,out+=50) {
      const start=84+face*50;
      for (let component=0; component<4; component++) {
        const offset=component*12, isPoint=component>0;
        const px=source.getFloat32(start+offset,true), py=source.getFloat32(start+offset+4,true);
        output.setFloat32(out+offset,(turn?-py:px)+(isPoint?x:0),true);
        output.setFloat32(out+offset+4,(turn?px:py)+(isPoint?y:0),true);
        output.setFloat32(out+offset+8,source.getFloat32(start+offset+8,true),true);
      }
    }
  }
  return new Blob([output.buffer],{type:'application/octet-stream'});
}

let lastFootprint;
function footprint(points,w,d) {
  if (lastFootprint?.source===points) return lastFootprint.image;
  const image=document.createElement('canvas'), scale=256/Math.max(w,d);
  image.width=Math.max(1,Math.ceil(w*scale));image.height=Math.max(1,Math.ceil(d*scale));
  const ctx=image.getContext('2d');
  ctx.setTransform(image.width/w,0,0,-image.height/d,image.width/2,image.height/2);
  ctx.fillStyle='#e6f039';
  for(let i=0;i<points.length;) {
    ctx.beginPath();
    const end=Math.min(i+9*2048,points.length);
    for(;i<end;i+=9) {
      const ax=points[i],ay=points[i+1],bx=points[i+3],by=points[i+4],cx=points[i+6],cy=points[i+7];
      const cross=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if(!cross)continue;
      ctx.moveTo(ax,ay);
      if(cross>0){ctx.lineTo(bx,by);ctx.lineTo(cx,cy);}else{ctx.lineTo(cx,cy);ctx.lineTo(bx,by);}
      ctx.closePath();
    }
    ctx.fill();
  }
  lastFootprint={source:points,image};
  return image;
}

export function drawPlate(canvas,points,layout,last) {
  const [bw,bd]=layout.bed, css=Math.max(180,canvas.clientWidth||320), ratio=Math.min(window.devicePixelRatio||1,2);
  canvas.style.aspectRatio=bw+' / '+bd;
  canvas.width=Math.round(css*ratio);canvas.height=Math.round(canvas.width*bd/bw);
  const ctx=canvas.getContext('2d'), scale=canvas.width/bw;
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.fillStyle='#1d292b';ctx.fillRect(0,0,bw,bd);
  ctx.strokeStyle='#435453';ctx.lineWidth=.6/scale;ctx.beginPath();
  for(let x=10;x<bw;x+=10){ctx.moveTo(x,0);ctx.lineTo(x,bd);}
  for(let y=10;y<bd;y+=10){ctx.moveTo(0,bd-y);ctx.lineTo(bw,bd-y);}
  ctx.stroke();
  const image=footprint(points,layout.w,layout.d);
  for(const {x,y,turn} of platePositions(layout,last)) {
    ctx.save();ctx.translate(x,bd-y);if(turn)ctx.rotate(-Math.PI/2);
    ctx.drawImage(image,-layout.w/2,-layout.d/2,layout.w,layout.d);ctx.restore();
  }
}
