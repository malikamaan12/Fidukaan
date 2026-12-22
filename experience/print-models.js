// Studio display meshes. Dimensions are in scene units, never used for quoting.
import * as T from 'three';
import {desktop} from './print-desktop.js';
import {batch} from './satin.js';
import panels from './falcon-outlines.json' with {type:'json'};
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const both = [-1,1];
function mesh(group, geo, finish, position=[0,0,0]) {
  const mat = finish.isMaterial ? finish : new T.MeshStandardMaterial({
    color:finish, roughness:.42, side:T.DoubleSide
  });
  const item = new T.Mesh(geo,mat);
  item.position.set(...position);
  group.add(item);
  return item;
}
function oval(group, color, p, x, y=x, z=x) {
  const small=Math.max(x,y,z)<.055;
  const part=mesh(group,new T.SphereGeometry(1,small?18:52,small?12:34),color,p);
  part.scale.set(x,y,z);
  return part;
}
function soft(group, color, p, w,h,d,r=.025) {
  return mesh(group,new RoundedBoxGeometry(w,h,d,5,r),color,p);
}
function base(group, color, y,r,h,top=r) {
  const b=Math.min(.018,h*.22,r*.1,top*.1),lo=-h/2,hi=h/2;
  const profile=[[0,lo],[r-b,lo],[r-b*.29,lo+b*.29],[r,lo+b],[top,hi-b],[top-b*.29,hi-b*.29],[top-b,hi],[0,hi]];
  return mesh(group,new T.LatheGeometry(profile.map(([u,v])=>new T.Vector2(u,v)),128),color,[0,y,0]);
}
function falcon(g) {
  // The fixture and the wall projection are separate. The latter uses Dukaan's wing artwork.
  const shell='#f5e6ce';
  soft(g,shell,[0,0,-.407],.53,1.09,.098,.037);
  soft(g,shell,[0,0,.459],.486,.99,.057,.025);
  // Simplified silhouettes sampled from the Falcon project's four panel meshes.
  // Half-millimetre coordinates omit assembly tabs and internal mechanical details.
  function addPanel(contours,axis,sign) {
    const [outer,...holes]=contours.map(ring=>ring.map(([u,v])=>new T.Vector2(u/200,v/200)));
    const shape=new T.Shape(outer);
    for(const hole of holes) shape.holes.push(new T.Path(hole));
    const geo=new T.ExtrudeGeometry(shape,{depth:.014,bevelEnabled:true,bevelSize:.0007,bevelThickness:.001,bevelSegments:2});
    const panel=mesh(g,geo,shell);
    panel.rotation.x=-Math.PI/2;
    if(axis==='x'){
      panel.rotation.order='ZXY';
      panel.rotation.z=-Math.PI/2;
      panel.position.x=.229;
      if(sign<0) {panel.scale.z=-1;panel.position.x=-.229;}
    }else{
      panel.position.y=sign*.476;
      panel.scale.z=sign;
    }
    panel.scale.y=.927;
    panel.position.z=.464;
  }
  for(const d of both) addPanel(panels.right,'x',d);
  addPanel(panels.top,'y',1);
  addPanel(panels.bottom,'y',-1);
  for(const d of both)for(const sign of both)soft(g,shell,[d*.23,sign*.469,.028],.029,.033,.856,.012);
  const glow=new T.MeshBasicMaterial({color:'#ffe19b'});
  const light=new T.PointLight('#ffac4d',.5,1.9);
  light.position.z=.13;
  g.add(light);
  oval(g,glow,[0,0,.489],.048,.048,.012);
  base(g,shell,0,.065,.863).rotation.x=Math.PI/2;
  oval(g,glow,[0,0,.371],.06);
}
export const builders={...desktop,'falcon-wall-projection-lamp':falcon};

export function buildPiece(sku) {
  const g=new T.Group();
  builders[sku](g);
  if(Object.hasOwn(desktop,sku))batch(g);
  g.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});
  const box=new T.Box3().setFromObject(g);
  g.position.sub(box.getCenter(new T.Vector3()));
  return g;
}
