import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fitDrape, referenceNeckCm, sizeNameProfile } from './necklace-fit.js';
import { makeUploadedChainGeometry } from './uploaded-chain-geometry.js';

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

function makeWire(steps,sides,gauge,pointAt) {
  const vertices=[], normals=[], indices=[];
  for (let i=0;i<steps;i++) {
    const [x,y,nx,ny]=pointAt(i);
    for (let j=0;j<sides;j++) {
      const phi=j/sides*Math.PI*2, across=Math.cos(phi), z=Math.sin(phi);
      vertices.push(x+nx*across*gauge,y+ny*across*gauge,z*gauge);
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

function wireRing(rx,ry,gauge,steps,sides) {
  return makeWire(steps,sides,gauge,i=>{
    const a=i/steps*Math.PI*2, c=Math.cos(a), s=Math.sin(a), length=Math.hypot(ry*c,rx*s);
    return [rx*c,ry*s,ry*c/length,rx*s/length];
  });
}

const chainPatterns=new Set(['cable','curb','figaro','ball','paperclip']);
export function resolveChainProfile(value) {
  const source=typeof value==='string'?{pattern:value}:value||{};
  function percent(n,min,max) {
    if (n==null || n==='' || !Number.isFinite(Number(n))) return 100;
    return Math.max(min,Math.min(max,Math.round(Number(n))));
  }
  return {pattern:chainPatterns.has(source.pattern)?source.pattern:'cable',
    width:percent(source.width,65,160),length:percent(source.length,70,180),thickness:percent(source.thickness,70,145)};
}

function chainPattern({pattern,width,length,thickness}) {
  const w=width/100, l=length/100, g=thickness/100;
  if (pattern==='ball') {
    const bead=new T.SphereGeometry(.09,12,8), pin=new T.CylinderGeometry(.023*g,.023*g,.225*l,8);
    bead.scale(w,l,w*g);
    const link=mergeGeometries([bead,pin]); bead.dispose(); pin.dispose();
    return [{link,pitch:.224*l,twist:0}];
  }
  if (pattern==='paperclip') {
    // Two straight parallel rails join semicircular ends. Each neighbour turns through the previous loop.
    const rx=.078*w, ry=.078*l, rail=.151*l;
    const link=makeWire(18,8,.024*g,i=>{
      const top=i<=8, a=top?i*Math.PI/8:Math.PI+(i-9)*Math.PI/8;
      const c=Math.cos(a), s=Math.sin(a), norm=Math.hypot(ry*c,rx*s);
      return [rx*c,(top?rail:-rail)+ry*s,ry*c/norm,rx*s/norm];
    });
    return [{link,pitch:.379*l,twist:-.26},{link,pitch:.379*l,twist:.99}];
  }
  if (pattern==='figaro') {
    const small=wireRing(.083*w,.094*l,.025*g,16,6), long=wireRing(.082*w,.207*l,.025*g,16,6);
    return [{link:small,pitch:.14*l,twist:.58},{link:small,pitch:.14*l,twist:-.55},
      {link:small,pitch:.14*l,twist:.58},{link:long,pitch:.365*l,twist:-.55}];
  }
  if (pattern==='curb') {
    // A flattened, twisted oval presents a broad face when neighbouring links lie together.
    const link=wireRing(.108*w,.139*l,.035*g,16,6), pos=link.attributes.position;
    for (let i=0;i<pos.count;i++) {
      const x=pos.getX(i), y=pos.getY(i);
      pos.setXYZ(i,x+.24*y*w/l,y,pos.getZ(i)*.72+3.2*x*y/l);
    }
    link.computeVertexNormals();
    return [{link,pitch:.151*l,twist:.49},{link,pitch:.151*l,twist:-.61}];
  }
  const link=wireRing(.075*w,.132*l,.022*g,12,5);
  return [{link,pitch:.198*l,twist:-.25},{link,pitch:.198*l,twist:1.06}];
}

export function makeChainGeometry(curve,style='cable',gapCm=0,gapStart=1) {
  const profile=resolveChainProfile(style), pattern=chainPattern(profile);
  const arc=curve.getLength(), available=arc-gapCm;
  const cyclePitch=pattern.reduce((sum,part)=>sum+part.pitch,0);
  const cycles=Math.max(1,Math.round(available/cyclePitch)), count=cycles*pattern.length;
  const totalPitch=cycles*cyclePitch, template=pattern[0].link;
  // Every link within a style has equal topology, including the elongated Figaro link.
  // This lets the photo renderer hide the nape without copying vertex buffers.
  const positions=new Float32Array(count*template.attributes.position.count*3), normals=new Float32Array(positions.length);
  const centres=new Float32Array(count*3), frontLinks=[];
  const indices=new Uint32Array(count*template.index.count);
  const position=new T.Vector3(), dir=new T.Vector3(), up=new T.Vector3(0,1,0), v=new T.Vector3();
  const orient=new T.Quaternion(), twist=new T.Quaternion();
  let cursor=0;
  for (let n=0;n<count;n++) {
    const {link,pitch,twist:angle}=pattern[n%pattern.length];
    const src=link.attributes.position, ns=link.attributes.normal, index=link.index.array;
    let t=(cursor+pitch*.5)/totalPitch*(available/arc);
    cursor+=pitch;
    if (t>=gapStart) t+=gapCm/arc;
    curve.getPointAt(t,position); curve.getTangentAt(t,dir);
    position.toArray(centres,n*3);
    if (position.z>=0) frontLinks.push(n);
    orient.setFromUnitVectors(up,dir).multiply(twist.setFromAxisAngle(up,angle));
    for (let i=0;i<src.count;i++) {
      const offset=(n*src.count+i)*3;
      v.fromBufferAttribute(src,i).applyQuaternion(orient).add(position).toArray(positions,offset);
      v.fromBufferAttribute(ns,i).applyQuaternion(orient).toArray(normals,offset);
    }
    for (let i=0;i<index.length;i++) indices[n*index.length+i]=index[i]+n*src.count;
  }
  for (const link of new Set(pattern.map(part=>part.link))) link.dispose();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
  geometry.setIndex(new T.BufferAttribute(indices,1)); geometry.computeBoundingSphere();
  geometry.userData.centres=centres;
  geometry.userData.frontLinks=frontLinks;
  geometry.userData.chainProfile=profile;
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
    let indices;
    const cosine=Math.cos(band*.12),sine=Math.sin(band*.12);
    if(original.userData.uploadedChain) {
      const all=original.index.array,p=original.attributes.position, kept=new Uint32Array(all.length);
      let count=0;
      for(let i=0;i<all.length;i+=3){
        const a=all[i],b=all[i+1],c=all[i+2];
        if((p.getZ(a)+p.getZ(b)+p.getZ(c))*cosine-(p.getX(a)+p.getX(b)+p.getX(c))*sine<0)continue;
        kept[count++]=a;kept[count++]=b;kept[count++]=c;
      }
      indices=kept.subarray(0,count);
    } else {
      const perLink=original.index.count/(original.userData.centres.length/3);
      let links=original.userData.frontLinks;
      if (band) {
        links=[];
        const centres=original.userData.centres;
        for (let i=0;i<centres.length;i+=3) if (centres[i+2]*cosine-centres[i]*sine>=0) links.push(i/3);
      }
      indices=new Uint32Array(links.length*perLink);
      links.forEach((link,i)=>indices.set(original.index.array.subarray(link*perLink,(link+1)*perLink),i*perLink));
    }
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

export function makeNamePendant(outline, material, sizeMm=32) {
  const pendant=new T.Group(), profile=sizeNameProfile(outline,sizeMm);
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
  return {pendant,anchors,backPoints};
}

export function makeNecklace(outline,material,lengthCm=45,sizeMm=32,neckCm,chainStyle='cable',chainProfile,chainSource) {
  const model=new T.Group();
  model.userData=makeNamePendant(outline,material,sizeMm);
  model.add(model.userData.pendant);
  try {setNecklaceLength(model,material,lengthCm,false,neckCm,chainStyle,chainProfile,chainSource);}
  catch(error){disposeNecklace(model);throw error;}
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

export function setNecklaceLength(model, material, lengthCm, animate=false, neckCm=model.userData.neckCm ?? referenceNeckCm, chainStyle=model.userData.chainStyle, chainProfile,chainSource) {
  const data=model.userData, fit=fitDrape(data.anchors,data.backPoints,lengthCm,neckCm);
  const previous=data.chainProfile, sameStyle=chainStyle===data.chainStyle;
  const selected=chainProfile ?? (sameStyle?previous:null) ?? chainStyle;
  const source=chainSource===undefined&&sameStyle?data.chainSource:chainSource;
  const geometry=source?makeUploadedChainGeometry(fit.curve,source,{gapCm:fit.gapCm,gapStart:fit.segments[0][1]}):makeChainGeometry(fit.curve,selected,fit.gapCm,fit.segments[0][1]);
  if(source)geometry.userData.chainProfile=resolveChainProfile(selected);
  fit.bounds=geometry.boundingSphere.clone();
  fit.pendantBottom=Infinity;
  const p=new T.Vector3(),angle=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),fit.tilt);
  for(const point of data.backPoints){
    p.copy(point).applyQuaternion(angle).add(fit.centre);fit.bounds.expandByPoint(p);
    fit.pendantBottom=Math.min(fit.pendantBottom,p.y);
  }
  const next=geometry.userData.chainProfile;
  const sameLinks=sameStyle && previous && previous.pattern===next.pattern && previous.width===next.width && previous.length===next.length && previous.thickness===next.thickness;
  const move=animate && !source && !data.chainSource && sameLinks && !data.fit.gapCm && !fit.gapCm ? moveLinks(data.chain.geometry,geometry,data.pendant,fit) : null;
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
  data.fit=fit; data.neckCm=neckCm; data.chainStyle=chainStyle; data.chainProfile=next;data.chainSource=source;
  if (wasOnPhoto) usePhotoChain(model,true,previousYaw);
  if (move) move(0);
  else { data.pendant.position.copy(fit.centre); data.pendant.rotation.x=fit.tilt; }
  return move;
}

export function disposeNecklace(model) {
  model.traverse(part => { if (part.isMesh) part.geometry.dispose(); });
}
