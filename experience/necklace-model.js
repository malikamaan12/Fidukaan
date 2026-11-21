import * as T from 'three';
import { fitDrape, referenceNeckCm, sizeNameProfile } from './necklace-fit.js';

export const metals = { gold: '#efc378', silver: '#dce4ef', rose: '#e9ae9c' };
export function finishMetal(material, metal, finish) {
  material.color.set(metals[metal]);
  material.metalness = .93;
  material.roughness = finish === 'satin' ? .48 : .17;
  material.clearcoat = finish === 'satin' ? .08 : .58;
  material.clearcoatRoughness = finish === 'satin' ? .44 : .12;
  material.envMapIntensity = finish === 'satin' ? .94 : 1.25;
}

const point = ([x,y]) => new T.Vector2(x,y);
// A shallow crown across the name gives polished faces moving reflections.
function crown(profile) {
  return { x:.22/Math.max(.7,profile.width), y:.075/Math.max(.4,profile.height) };
}
function depthAt(profile,x,y) {
  const k=crown(profile);
  return -k.x*x*x-k.y*y*y;
}
function extrude(profile) {
  const shapes = profile.polygons.map(([outside,...counters]) => {
    const shape = new T.Shape(outside.map(point));
    shape.holes = counters.map(ring => new T.Path(ring.map(point)));
    return shape;
  });
  const bevel = Math.min(.011,profile.height*.014);
  const geometry = new T.ExtrudeGeometry(shapes,{
    depth:.067, bevelEnabled:true, bevelThickness:bevel, bevelSize:bevel, bevelSegments:2, steps:1
  });
  geometry.translate(0,0,-.0335);
  const positions=geometry.attributes.position, normals=geometry.attributes.normal;
  const k=crown(profile), n=new T.Vector3();
  for (let i=0;i<positions.count;i++) {
    const x=positions.getX(i), y=positions.getY(i);
    positions.setZ(i,positions.getZ(i)-k.x*x*x-k.y*y*y);
    n.fromBufferAttribute(normals,i);
    n.set(n.x+2*k.x*x*n.z,n.y+2*k.y*y*n.z,n.z).normalize();
    normals.setXYZ(i,n.x,n.y,n.z);
  }
  return geometry;
}

// A light bridge behind each separate island supports dots and unjoined letters.
// Use the shortest available gap to the already attached portion of the name.
export function nameBridges(polygons) {
  if (polygons.length < 2) return [];
  const samples = polygons.map(([ring]) => {
    const stride=Math.max(1,Math.ceil(ring.length/34));
    return ring.filter((_,i)=>i%stride===0);
  });
  const attached = new Set([0]), nearest = [], connections = [];
  let last=0;
  while (attached.size < samples.length) {
    let chosen=-1;
    for (let j=0;j<samples.length;j++) {
      if (attached.has(j)) continue;
      let best=nearest[j] || {distance:Infinity};
      for (const a of samples[last]) for (const b of samples[j]) {
        const d=(a[0]-b[0])**2+(a[1]-b[1])**2;
        if (d<best.distance) best={a,b,distance:d};
      }
      nearest[j]=best;
      if (chosen===-1 || best.distance < nearest[chosen].distance) chosen=j;
    }
    connections.push(nearest[chosen]); attached.add(chosen); last=chosen;
  }
  return connections;
}

function wireRing(rx,ry,gauge,steps,sides) {
  const vertices=[], normals=[], indices=[];
  for (let i=0;i<steps;i++) {
    const angle=i/steps*Math.PI*2, c=Math.cos(angle), s=Math.sin(angle);
    const len=Math.hypot(ry*c,rx*s), nx=ry*c/len, ny=rx*s/len;
    for (let j=0;j<sides;j++) {
      const phi=j/sides*Math.PI*2, across=Math.cos(phi), z=Math.sin(phi);
      vertices.push(rx*c+nx*across*gauge,ry*s+ny*across*gauge,z*gauge);
      normals.push(nx*across,ny*across,z);
      const a=i*sides+j, b=((i+1)%steps)*sides+j, d=i*sides+(j+1)%sides, e=((i+1)%steps)*sides+(j+1)%sides;
      indices.push(a,b,d,b,e,d);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setIndex(indices);
  return geometry;
}

function chainGeometry(fit) {
  const curve=fit.curve, arc=curve.getLength(), missing=fit.gapCm/arc;
  const count=Math.max(2,Math.round((arc-fit.gapCm)/.198));
  const link=wireRing(.075,.132,.022,12,5);
  const src=link.attributes.position, ns=link.attributes.normal, index=link.index.array;
  const positions=new Float32Array(count*src.count*3), normals=new Float32Array(positions.length);
  const centres=new Float32Array(count*3), frontLinks=[];
  const indices=new Uint32Array(count*index.length);
  const position=new T.Vector3(), dir=new T.Vector3(), up=new T.Vector3(0,1,0), v=new T.Vector3();
  const orient=new T.Quaternion(), twist=new T.Quaternion();
  for (let n=0;n<count;n++) {
    let t=(n+.5)/count*(1-missing);
    if (t>=fit.segments[0][1]) t+=missing;
    curve.getPointAt(t,position); curve.getTangentAt(t,dir);
    position.toArray(centres,n*3);
    if (position.z>=0) frontLinks.push(n);
    orient.setFromUnitVectors(up,dir).multiply(twist.setFromAxisAngle(up,n%2 ? 1.06 : -.25));
    for (let i=0;i<src.count;i++) {
      const offset=(n*src.count+i)*3;
      v.fromBufferAttribute(src,i).applyQuaternion(orient).add(position).toArray(positions,offset);
      v.fromBufferAttribute(ns,i).applyQuaternion(orient).toArray(normals,offset);
    }
    for (let i=0;i<index.length;i++) indices[n*index.length+i]=index[i]+n*src.count;
  }
  link.dispose();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
  geometry.setIndex(new T.BufferAttribute(indices,1)); geometry.computeBoundingSphere();
  geometry.userData.centres=centres;
  geometry.userData.frontLinks=frontLinks;
  return geometry;
}

// The photograph itself occludes the nape. Render the very same moving links
// and material as the turntable, using only the triangles on the visible side.
export function usePhotoChain(model,enabled,yaw=0) {
  const data=model.userData, chain=data.chain;
  // Only change the occlusion indices when the wearer turns far enough to
  // expose another section of chain. The actual model rotation stays smooth.
  const band=Math.round(yaw/.12);
  if (enabled && data.frontChain && data.frontChain.userData.band!==band) {
    model.remove(data.frontChain); data.frontChain.geometry.dispose(); data.frontChain=null;
  }
  if (enabled && !data.frontChain) {
    const original=chain.geometry, geometry=new T.BufferGeometry();
    geometry.setAttribute('position',original.attributes.position);
    geometry.setAttribute('normal',original.attributes.normal);
    const perLink=original.index.count/(original.userData.centres.length/3);
    let links=original.userData.frontLinks;
    if (band) {
      links=[];
      const centres=original.userData.centres, cosine=Math.cos(band*.12),sine=Math.sin(band*.12);
      for (let i=0;i<centres.length;i+=3) if (centres[i+2]*cosine-centres[i]*sine>=0) links.push(i/3);
    }
    const indices=new Uint32Array(links.length*perLink);
    links.forEach((link,i)=>indices.set(original.index.array.subarray(link*perLink,(link+1)*perLink),i*perLink));
    geometry.setIndex(new T.BufferAttribute(indices,1));
    data.frontChain=new T.Mesh(geometry,chain.material);
    data.frontChain.userData.band=band;
    data.frontChain.name='visible chain on photo';
    model.add(data.frontChain);
  }
  chain.visible=!enabled;
  if (data.frontChain) data.frontChain.visible=enabled;
}

export function necklaceEyelets(profile) {
  const bodies=profile.polygons.map(([outside])=>{
    const ys=outside.map(p=>p[1]);
    return {outside, area:Math.abs(T.ShapeUtils.area(outside.map(point))), minY:Math.min(...ys), maxY:Math.max(...ys)};
  });
  const largest=Math.max(...bodies.map(body=>body.area));
  const line=profile.baseline, band=profile.height*.10;
  const edges=bodies.filter(body=>body.area>=largest*.48 ||
    (body.area>=largest*.018 && body.minY<=line+band && body.maxY>=line-band)).flatMap(body=>body.outside);
  const allEdges=bodies.flatMap(body=>body.outside);
  return [-1,1].map(side=>{
    const end=Math.max(...edges.map(p=>side*p[0]));
    const tips=edges.filter(p=>side*p[0]>=end-profile.width*.20);
    const tip=tips.reduce((best,p)=>side*p[0]+p[1]*.72 > side*best[0]+best[1]*.72 ? p : best);
    // The ring bears on a letter body and clears accents alongside its connection.
    const y=tip[1]+.035;
    let limit=side*tip[0];
    for (const p of allEdges) if (p[1]>=y-.052 && p[1]<=y+.15) limit=Math.max(limit,side*p[0]);
    return { tip, x:side*(limit+.074), y, side };
  });
}

export function makeNecklace(outline, material, lengthCm=45, sizeMm=32, neckCm) {
  const model=new T.Group(), pendant=new T.Group(), profile=sizeNameProfile(outline,sizeMm);
  model.add(pendant);
  const add=(geometry) => { const mesh=new T.Mesh(geometry,material); pendant.add(mesh); return mesh; };
  const letters=add(extrude(profile)); letters.name='name pendant';
  function bridge(a,b,radius,z) {
    const start=new T.Vector3(a[0],a[1],z+depthAt(profile,...a));
    const end=new T.Vector3(b[0],b[1],z+depthAt(profile,...b));
    const v=new T.Vector3().subVectors(end,start), length=v.length();
    if (length < .0001) return;
    const pin=add(new T.CylinderGeometry(radius,radius,length+radius*1.5,8));
    pin.position.lerpVectors(start,end,.5);
    pin.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.divideScalar(length));
  }
  const gauge=Math.min(.017,profile.height*.025);
  for (const {a,b} of nameBridges(profile.polygons)) bridge(a,b,gauge,-.028);
  const anchors=necklaceEyelets(profile).map(({tip,x,y,side}) => {
    const eye = new T.Vector3(x,y,depthAt(profile,...tip));
    bridge(tip,[eye.x-side*.033,eye.y-.027],.019,-.008);
    const ring=add(wireRing(.056,.066,.014,20,8));
    ring.position.copy(eye); ring.rotation.z=-side*.35;
    return eye.clone().add(new T.Vector3(side*.021,.058,0));
  });
  const backPoints=profile.polygons.flatMap(([outer])=>outer.map(([x,y])=>new T.Vector3(x,y,depthAt(profile,x,y)-.05)));
  model.userData={ pendant, anchors, backPoints };
  setNecklaceLength(model,material,lengthCm,false,neckCm);
  return model;
}

// Move each rigid link along the drape. Sampling the currently displayed centres
// lets a second length choice interrupt the movement without jumping back.
function moveLinks(previous, geometry, pendant, fit) {
  const old=previous.userData.centres, current=geometry.userData.centres, target=current.slice();
  const count=current.length/3, oldCount=old.length/3, offsets=new Float32Array(current.length);
  for (let i=0;i<count;i++) {
    const from=Math.max(0,Math.min(oldCount-1,(i+.5)*oldCount/count-.5));
    const lo=Math.floor(from), hi=Math.ceil(from), t=from-lo;
    for (let axis=0;axis<3;axis++) {
      offsets[i*3+axis]=(1-t)*old[lo*3+axis]+t*old[hi*3+axis]-target[i*3+axis];
    }
  }
  const position=geometry.attributes.position, end=position.array.slice(), stride=end.length/count;
  const start=pendant.position.clone(), tilt=pendant.rotation.x;
  position.setUsage(T.DynamicDrawUsage);
  return progress=>{
    for (let i=0;i<count;i++) {
      const k=i*3, rest=1-progress, dx=offsets[k]*rest, dy=offsets[k+1]*rest, dz=offsets[k+2]*rest;
      current[k]=target[k]+dx; current[k+1]=target[k+1]+dy; current[k+2]=target[k+2]+dz;
      for (let j=i*stride,last=j+stride;j<last;j+=3) {
        position.array[j]=end[j]+dx; position.array[j+1]=end[j+1]+dy; position.array[j+2]=end[j+2]+dz;
      }
    }
    position.needsUpdate=true;
    pendant.position.lerpVectors(start,fit.centre,progress);
    pendant.rotation.x=tilt+(fit.tilt-tilt)*progress;
  };
}

export function setNecklaceLength(model, material, lengthCm, animate=false, neckCm=model.userData.neckCm ?? referenceNeckCm) {
  const data=model.userData, fit=fitDrape(data.anchors,data.backPoints,lengthCm,neckCm);
  const geometry=chainGeometry(fit);
  const move=animate && data.chain && !data.fit.gapCm && !fit.gapCm ? moveLinks(data.chain.geometry,geometry,data.pendant,fit) : null;
  const wasOnPhoto=data.frontChain?.visible,previousYaw=(data.frontChain?.userData.band||0)*.12;
  if (data.frontChain) {
    model.remove(data.frontChain); data.frontChain.geometry.dispose(); data.frontChain=null;
  }
  if (data.chain) {
    data.chain.geometry.dispose();
    data.chain.geometry=geometry;
  } else {
    data.chain=new T.Mesh(geometry,material);
    data.chain.name='linked chain'; model.add(data.chain);
  }
  data.fit=fit; data.neckCm=neckCm;
  if (wasOnPhoto) usePhotoChain(model,true,previousYaw);
  if (move) move(0);
  else { data.pendant.position.copy(fit.centre); data.pendant.rotation.x=fit.tilt; }
  return move;
}

export function disposeNecklace(model) {
  model.traverse(part => { if (part.isMesh) part.geometry.dispose(); });
}
