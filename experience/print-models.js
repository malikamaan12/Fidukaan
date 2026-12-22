// Low-poly display meshes only. Dimensions are in scene units, never used for quoting.
import * as T from 'three';
import panels from './falcon-outlines.json' with {type:'json'};
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const tau = Math.PI * 2;
const {sin,cos,exp,pow} = Math;
const vector = ([x,y,z]) => new T.Vector3(x,y,z);
const both = [-1,1];
const ivory = '#faf1db', blue = '#123cb8', peach = '#f78f85', ink = '#231714';

function mesh(group, geo, finish, position=[0,0,0]) {
  const mat = finish.isMaterial ? finish : new T.MeshStandardMaterial({
    color:finish, roughness:.64, side:T.DoubleSide
  });
  const item = new T.Mesh(geo,mat);
  item.position.set(...position);
  group.add(item);
  return item;
}
function oval(group, color, p, x, y=x, z=x) {
  const part=mesh(group,new T.SphereGeometry(1,36,24),color,p);
  part.scale.set(x,y,z);
  return part;
}
function soft(group, color, p, w,h,d,r=.025) {
  return mesh(group,new RoundedBoxGeometry(w,h,d,3,r),color,p);
}
function base(group, color, y,r,h,top=r) {
  return mesh(group,new T.CylinderGeometry(top,r,h,96),color,[0,y,0]);
}
function line(group,color,points,radius) {
  const curve=new T.CatmullRomCurve3(points.map(vector));
  return mesh(group,new T.TubeGeometry(curve,48,radius,10),color);
}
function surface(group,color,point,around=120,rings=52) {
  const xyz=[],faces=[];
  for(let i=0;i<=rings;i++)for(let j=0;j<around;j++){
    xyz.push(...point(tau*j/around,i/rings));
    if(i===rings)continue;
    const a=i*around+j,b=i*around+(j+1)%around;
    faces.push(a,a+around,b,b,a+around,b+around);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return mesh(group,geometry,color);
}

// A closed lip, hollow neck and a separate inside surface stay visible from above.
function vessel(group,color,height,profile,thickness=.036) {
  const mat = new T.MeshStandardMaterial({color,roughness:.58,side:T.DoubleSide});
  const point=(a,t,d)=>{const r=profile(a,t)-d;return [r*cos(a),height*t,r*sin(a)]};
  surface(group,mat,(a,t)=>point(a,t,0),180);
  surface(group,mat,(a,t)=>point(a,1-t,thickness),180);
  surface(group,mat,(a,t)=>point(a,1,t*thickness),180,1);
  base(group,mat,.025,profile(0,0),.05);
}

function spiral(g) {
  vessel(g,blue,2,(a,t)=>{
    const r=.277+.248*exp(-pow((t-.275)/.229,2))-.098*exp(-pow((t-.78)/.163,2))+.047*pow(t,6);
    return r*(1+.087*sin(a*9+t*23)+.021*sin(a*18+t*46));
  });
}

function orbit(g) {
  const glow=new T.MeshStandardMaterial({color:'#ffedab',emissive:'#ffb141',emissiveIntensity:1.4});
  base(g,ivory,.066,.399,.132);
  oval(g,glow,[0,.56,0],.295,.51,.295);
  // The openwork is two crossing families of raised twisting ribs.
  for(const dir of both)for(let i=0;i<8;i++){
    const points=[];
    for(let j=0;j<=48;j++){
      const t=j/48, a=i*tau/8+dir*2.17*t;
      const r=.305*(1-t)+.073*t+.365*pow(sin(Math.PI*pow(t,.776)),1.52);
      points.push([cos(a)*r,.115+t*1.93,sin(a)*r]);
    }
    line(g,ivory,points,dir===1 ? .061 : .034);
  }
  const bulb = new T.PointLight('#ffac42',1.33,1.78,1.6);
  bulb.position.y=.87;
  g.add(bulb);
}

function planter(g) {
  const pink=peach, maroon='#7e322c';
  vessel(g,pink,1.02,(_a,t)=>.541+.121*pow(sin(Math.PI*(.793*t+.112)),.76)-.1*pow(1-t,10),.041);
  for(const dir of both) {
    oval(g,pink,[dir*.35,-.051,.202],.09,.147,.106);
    line(g,maroon,[[dir*.14,.787,.64],[dir*.195,.829,.62],[dir*.25,.787,.607]],.013);
    line(g,pink,[[dir*.58,.56,.235],[dir*.49,.41,.49],[dir*.28,.397,.641],
      [dir*.13,.535,.682],[dir*.05,.553,.688],[dir*.006,.505,.692]],.067);
    line(g,pink,[[dir*.156,.47,.709],[dir*.117,.368,.714],[0,.288,.722]],.044);
    oval(g,pink,[dir*.008,.51,.688],.067);
  }
  line(g,maroon,[[-.064,.723,.642],[0,.692,.673],[.064,.723,.642]],.013);
}
function hoodie(g) {
  const royal='#1239b3',light='#3156cd';
  vessel(g,royal,1.27,(a,t)=>.486+.038*sin(t*4.4)+.116*pow(t,8)*(1-.7*sin(a)));
  base(g,royal,.061,.474,.122);
  for(let i=0;i<90;i++) {
    const a=i*tau/90;
    oval(g,royal,[cos(a)*.473,.064,sin(a)*.473],.013,.075,.013);
  }
  soft(g,royal,[0,.325,.465],.7,.37,.15,.071);
  soft(g,'#15399e',[0,.353,.54],.4,.112,.037,.015);
  for(const d of both){
    line(g,royal,[[d*.304,1.021,0],[d*.48,.868,.028],[d*.56,.572,.113],[d*.48,.413,.33],[d*.29,.33,.41]],.148);
    line(g,light,[[d*.385,.375,.37],[d*.303,.34,.411]],.139);
    line(g,royal,[[0,1.308,-.605],[d*.516,1.229,-.13],[d*.382,1.212,.353],[0,1.134,.482]],.07);
    line(g,'#122b81',[[d*.115,1.183,.486],[d*.15,.9,.51],[d*.142,.705,.529]],.019);
    soft(g,light,[d*.142,.682,.53],.05,.085,.043);
  }
}
function peaks(g) {
  base(g,ivory,.093,1.1,.186);
  const snow=new T.MeshStandardMaterial({color:'#fff9ea',flatShading:true,emissive:'#ffbd79',emissiveIntensity:.155,side:T.DoubleSide});
  const ridges=[[-.03,-.28,1.49,.82],[-.548,.11,.93,.568],[.557,.04,.89,.524],[-.08,.55,.59,.52]];
  const colours=[];
  const tint=new T.Color(), amber=new T.Color('#ff9d34');
  const mountains=surface(g,snow,(a,t)=>{
    const x=t*1.1*cos(a), z=t*1.1*sin(a);
    let h=0;
    for(const [cx,cz,height,rad] of ridges){
      const dx=x-cx,dz=z-cz, angle=Math.atan2(dz,dx);
      const cut=.11*sin(9*angle)+.068*cos(17*angle)+.041*sin(37*angle);
      h=Math.max(h,height*(1-Math.hypot(dx,dz)*(1+cut)/rad));
    }
    const glow=Math.max(0,1-Math.abs(h-.31)*3.7)*Math.max(0,1-t**3);
    tint.set('#fff6e8').lerp(amber,glow);
    colours.push(tint.r,tint.g,tint.b);
    return [x,.183+(h+.016*cos(107*x)*sin(63*z))*Math.min(1,8*(1-t)),z];
  },216,88);
  snow.vertexColors=true;
  mountains.geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  for(const d of both){
    const light=new T.PointLight('#ff9822',.44,.95,1.4);
    light.position.set(d*.337,.582,.353);
    g.add(light);
  }
}

// Compact faceted armour plates. The tip is the last cross-section of each plate.
function plate(g,mat,spine){
  const vertices=[], faces=[];
  spine.forEach(([x,y,z,w,d],i)=>{
    for(let j=0;j<6;j++) {
      const angle=tau*(j/6+.25);
      vertices.push(x+cos(angle)*w,y,z+sin(angle)*d);
      if(i){
        const a=(i-1)*6+j, b=(i-1)*6+(j+1)%6;
        faces.push(a,a+6,b,b,a+6,b+6);
      }
    }
  });
  const n=vertices.length/3;
  for(let j=1;j<5;j++)faces.push(0,j,j+1,n-6,n-5+j,n-6+j);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return mesh(g,geo,mat);
}
function dragon(g) {
  const metal = color => new T.MeshStandardMaterial({color,metalness:.59,roughness:.39,flatShading:true,side:T.DoubleSide});
  const steel=metal('#515663'), dark=metal('#242831'), silver=metal('#848797');
  const electric=new T.MeshStandardMaterial({color:'#1444bf',metalness:.45,roughness:.41,side:T.DoubleSide});
  mesh(g,new T.CylinderGeometry(.66,.76,.156,8),dark,[0,.078,0]);
  mesh(g,new T.CylinderGeometry(.527,.606,.14,8),steel,[0,.217,0]);
  mesh(g,new T.CylinderGeometry(.59,.633,.032,8),electric,[0,.169,0]);
  plate(g,dark,[[0,.23,0,.54,.42],[0,.92,-.19,.393,.344],[0,1.44,-.09,.343,.432],[0,1.65,0,.31,.38]]);
  for(let j=0;j<5;j++){
    const y=.25+j*.225, z=-sin(j*.6)*.2, w=.429-.027*j;
    plate(g,j%2?steel:silver,[[0,y-.038,z+.071,.142,.392],[0,y+.14,z,w,.432],[0,y+.34,z-.072,w*.83,.324]]);
    for(const d of both){
      plate(g,electric,[[d*w*.57,y+.03,z+.219,.033,.077],[d*w*.62,y+.277,z+.183,.044,.057]]);
      plate(g,steel,[[d*w*.8,y-.106,z+.03,.027,.096],[d*w*.8,y+.24,z,.192,.36],[d*w*.76,y+.32,z-.431,.06,.01]]);
    }
  }
  plate(g,steel,[[0,1.286,.33,.1,.25],[0,1.482,.277,.4,.579],[0,1.9,.072,.46,.47],[0,2.078,-.01,.184,.247]]);
  plate(g,dark,[[0,1.23,.616,.156,.282],[0,1.494,.63,.29,.329],[0,1.653,.423,.312,.3]]);
  plate(g,silver,[[0,1.46,.714,.284,.3],[0,1.584,.634,.304,.252],[0,1.94,.26,.132,.293],[0,2.308,-.157,.006,.006]]);
  for(const d of both) {
    plate(g,silver,[[d*.19,1.765,.1,.211,.232],[d*.318,2.062,-.152,.167,.184],[d*.487,2.44,-.638,.004,.006]]);
    plate(g,dark,[[d*.218,1.587,.263,.142,.32],[d*.43,1.835,-.046,.172,.403],[d*.675,2.203,-.512,.006,.01]]);
    plate(g,electric,[[d*.452,1.874,.104,.06,.104],[d*.624,2.129,-.329,.01,.028]]);
    plate(g,steel,[[d*.292,1.368,.349,.019,.09],[d*.325,1.602,.209,.113,.309],[d*.62,1.74,-.284,.008,.004]]);
    oval(g,dark,[d*.284,1.758,.468],.146,.068,.092).rotation.z=d*.35;
    oval(g,electric,[d*.29,1.769,.509],.109,.042,.066).rotation.z=d*.35;
    plate(g,silver,[[d*.19,1.766,.554,.112,.105],[d*.337,1.904,.423,.173,.178],[d*.604,2.109,-.068,.002,.005]]);
    oval(g,dark,[d*.142,1.568,.831],.039,.019,.033);
  }
}

function fox(g) {
  const orange='#eb7626', cream='#fff0d5';
  const chrome=new T.MeshStandardMaterial({color:'#d4dae7',roughness:.23,metalness:.78});
  const link=(p,r,t=.014)=>mesh(g,new T.TorusGeometry(r,t,12,48),chrome,p);
  link([0,1.612,0],.211,.02);
  for(let i=0;i<3;i++) link([0,1.241+i*.072,0],.049).rotation.y=i%2===0?1.24:0;
  oval(g,orange,[0,.397,0],.313,.316,.235);
  oval(g,cream,[0,.429,.135],.165,.206,.116);
  oval(g,orange,[0,.898,0],.444,.341,.32);
  for(const d of both){
    oval(g,orange,[d*.196,.267,.163],.084,.172,.115).rotation.z=-d*.25;
    oval(g,ink,[d*.147,.133,.201],.096,.082,.122);
    oval(g,orange,[d*.314,1.058,-.047],.123,.239,.145).rotation.z=-d*.294;
    oval(g,cream,[d*.328,1.101,.058],.072,.146,.054).rotation.z=-d*.294;
    oval(g,cream,[d*.15,.761,.211],.257,.093,.132).rotation.z=d*.19;
    oval(g,cream,[d*.132,.724,.177],.18,.101,.117);
    line(g,ink,[[d*.076,.913,.31],[d*.137,.958,.3],[d*.189,.958,.283],[d*.237,.915,.266]],.019);
    line(g,ink,[[0,.837,.348],[d*.04,.807,.349],[d*.084,.82,.345]],.009);
  }
  oval(g,ink,[0,.854,.343],.043,.031,.026);
  const tail=[[-.196,.188,0],[-.32,-.023,.05],[-.291,-.248,.095],[-.198,-.474,.141],[-.171,-.714,.144]];
  line(g,orange,tail,.077);
  tail.slice(1).forEach((p,i)=>oval(g,i===3?cream:orange,p,.142+.039*sin(i),.169,.144).rotation.z=i?.322:-.24);
  const tip=mesh(g,new T.ConeGeometry(.113,.248,36),cream,[-.226,-.849,.129]);
  tip.rotation.z=Math.PI-.501;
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
    const geo=new T.ExtrudeGeometry(shape,{depth:.016,bevelEnabled:false});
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
  const glow=new T.MeshBasicMaterial({color:'#ffe19b'});
  const light=new T.PointLight('#ffac4d',.5,1.9);
  light.position.z=.13;
  g.add(light);
  oval(g,glow,[0,0,.489],.048,.048,.012);
  base(g,shell,0,.065,.863).rotation.x=Math.PI/2;
  oval(g,glow,[0,0,.371],.06);
}
export const builders = {
  'spiral-vase':spiral,
  'orbit-lattice-led-shell':orbit,
  'joyful-planter':planter,
  'falcon-wall-projection-lamp':falcon,
  'hoodie-name-pen-cup':hoodie,
  'alpine-glow-led-shell':peaks,
  'mechanical-dragon-bust':dragon,
  'articulated-fox-charm':fox
};

export function buildPiece(sku) {
  const g=new T.Group();
  builders[sku](g);
  const box=new T.Box3().setFromObject(g);
  g.position.sub(box.getCenter(new T.Vector3()));
  return g;
}
