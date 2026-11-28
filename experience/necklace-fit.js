import { BufferGeometry, Curve, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshPhysicalMaterial, RepeatWrapping, Vector3 } from 'three';

// One scene unit is one centimetre. The tape passes through the section at y=0.
export const referenceNeckCm=34;
const sections = [
  [-26.2,9.0,6.36], [-26,9.13,6.47], [-21,10.35,6.70], [-15.4,12.6,7.15], [-13,14.7,7.43], [-10.2,16.0,7.5],
  [-8.6,15.8,7.38], [-7.1,14.4,7.12], [-5.5,11.6,6.75], [-3.5,8.55,6.19],
  [-1.7,6.43,5.50], [0,5.58,5.24], [1.55,5.32,5.21], [3.65,5.33,5.23],
  [4.05,5.26,5.16], [4.24,5.04,4.94]
];
const neckRadii=sections.find(([y])=>y===0);
function referenceRadius(y, axis) {
  const last = sections.length-1;
  if (y <= sections[0][0]) return sections[0][axis];
  if (y >= sections[last][0]) return sections[last][axis];
  const i = sections.findIndex(row => row[0] >= y)-1;
  const a=sections[i], b=sections[i+1], prev=sections[Math.max(i-1,0)], next=sections[Math.min(i+2,last)];
  const span=b[0]-a[0], t=(y-a[0])/span, u=1-t;
  const da=(b[axis]-prev[axis])/(b[0]-prev[0]), db=(next[axis]-a[axis])/(next[0]-a[0]);
  return u*u*(1+2*t)*a[axis] + t*t*(1+2*u)*b[axis] + t*u*span*(u*da-t*db);
}
function radiusAt(y,axis,neckCm) {
  return referenceRadius(y,axis)+neckRadii[axis]*(neckCm/referenceNeckCm-1);
}
export function neckWidthAtTape(neckCm=referenceNeckCm) {
  return 2*radiusAt(0,1,neckCm);
}
export function bustFront(x,y,neckCm=referenceNeckCm) {
  const rx=radiusAt(y,1,neckCm), rz=radiusAt(y,2,neckCm);
  return rz*Math.sqrt(Math.max(0,1-(x/rx)**2));
}

function fabricWeave() {
  const side=64, data=new Uint8Array(side*side*4);
  for (let y=0;y<side;y++) for (let x=0;x<side;x++) {
    const warp=Math.cos(x*Math.PI/4), weft=Math.cos(y*Math.PI/4);
    const top=(Math.floor(x/8)+Math.floor(y/8))%2 ? .66*warp+.34*weft : .34*warp+.66*weft;
    const i=(y*side+x)*4;
    data[i]=data[i+1]=data[i+2]=Math.round(128+80*top); data[i+3]=255;
  }
  const texture=new DataTexture(data,side,side);
  texture.wrapS=texture.wrapT=RepeatWrapping; texture.repeat.set(36,22);
  texture.generateMipmaps=true; texture.minFilter=LinearMipmapLinearFilter; texture.magFilter=LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

function bustGeometry(neckCm,bottom=sections[0][0]) {
  const sides=88, stride=sides+1, positions=[], uv=[], indices=[];
  const usualBase=sections[0][0],top=sections.at(-1)[0];
  const levels=Array.from({length:93},(_,i)=>usualBase+(top-usualBase)*i/92);
  if(bottom<usualBase)levels.push(bottom);
  levels.push(0); levels.sort((a,b)=>a-b);
  const rows=levels.length-1;
  for (let row=0;row<=rows;row++) {
    const y=levels[row], rx=radiusAt(y,1,neckCm), rz=radiusAt(y,2,neckCm);
    const topSlope=Math.max(0,(y-2.25)/(top-2.25))**2*.72;
    for (let col=0;col<=sides;col++) {
      const angle=2*Math.PI*(col/sides-.5);
      positions.push(rx*Math.sin(angle),y-topSlope*Math.cos(angle),rz*Math.cos(angle));
      uv.push(col/sides,(y-bottom)/(top-bottom));
      if (row===rows || col===sides) continue;
      const a=row*stride+col;
      indices.push(a,a+1,a+stride,a+1,a+stride+1,a+stride);
    }
  }
  // Duplicate the rim for a clean transition between the fabric face and the flat end.
  for (const [row,y] of [[0,bottom],[rows,top]]) {
    const start=positions.length/3;
    positions.push(...positions.slice(row*stride*3,(row*stride+sides)*3),0,y,0);
    for (let i=0;i<sides;i++) {
      const next=(i+1)%sides;
      const angle=2*Math.PI*(i/sides-.5);
      uv.push(.5+Math.sin(angle)*.24,.5+Math.cos(angle)*.24);
      indices.push(start+i,start+(row?next:sides),start+(row?sides:next));
    }
    uv.push(.5,.5);
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const normals=geometry.attributes.normal, a=new Vector3(), b=new Vector3();
  for (let row=0;row<=rows;row++) {
    const first=row*stride, last=first+sides;
    a.fromBufferAttribute(normals,first).add(b.fromBufferAttribute(normals,last)).normalize();
    normals.setXYZ(first,a.x,a.y,a.z); normals.setXYZ(last,a.x,a.y,a.z);
  }
  return geometry;
}
export function makeDisplayBust(neckCm=referenceNeckCm) {
  const material=new MeshPhysicalMaterial({color:'#302e40',roughness:.90,metalness:0,
    sheen:.24,sheenRoughness:.88,sheenColor:'#514a5c',envMapIntensity:.34,bumpMap:fabricWeave(),bumpScale:.018});
  const bust=new Mesh(bustGeometry(neckCm),material); bust.name='Display neck'; bust.userData.solidBackdrop=true;
  bust.userData.neckCm=neckCm;bust.userData.bottom=sections[0][0];
  return bust;
}
export function resizeDisplayBust(bust,neckCm,pendantBottom=0) {
  const bottom=Math.min(sections[0][0],Math.floor(pendantBottom-3));
  if(bust.userData.neckCm===neckCm&&bust.userData.bottom===bottom)return;
  const previous=bust.geometry;
  bust.geometry=bustGeometry(neckCm,bottom);previous.dispose();
  bust.userData.neckCm=neckCm;bust.userData.bottom=bottom;
}

// Retain the normal framing across stock lengths. If a necklace is longer than
// that view, first recenter it and then enlarge the frame for 360° rotation.
export function necklaceDisplayFrame(fit,neckCm,onBust) {
  const extra=Math.max(0,referenceNeckCm-neckCm)*.43,wide=neckCm/Math.PI*1.28+3;
  const width=onBust?Math.max(25,wide):Math.max(22.9+extra,wide);
  const height=onBust?21.2+extra:Math.max(23.4+extra,wide);
  const centre=new Vector3(0,-((onBust?4.45:5)+extra*.54),onBust?1.8:1.45);
  const bounds=fit.bounds.clone();
  if(onBust)bounds.expandByPoint(new Vector3(0,sections.at(-1)[0],0));
  const radius=bounds.radius*1.07+.22,half=Math.max(Math.min(width,height)/2,radius);
  const distance=centre.distanceTo(bounds.center);
  if(distance>0)centre.lerp(bounds.center,Math.max(0,1-(half-radius)/distance));
  return {position:centre.negate(),width:Math.max(width,2*half),height:Math.max(height,2*half)};
}

export function sizeNameProfile(profile, sizeMm) {
  const scale=sizeMm/10/Math.max(profile.width,profile.height);
  return {
    width:profile.width*scale, height:profile.height*scale, baseline:profile.baseline*scale,
    polygons:profile.polygons.map(rings=>rings.map(ring=>ring.map(([x,y])=>[x*scale,y*scale])))
  };
}

// Each branch climbs from its own jump ring to the nape, following the elliptical
// surface. Arc length is measured along the links, including the span across the pendant.
class Drape extends Curve {
  constructor(ends,neckCm) {
    super();
    this.arcLengthDivisions=240;
    this.neckCm=neckCm;
    this.nape=Math.min(1.25,Math.max(0,-Math.max(ends[0].y,ends[1].y))*.5);
    this.ends=ends.map(end=>{
      const angle=Math.asin(Math.max(-1,Math.min(1,end.x/(radiusAt(end.y,1,neckCm)+.095))));
      const clearance=end.z-(radiusAt(end.y,2,neckCm)+.095)*Math.cos(angle);
      return {end,angle,clearance};
    });
  }
  getPoint(t,target=new Vector3()) {
    const left=t<=.5, branch=this.ends[left?0:1], towardBack=left?2*t:2*(1-t);
    const front=1-towardBack, angle=branch.angle+((left?-Math.PI:Math.PI)-branch.angle)*towardBack;
    const y=this.nape+(branch.end.y-this.nape)*front**2.4;
    return target.set((radiusAt(y,1,this.neckCm)+.095)*Math.sin(angle), y,
      (radiusAt(y,2,this.neckCm)+.095)*Math.cos(angle)+branch.clearance*front**18);
  }
}

export function fitDrape(anchors, backPoints, lengthCm, neckCm=referenceNeckCm) {
  function at(y) {
    const tilt=Math.atan((bustFront(0,y+.05,neckCm)-bustFront(0,y-.05,neckCm))/.1);
    const angleCos=Math.cos(tilt), angleSin=Math.sin(tilt);
    let z=bustFront(0,y,neckCm)+.13;
    // Keep the back of the lettering above the curved stand, even for tall initials.
    for (const p of backPoints) {
      const py=y+angleCos*p.y-angleSin*p.z, dz=angleSin*p.y+angleCos*p.z;
      z=Math.max(z,bustFront(p.x,py,neckCm)-dz+.085);
    }
    const centre=new Vector3(0,y,z);
    const ends=anchors.map(p=>new Vector3(p.x,y+angleCos*p.y-angleSin*p.z,z+angleSin*p.y+angleCos*p.z));
    const curve=new Drape(ends,neckCm);
    return {centre,tilt,curve,length:curve.getLength()+ends[0].distanceTo(ends[1]),gapCm:0,segments:[[0,1]]};
  }
  // At collar height the two attachments can straddle the tape plane. Levelling
  // the higher eyelet alone would falsely reject some tall or asymmetrical names.
  let low=-lengthCm*.55, high=-(anchors[0].y+anchors[1].y)*.5, fit=at(high);
  const tolerance=.008;
  if (Math.abs(fit.length-lengthCm)<tolerance) return fit;
  if (fit.length>lengthCm) {
    // Hang the available metal from the pendant and leave the missing arc at the nape.
    const arc=fit.curve.getLength(), half=fit.curve.arcLengthDivisions/2;
    const napeFraction=fit.curve.getLengths()[half]/arc;
    fit.gapCm=fit.length-lengthCm;
    const cut=fit.gapCm/(2*arc);
    fit.segments=[[0,napeFraction-cut],[napeFraction+cut,1]];
    fit.length=lengthCm;
    return fit;
  }
  for (let i=0;i<18;i++) {
    const y=(low+high)/2;
    fit=at(y);
    if (Math.abs(fit.length-lengthCm)<tolerance) break;
    if (fit.length>lengthCm) low=y;
    else high=y;
  }
  return fit;
}
