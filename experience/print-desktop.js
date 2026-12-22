import * as T from 'three';
import {pi,turn,half,sin,cos,sqrt,abs,ivory,sage,rose,black,ink,stone,blue,white,red,metal,gold,chrome,steel,both,repeat,group,part,box,ball,cyl,disk,ring,rod,pipe,circle,cut,rim,tray,cup} from './satin.js';
import {FontLoader} from 'three/addons/loaders/FontLoader.js';
import fontData from 'three/examples/fonts/helvetiker_bold.typeface.json' with {type:'json'};
const font=new FontLoader().parse(fontData);
export function letters(g,c,p,value,h){
  const geo=new T.ExtrudeGeometry(font.generateShapes(value,h),{depth:h*.11,bevelThickness:h*.015,bevelSize:h*.012,bevelSegments:2,curveSegments:6});
  geo.center();return part(g,c,geo,p);
}
function clock(g,race){
  const c=race?steel:red;
  if(race){
    const s=circle(1);
    repeat(12,(_,a)=>{
      for(let j=0;j<6;j++){
        const r=.72+j*.046,t=a+j*.035;
        s.holes.push(circle(.014,r*cos(t),r*sin(t)));
      }
      pipe(g,black,[[.69*cos(a-.08),.69*sin(a-.08),.081],[.86*cos(a+.02),.86*sin(a+.02),.081],[cos(a+.06),sin(a+.06),.081]],.006,false,8);
    });
    cut(g,chrome,[0,0,0],s,.15,.005);
    box(g,red,[-.86,.05,.06],.34,1.18,.35,.14,-.12);
    both(s=>disk(g,steel,[-.86+.05*s,.05+.43*s,.24],.064,.02,6));
  }else{
    cup(g,red,[0,0,-.16],.3,(a,b)=>.97-.065*b+.045*cos(22*a)*(1-b*.7),.062,264).rotation.x=half;
  }
  const r=race ? .603:.837;
  disk(g,race?ivory:'#9c1816',[0,0,.118],r,.11);
  ring(g,race?black:c,[0,0,.168],r+.015,race ? .055:.034);
  repeat(12,(i,a)=>{
    if(!race||i%3===0)letters(g,race?black:ivory,[r*.83*sin(a),r*.83*cos(a),.186],String(i||12),.113);
    else box(g,black,[r*.82*sin(a),r*.82*cos(a),.18],.028,.1,.017,.005,-a);
  });
  for(const [a,l,b] of [[-.96,.66,.022],[1.01,.8,.014],[3.24,.87,.005]])
    rod(g,a>3&&race?red:gold,[0,0,.221],[sin(a)*l*r,cos(a)*l*r,.221],b,b*.8);
  disk(g,race?red:gold,[0,0,.239],.057,.052);
}
function camera(g){
  tray(g,black,[0,0,0],1.86,.72,1.09,.16,.09);
  rim(g,ink,[0,.735,0],1.872,.732,.162,.026,.028,half);
  box(g,black,[0,.4,.38],1.674,.68,.062);
  for(const [r,z,c] of [[.45,.439,black],[.41,.517,steel],[.383,.58,black],[.296,.643,ink],[.253,.667,steel],[.212,.696,black]])disk(g,c,[.02,.46,z],r,.079);
  ball(g,metal('#24303a',.51,.17),[.02,.46,.732],.193,.193,.056);
  repeat(55,(_,a)=>cyl(g,ink,[.02+.406*cos(a),.46+.406*sin(a),.52],.011,.098,.011,8,0,half));
  box(g,ink,[.553,.917,.372],.28,.174,.046);
  box(g,chrome,[-.54,.923,.369],.18,.1,.035);
  both(s=>cyl(g,chrome,[s*.68,1.121,.21],.119,.064));
  both(s=>ring(g,steel,[s*.94,.77,0],.073,.018));
}
function cookie(g){
  const col='#d69b59';
  const s=new T.Shape();
  repeat(256,(i,a)=>{const r=.938+.039*cos(a*16);s[i?'lineTo':'moveTo'](r*cos(a),r*sin(a))});
  cut(g,col,[0,.08,0],s,.122,.026,0,-half);
  repeat(16,(_,a)=>ball(g,'#66381e',[.76*cos(a),.153,.76*sin(a)],.094,.031,.056,0,0,-a));
  cyl(g,'#cd8d4e',[0,.161,0],.548,.015);
}
function calendar(g){
  box(g,black,[0,.075,0],2.28,.15,.78,.074);
  both(s=>{box(g,black,[1.028*s,.411,0],.154,.811,.25,.076);rod(g,gold,[.96*s,.59,0],[1.16*s,.59,0],.092)});
  rim(g,black,[0,.59,.465],1.968,.444,.06,.056,.096);
  ['DEC','1','2','SAT'].forEach((v,i)=>{
    const x=(i-1.5)*.471;
    cyl(g,ivory,[x,.59,0],.461,.451,.461,12,-half,0,pi/12);
    letters(g,black,[x,.59,.469],v,v.length>1 ? .096:.174);
    if(i)box(g,black,[x-.236,.59,.498],.054,.376,.055);
  });
}
function cable(g){
  const q=group(g,[0,0,0],0,0,-.38);
  const shell=(x,z)=>.48*sqrt(Math.max(0,1-(x*x+z*z)/.81));
  const geo=new T.SphereGeometry(1,168,82,0,turn,0,half);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)*.9,z=p.getZ(i)*.9;
    const notch=Math.exp(-(((abs(x)-.306)/.083)**8));
    p.setXYZ(i,x,shell(x,z)*(1-.63*notch),z);
  }
  geo.computeVertexNormals();part(q,sage,geo);cyl(q,sage,[0,-.005,0],.9,.02);
}
function watch(g){
  const strap='#b62736';
  const band=ring(g,strap,[0,0,0],.768,.048,0,half);band.scale.set(1.13,1.36,1);
  repeat(17,j=>ring(g,strap,[.021*j-.168,0,0],.768,.029,0,half).scale.set(1.13,1.36,1));
  disk(g,black,[0,0,.86],.593,.155);
  disk(g,stone,[0,0,.946],.534,.028);
  ring(g,ink,[0,0,.968],.562,.044);
  for(let i=-9;i<=9;i++){
    const points=[];
    for(let k=0;k<=66;k++){
      const y=k/64-.5,x=i*.063+.062*cos(9*y-.7*i)+.06*sin(5*y);
      if(x*x+y*y<.257)points.push([x,y,.971]);
    }
    if(points.length>3)pipe(g,i%5===0?red:ivory,points,.011,false);
  }
  repeat(12,(_,a)=>box(g,gold,[.481*sin(a),.481*cos(a),.999],.014,.06,.008,.002,-a));
  for(const [x,y] of [[.366,.226],[-.294,.19]])rod(g,ink,[0,0,1.031],[x,y,1.031],.021,.01);
  disk(g,gold,[0,0,1.052],.033,.031);
  rod(g,black,[.569,0,.836],[.679,0,.836],.091);
}
function frame(g,c,panel,wide=false){
  const w=wide?2.35:1.65,h=wide?1.61:2.12;
  rim(g,c,[0,0,0],w,h,.018,.071,.236);
  if(panel)box(g,panel,[0,0,-.094],w-.061,h-.061,.052,.014);
}
function flower(g,p,r,c){
  const q=group(g,p);
  repeat(9,(_,a)=>ball(q,c,[r*.53*cos(a),r*.53*sin(a),.031],r*.49,r*.217,.028,a));
  ball(q,gold,[0,0,.063],r*.225,r*.225,.033);
}
export const desktop={
  'botanical-memory-frame'(g){
    frame(g,ivory,'#e4cdc2');
    rim(g,gold,[0,0,-.032],1.408,1.888,.012,.01,.028);
    both(s=>{
      for(let i=0;i<10;i++){
        const x=s*(i<5 ? .68-.095*i:.678),y=s*(i<5 ? .924:.94-.142*(i-4));
        ball(g,i%2?sage:stone,[x,y,.097],.051,.117,.024,i*.6);
      }
      flower(g,[s*.581,s*.786,.123],.186,white);
      flower(g,[s*.335,s*.89,.102],.125,rose);
      flower(g,[s*.638,s*.498,.094],.136,ivory);
    });
  },
  'contour-watch-concept':watch,
  'bottle-cap-clock':g=>clock(g,false),
  'brake-disc-clock':g=>clock(g,true),
  'camera-card-holder':camera,
  'cookie-coaster':cookie,
  'rolling-desk-calendar':calendar,
  'pebble-cable-organiser':cable,
  'name-pencil-topper'(g){
    ['NOOR','SARA','OMAR'].forEach((v,i)=>{
      const q=group(g,[0,.165,(i-1)*.57],0,0,.17);
      rod(q,stone,[-1.37,0,0],[1.3,0,0],.074,.074,6);
      rod(q,ivory,[-1.37,0,0],[-1.648,0,0],.074,.018);
      rod(q,ink,[-1.613,0,0],[-1.691,0,0],.025,.003);
      rod(q,rose,[1.31,0,0],[1.53,0,0],.077);
      rod(q,chrome,[1.17,0,0],[1.38,0,0],.081);
      const c=[rose,sage,blue][i];
      box(q,c,[.627,.032,0],1.014,.232,.288,.052);
      letters(group(q,[.624,.166,0],0,-half),c,[0,0,0],v,.199);
    });
  },
};
