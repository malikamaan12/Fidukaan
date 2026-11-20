import { BufferGeometry, Curve, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshPhysicalMaterial, RepeatWrapping, Vector3 } from 'three';

// The display and jewellery share centimetres. At y=0 the neck circumference is 34 cm.
const sections = [
  [-15.6,12.0,6.95], [-15.4,12.6,7.15], [-13,14.7,7.43], [-10.2,16.0,7.5],
  [-8.6,15.8,7.38], [-7.1,14.4,7.12], [-5.5,11.6,6.75], [-3.5,8.55,6.19],
  [-1.7,6.43,5.50], [0,5.58,5.24], [1.55,5.32,5.21], [3.65,5.33,5.23],
  [4.05,5.26,5.16], [4.24,5.04,4.94]
];
function radiusAt(y, axis) {
  const last = sections.length-1;
  if (y <= sections[0][0]) return sections[0][axis];
  if (y >= sections[last][0]) return sections[last][axis];
  const i = sections.findIndex(row => row[0] >= y)-1;
  const a=sections[i], b=sections[i+1], prev=sections[Math.max(i-1,0)], next=sections[Math.min(i+2,last)];
  const span=b[0]-a[0], t=(y-a[0])/span, u=1-t;
  const da=(b[axis]-prev[axis])/(b[0]-prev[0]), db=(next[axis]-a[axis])/(next[0]-a[0]);
  return u*u*(1+2*t)*a[axis] + t*t*(1+2*u)*b[axis] + t*u*span*(u*da-t*db);
}
export function bustFront(x,y) {
  const rx=radiusAt(y,1), rz=radiusAt(y,2);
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

export function makeDisplayBust() {
  const sides=88, stride=sides+1, rows=62, positions=[], uv=[], indices=[];
  const bottom=sections[0][0], top=sections.at(-1)[0];
  for (let row=0;row<=rows;row++) {
    const y=bottom+(top-bottom)*row/rows, rx=radiusAt(y,1), rz=radiusAt(y,2);
    const topSlope=Math.max(0,(y-2.25)/(top-2.25))**2*.72;
    for (let col=0;col<=sides;col++) {
      const angle=2*Math.PI*(col/sides-.5);
      positions.push(rx*Math.sin(angle),y-topSlope*Math.cos(angle),rz*Math.cos(angle));
      uv.push(col/sides,row/rows);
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
  const material=new MeshPhysicalMaterial({color:'#302e40',roughness:.90,metalness:0,
    sheen:.24,sheenRoughness:.88,sheenColor:'#514a5c',envMapIntensity:.34,bumpMap:fabricWeave(),bumpScale:.018});
  const bust=new Mesh(geometry,material); bust.name='34 cm display neck';
  return bust;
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
  constructor(ends) {
    super();
    this.arcLengthDivisions=240;
    this.ends=ends.map(end=>{
      const angle=Math.asin(Math.max(-1,Math.min(1,end.x/(radiusAt(end.y,1)+.095))));
      const clearance=end.z-(radiusAt(end.y,2)+.095)*Math.cos(angle);
      return {end,angle,clearance};
    });
  }
  getPoint(t,target=new Vector3()) {
    const left=t<=.5, branch=this.ends[left?0:1], towardBack=left?2*t:2*(1-t);
    const front=1-towardBack, angle=branch.angle+((left?-Math.PI:Math.PI)-branch.angle)*towardBack;
    const y=1.25+(branch.end.y-1.25)*front**2.4;
    return target.set((radiusAt(y,1)+.095)*Math.sin(angle), y,
      (radiusAt(y,2)+.095)*Math.cos(angle)+branch.clearance*front**18);
  }
}

export function fitDrape(anchors, backPoints, lengthCm) {
  function at(y) {
    const tilt=Math.atan((bustFront(0,y+.05)-bustFront(0,y-.05))/.1);
    const angleCos=Math.cos(tilt), angleSin=Math.sin(tilt);
    let z=bustFront(0,y)+.13;
    // Keep the back of the lettering above the curved stand, even for tall initials.
    for (const p of backPoints) {
      const py=y+angleCos*p.y-angleSin*p.z, dz=angleSin*p.y+angleCos*p.z;
      z=Math.max(z,bustFront(p.x,py)-dz+.085);
    }
    const centre=new Vector3(0,y,z);
    const ends=anchors.map(p=>new Vector3(p.x,y+angleCos*p.y-angleSin*p.z,z+angleSin*p.y+angleCos*p.z));
    const curve=new Drape(ends);
    return {centre,tilt,curve,length:curve.getLength()+ends[0].distanceTo(ends[1])};
  }
  let low=-17, high=.4, fit;
  for (let i=0;i<15;i++) {
    const y=(low+high)/2;
    fit=at(y);
    if (Math.abs(fit.length-lengthCm)<.008) break;
    if (fit.length>lengthCm) low=y;
    else high=y;
  }
  return fit;
}
