import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// The reusable open box has an eight-unit interior width. Convert measured positions once
// so the WebGL objects and the illustrated fallback use the same reference plane.
export function measuredPackingView(fit,plan) {
  const [width,depth,height]=fit.dimensions,unit=8/width;
  const byKey=new Map(plan.pieces.map(piece=>[piece.key,piece]));
  const detailedColumns=Math.max(1,Math.min(16,Math.floor(90/Math.max(1,fit.placements.length))));
  const contents=fit.placements.map(p=>{
    const cols=p.cols||1,rows=p.rows||1,levels=p.levels||1;
    const stepX=(p.stepX??p.width)*unit,stepZ=(p.stepZ??p.depth)*unit,layerStep=(p.layerStep??p.height)*unit;
    return {piece:byKey.get(p.key),x:(p.x-width/2)*unit,y:(p.y||0)*unit,z:(p.z-depth/2)*unit,
      width:p.width*unit,depth:p.depth*unit,height:p.height*unit,turn:p.turn,count:p.count,
      cols,rows,levels,stepX,stepZ,layerStep,compact:cols*rows>detailedColumns,
      spanX:(cols-1)*stepX+p.width*unit,spanZ:(rows-1)*stepZ+p.depth*unit,
      spanY:(levels-1)*layerStep+p.height*unit};
  });
  const groups=new Map();
  let excluded=0;
  for(const row of fit.outside){
    const piece=byKey.get(row.key),design=piece.line;
    excluded+=row.count;
    if(groups.has(design))groups.get(design).count+=row.count;
    else groups.set(design,{piece,count:row.count});
  }
  // Present a few examples beside the tray; the fit report lists every excluded design.
  const samples=Array.from(groups.values()).slice(0,3);
  const step=1.72,tray=samples.length?{x:5.9,z:.36,width:2.55,depth:samples.length*step+.4}:null;
  if(tray)samples.forEach((entry,i)=>{
    entry.x=tray.x;entry.z=tray.z+(i-(samples.length-1)/2)*step;
  });
  return {contents,samples,tray,excluded,wall:height*unit};
}

// An unusually large repeated batch gets one full-size bounding block with examples at its corners.
export function visibleColumns(item) {
  const positions=[];
  const xs=item.compact?new Set([0,item.cols-1]):Array.from({length:item.cols},(_,i)=>i);
  const zs=item.compact?new Set([0,item.rows-1]):Array.from({length:item.rows},(_,i)=>i);
  for(const row of zs)for(const col of xs)positions.push([item.x+col*item.stepX,item.z+row*item.stepZ]);
  return positions;
}

export function makeOutsideTray() {
  const tray=new T.Group();
  const rim=new T.Mesh(new RoundedBoxGeometry(1,.105,1,2,.041),
    new T.MeshStandardMaterial({color:'#a7704d',roughness:.82}));
  const bed=new T.Mesh(new RoundedBoxGeometry(.973,.045,.971,2,.018),
    new T.MeshStandardMaterial({color:'#f0d2b6',roughness:.94}));
  rim.position.y=-.216;bed.position.y=-.151;
  for(const mesh of [rim,bed]){mesh.castShadow=true;mesh.receiveShadow=true;tray.add(mesh);}
  tray.visible=false;
  return tray;
}

function scaledModel(model,bounds,sx,sy,sz,turn,x,y,z) {
  const visual=model.clone(true),center=bounds.getCenter(new T.Vector3());
  visual.position.x-=center.x;
  visual.position.y-=bounds.min.y;
  visual.position.z-=center.z;
  const holder=new T.Group();
  holder.position.set(x,y,z);holder.rotation.y=-turn*Math.PI/180;
  holder.scale.set(sx,sy,sz);holder.add(visual);
  return holder;
}

/** Draw every placed stack to its measured outer bounds without one mesh per ordered copy. */
export function addMeasuredBlock(parent,model,bounds,item,envelope) {
  const size=bounds.getSize(new T.Vector3()),turned=item.turn%180!==0;
  const sx=(turned?item.depth:item.width)/Math.max(.00001,size.x);
  const sz=(turned?item.width:item.depth)/Math.max(.00001,size.z);
  const levels=item.levels,mid=1+Math.floor((levels-2)/2);
  let bands;
  if(item.compact){
    const block=envelope.clone();
    block.scale.set(item.spanX,item.spanY,item.spanZ);
    block.position.set(item.x+(item.cols-1)*item.stepX/2,item.y+item.spanY/2,item.z+(item.rows-1)*item.stepZ/2);
    parent.add(block);bands=[[levels-1,levels]];
  }else{
    // Keep the visible top and bottom copies intact even for a deep stack of thin sheets.
    bands=levels<=4?Array.from({length:levels},(_,i)=>[i,i+1]):[[0,1],[1,mid],[mid,levels-1],[levels-1,levels]];
  }
  for(const [x,z] of visibleColumns(item))for(const [start,end] of bands){
    const h=item.height+(end-start-1)*item.layerStep,sy=h/Math.max(.00001,size.y);
    parent.add(scaledModel(model,bounds,sx,sy,sz,item.turn,x,item.y+.001+start*item.layerStep,z));
  }
}

export function addOutsideSample(parent,model,bounds,item) {
  const size=bounds.getSize(new T.Vector3());
  const s=Math.min(1.94/Math.max(.01,size.x),1.35/Math.max(.01,size.z),.83/Math.max(.01,size.y));
  parent.add(scaledModel(model,bounds,s,s,s,0,item.x,-.124,item.z));
}
