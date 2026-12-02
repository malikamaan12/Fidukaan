import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { letteringDirection } from './gift-artwork.js';

const palettes = {
  kraft: { board: '#bd915f', inside: '#ca9d68', edge: '#986e43', tissue: '#fff1d8', ribbon: '#f1dfbb', wall: .91, thickness: .115 },
  cobalt: { board: '#1738a5', inside: '#193eac', edge: '#0d2477', tissue: '#efb6ca', ribbon: '#d2ec3a', wall: 1.03, thickness: .15 },
  wood: { board: '#f2cd98', inside: '#f2cf9d', edge: '#b08655', tissue: '#fff0d5', wall: .99, thickness: .17 }
};

function boardTexture(wood) {
  const width=256,height=128,pixels=new Uint8Array(width*height*4);
  let seed=541;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/4294967296;
    const a=2*Math.PI*x/width,b=2*Math.PI*y/height;
    const flow=b+.046*Math.sin(a)+.027*Math.cos(2*a+b);
    const fibre=wood?9*Math.sin(7*flow+.8*Math.sin(2*a))+5*Math.cos(25*flow+.45*Math.sin(3*a)):0;
    const pore=wood&&Math.sin(51*flow+2.5*Math.cos(a))>.91?12:0;
    const value=Math.round((wood?235:244)+fibre-pore+(noise-.5)*(wood?11:17));
    const i=(y*width+x)*4;
    pixels[i]=value;pixels[i+1]=value;pixels[i+2]=value;pixels[i+3]=255;
  }
  const map=new T.DataTexture(pixels,width,height);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

const finish=(color,extras={})=>new T.MeshStandardMaterial({color,roughness:.83,metalness:0,...extras});

function mesh(parent,geometry,material,x=0,y=0,z=0) {
  const m=new T.Mesh(geometry,material);
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);
  return m;
}

function plank(parent,material,w,h,d,x,y,z,bevel=.02) {
  const geometry=new RoundedBoxGeometry(w,h,d,2,Math.min(bevel,h*.34,w*.34,d*.34));
  return mesh(parent,geometry,material,x,y,z);
}

// Parameterised strips keep the tissue and the ribbon thin, including their cut edges.
function sheet(cols,rows,point,tint) {
  const vertices=[],uv=[],indices=[],colours=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows;
    vertices.push(...point(u,v));uv.push(u,v);
    if(tint){const value=tint(u,v);colours.push(value,value,value);}
    if(i<cols&&j<rows){
      const a=j*(cols+1)+i,b=a+1,c=a+cols+1,d=c+1;
      if((i+j)%2)indices.push(a,c,b,b,c,d);
      else indices.push(a,d,b,a,c,d);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(tint)geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

function lineTissue(group,pack,wood){
  const tissue=finish(pack.tissue,{roughness:.96,flatShading:true,side:T.DoubleSide,vertexColors:true});
  // The middle sheet stays just below the usable floor. The raised folds run along its two margins.
  const wrinkle=(u,v)=>Math.abs(Math.sin(19*u+12*v+1.15*Math.sin(10*v)+.6*Math.cos(8*u-v)));
  const base=sheet(30,22,(u,v)=>{
    const fold=wrinkle(u,v)**3*.052+.010*Math.sin(46*u-24*v);
    return [(u-.5)*8.01,-.065+fold,(v-.5)*6.01];
  },(u,v)=>.82+.15*wrinkle(u,v)+.025*Math.cos(21*u-15*v));
  mesh(group,base,tissue).castShadow=false;

  for(const side of [-1,1]){
    const folds=sheet(26,8,(u,v)=>{
      const z=(u-.5)*5.95;
      const wav=Math.sin(19*u+side)*.045+Math.sin(43*u-1.3*side)*.023;
      const jag=.14*Math.sin(11*u+side)+.08*Math.sin(29*u+.6*side);
      let x,y;
      if(wood){
        x=3.72+.245*v+wav*.55*Math.sin(Math.PI*v);
        y=-.045+Math.sin(Math.PI*v*.76)*(pack.wall*.66+jag);
      }else if(v<=.5){
        const rise=v*2;
        x=3.74+.235*rise+wav*.65*Math.sin(Math.PI*rise);
        y=-.045+(pack.wall+.18)*rise+jag*.35*Math.sin(Math.PI*rise);
      }else if(v<=.75){
        const crest=(v-.5)*4;
        x=3.975+.215*crest;y=pack.wall+.135+.035*Math.sin(Math.PI*crest);
      }else{
        const drop=(v-.75)*4;
        x=4.19+.12*drop+wav*.7*drop;
        y=pack.wall+.135-drop*(.39+jag*.30);
      }
      // Keep the loose tissue close to the wall when presenting measured contents.
      if(pack.measured&&x<4)x=4-(4-x)*.22;
      return [side*x,y,z+.042*Math.sin(v*5+u*11)];
    },(u,v)=>.87+.11*Math.sin(13*u+3*v+side)**2);
    mesh(group,folds,tissue);
  }
}

// A woven pull ribbon crosses the near wall and bends onto the table in front.
function ribbon(group,pack) {
  const h=pack.wall,points=[
    [-2.23,.22,2.55],[-2.35,h-.12,2.84],[-2.47,h+.07,3.04],
    [-2.54,h-.01,3.24],[-2.62,.33,3.36],[-2.46,-.21,3.53],
    [-1.99,-.208,3.68],[-1.44,-.14,3.83],[-1.05,-.206,4.04]
  ];
  const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
  const weave=sheet(42,6,(u,v)=>{
    const p=curve.getPointAt(u),tangent=curve.getTangentAt(u);
    const axis=new T.Vector3(1,0,-.08);
    axis.addScaledVector(tangent,-axis.dot(tangent)).normalize();
    axis.applyAxisAngle(tangent,.32*Math.sin(2*Math.PI*u));
    const normal=new T.Vector3().crossVectors(tangent,axis);
    const s=v*2-1;
    p.addScaledVector(axis,s*.235);
    p.addScaledVector(normal,.017*(1-s*s));
    if(u>.91)p.addScaledVector(tangent,-.15*(1-Math.abs(s))*(u-.91)/.09);
    return p.toArray();
  });
  const material=new T.MeshPhysicalMaterial({color:pack.ribbon,roughness:.43,metalness:.02,
    sheen:.65,sheenColor:new T.Color(pack.ribbon),sheenRoughness:.37,side:T.DoubleSide});
  mesh(group,weave,material);
}

function mailerWing(parent,mat,side,start,end,deep){
  const span=end-start,shape=new T.Shape();
  shape.moveTo(0,0);shape.lineTo(span,0);shape.lineTo(span-.06,-deep*.62);
  shape.quadraticCurveTo(span-.09,-deep,span-.34,-deep);
  shape.lineTo(.28,-deep);shape.quadraticCurveTo(.08,-deep,.03,-deep*.57);shape.closePath();
  const tab=new T.ExtrudeGeometry(shape,{depth:.043,bevelEnabled:false,curveSegments:4});
  tab.rotateY(-Math.PI/2);
  mesh(parent,tab,mat,side*4.032,0,start);
}

export function packingLidAngle(key,measured){
  if(measured)return key==='kraft'?-1.83:-1.76;
  return key==='kraft'?-2.18:-2.25;
}

// The name label lies flush on the inside of a hinged lid or on the face of the withdrawn wooden lid.
export function recipientLabelPose(key,wall){
  const wood=key==='wood',angle=wood?.89-Math.PI/2:packingLidAngle(key,wall>0)+Math.PI/2;
  const up=Math.cos(angle),slope=Math.sin(angle),distance=3.05,offset=.079;
  const hinge=wood?-.10:(wall??palettes[key].wall)-.015;
  return {x:wood?.12:0,y:hinge+distance*up-offset*slope,z:(wood?-3.26:-3.085)+distance*slope+offset*up,
    width:5.12,height:1.66,angle};
}

function hingedCover(group,key,pack,materials){
  const lid=new T.Group();group.add(lid);
  lid.position.set(0,pack.wall-.015,-3.085);lid.rotation.x=packingLidAngle(key,pack.measured);
  const deep=5.94,width=8.09;
  plank(lid,materials.board,width,.105,deep,0,0,deep/2);
  plank(lid,materials.inside,width-.075,.018,deep-.065,0,-.056,deep/2,.008);
  plank(lid,materials.edge,width-.12,.021,.032,0,-.068,.115,.005);
  if(key==='kraft'){
    for(const side of [-1,1]){
      mailerWing(lid,materials.inside,side,.13,3.02,.57);
      mailerWing(lid,materials.inside,side,3.05,5.84,.67);
    }
    const flap=new T.Group();lid.add(flap);flap.position.z=deep-.035;flap.rotation.x=.92;
    plank(flap,materials.inside,width-.06,.071,.64,0,0,.32,.03);
  }else{
    const flap=new T.Group();lid.add(flap);flap.position.z=deep-.018;flap.rotation.x=.74;
    plank(flap,materials.board,width,.10,.62,0,0,.31,.033);
    plank(flap,materials.inside,width-.07,.012,.56,0,-.054,.31,.004);
    plank(lid,materials.edge,width-.13,.015,.027,0,-.067,deep-.10,.003);
  }
}

function slidingCover(group,pack,materials){
  // The withdrawn lid rests behind the tray; a cleat and recessed side grooves identify its sliding fit.
  const panel=new T.Group();group.add(panel);
  panel.position.set(.12,-.10,-3.26);panel.rotation.x=.89;
  plank(panel,materials.inside,8.01,.135,5.98,0,0,-2.99,.035);
  plank(panel,materials.board,8.075,.115,.22,0,.102,-5.80,.025);
  for(const side of [-1,1]){
    plank(group,materials.edge,.045,.09,5.97,side*4.006,pack.wall-.155,0,.008);
    plank(group,materials.board,.09,.065,6.09,side*4.011,pack.wall-.074,-.02,.01);
  }
}

export function makePackedPackaging(key,interiorHeight){
  if(!Object.hasOwn(palettes,key))key='kraft';
  const stock=palettes[key],wood=key==='wood',group=new T.Group();
  const pack=interiorHeight>0?{...stock,wall:interiorHeight,measured:true}:stock;
  const map=boardTexture(wood),wrap={map,bumpMap:map,bumpScale:wood?.018:.009};
  const materials={board:finish(pack.board,wrap),inside:finish(pack.inside,wrap),edge:finish(pack.edge)};
  group.name='Gift packaging · '+key;
  const t=pack.thickness,h=pack.wall;
  plank(group,materials.board,8+2*t,.16,6+2*t,0,-.175,0,.035);
  for(const side of [-1,1]){
    plank(group,materials.board,t,h+.13,6+2*t,side*(4+t/2),(h-.13)/2,0);
    plank(group,materials.inside,8,.031,t*.52,0,h-.011,side*(3+t*.43),.009);
    plank(group,materials.board,8,h+.13,t,0,(h-.13)/2,side*(3+t/2));
  }
  if(key==='kraft'){
    for(const side of [-1,1]){
      plank(group,materials.edge,.036,h-.12,.021,side*3.91,(h-.12)/2,3+t+.005,.005);
      plank(group,materials.inside,.042,h-.13,.031,side*3.87,(h-.12)/2,3+t+.008,.005);
    }
  }
  lineTissue(group,pack,wood);
  if(wood)slidingCover(group,pack,materials);
  else {hingedCover(group,key,pack,materials);ribbon(group,pack);}
  return group;
}

function paragraphLines(ctx,value,maxWidth,locale) {
  const rows=[];
  for(const paragraph of value.split('\n')){
    const direction=/\p{Letter}/u.test(paragraph)?letteringDirection(paragraph):locale==='ar'?'rtl':'ltr';
    ctx.direction=direction;
    const push=text=>rows.push({text,direction});
    const words=paragraph.match(/\s+|\S+/gu)||[];
    let line='';
    for(const word of words){
      const next=line+word;
      if(ctx.measureText(next).width<=maxWidth){line=next;continue;}
      if(line)push(line);
      line=word;
      if(ctx.measureText(word).width>maxWidth){
        const glyphs=globalThis.Intl?.Segmenter?
          Array.from(new Intl.Segmenter(locale,{granularity:'grapheme'}).segment(word),part=>part.segment):Array.from(word);
        line='';
        for(const glyph of glyphs){
          if(line&&ctx.measureText(line+glyph).width>maxWidth){push(line);line='';}
          line+=glyph;
        }
      }
    }
    push(line);
  }
  return rows;
}

function printText(ctx,value,locale,{x,y,width,height,limit,weight=500,align='start'}){
  const font=px=>weight+' '+px+'px "UV Arabic", "Segoe UI", Arial, sans-serif';
  let min=.5,max=limit;
  for(let n=0;n<11;n++){
    const size=(min+max)/2;ctx.font=font(size);
    const rows=paragraphLines(ctx,value,width,locale);
    if(rows.length*size*1.52<=height&&rows.every(row=>ctx.measureText(row.text).width<=width))min=size;
    else max=size;
  }
  ctx.font=font(min);ctx.textAlign=align;ctx.textBaseline='middle';
  const rows=paragraphLines(ctx,value,width,locale),step=min*1.52;
  const firstY=y+(height-step*rows.length)/2+step/2;
  for(const [index,row] of rows.entries()){
    ctx.direction=row.direction;
    const right=align==='right'||(align==='start'&&row.direction==='rtl');
    ctx.fillText(row.text,x+(align==='center'?width/2:right?width:0),firstY+index*step,width);
  }
}

let cardSignature;

function getCardSignature() {
  if (!cardSignature) {
    cardSignature = new Image();
    cardSignature.src = 'brand/dukaan-signature.svg?v=0a3693ba44b0';
  }
  return cardSignature;
}

function paintCard(canvas,value,locale,recipient) {
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,pad=62;
  ctx.fillStyle='#fff8e9';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#d6c8b8';ctx.lineWidth=2;ctx.strokeRect(18,18,w-36,h-36);
  const rtl=locale==='ar';
  ctx.direction=rtl?'rtl':'ltr';ctx.textAlign='start';ctx.textBaseline='middle';
  const signature=getCardSignature();
  if (signature.complete && signature.naturalHeight) {
    const height=35, width=height*signature.naturalWidth/signature.naturalHeight;
    ctx.drawImage(signature,rtl?w-pad-width:pad,62-height/2,width,height);
  } else {
    ctx.fillStyle='#20358b';ctx.font='bold 32px "UV Arabic", Arial, sans-serif';
    ctx.fillText(rtl?'دكان':'Dukaan',rtl?w-pad:pad,62);
  }
  ctx.fillStyle='#f0b9c7';
  ctx.beginPath();ctx.arc(rtl?pad:w-pad,62,11,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#dfd1c3';ctx.fillRect(pad,94,w-2*pad,1.4);
  const usableWidth=w-2*pad;
  let top=108;
  if(recipient){
    ctx.fillStyle='#5c5868';ctx.font='500 26px "UV Arabic", "Segoe UI", Arial, sans-serif';
    ctx.fillText(rtl?'إلى':'For',rtl?w-pad:pad,121);
    ctx.fillStyle='#20356c';
    printText(ctx,recipient,locale,{x:pad,y:138,width:usableWidth,height:86,limit:53,weight:650,align:rtl?'right':'left'});
    top=239;
  }
  ctx.fillStyle='#292c3f';
  printText(ctx,value,locale,{x:pad,y:top,width:usableWidth,height:h-top-50,limit:62});
}

export function packedCardCanvas(message,locale,recipient=''){
  const canvas=document.createElement('canvas');canvas.width=1008;canvas.height=576;
  paintCard(canvas,String(message||'').replace(/\r\n?/g,'\n'),locale,recipient);
  return canvas;
}

function printedMap(canvas,redraw,letters,invalidate,signature){
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const fonts=document.fonts,request='500 32px "UV Arabic"';
  const pending=[];
  if (fonts&&!fonts.check(request,letters)) pending.push(fonts.load(request,letters));
  if (signature&&!signature.complete) pending.push(signature.decode());
  if (pending.length) {
    let disposed=false;
    const cancel=()=>{disposed=true;map.removeEventListener('dispose',cancel);};
    map.addEventListener('dispose',cancel);
    Promise.allSettled(pending).then(()=>{
      if(disposed)return;
      redraw();map.needsUpdate=true;invalidate?.();
      map.removeEventListener('dispose',cancel);
    }).catch(()=>map.removeEventListener('dispose',cancel));
  }
  return map;
}

export function makePackedRecipient(recipient,locale,invalidate){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=332;
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,pad=46,rtl=locale==='ar';
  function paint(){
    ctx.fillStyle='#fff5df';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#bd9f77';ctx.lineWidth=3;ctx.strokeRect(8,8,w-16,h-16);
    ctx.direction=rtl?'rtl':'ltr';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#50475b';ctx.font='600 38px "UV Arabic", "Segoe UI", Arial, sans-serif';
    ctx.fillText(rtl?'إلى':'For',w/2,64);
    ctx.fillStyle='#192956';
    printText(ctx,recipient,locale,{x:pad,y:92,width:w-2*pad,height:h-128,limit:132,weight:650,align:'center'});
  }
  paint();
  const map=printedMap(canvas,paint,recipient+' إلى For',invalidate);
  const label=new T.Mesh(new T.PlaneGeometry(1,1),finish('#ffffff',{map}));
  label.name='Recipient label';return label;
}

export function makePackedCard(message,locale,invalidate,recipient=''){
  const group=new T.Group();group.name='Gift message card';
  plank(group,finish('#efd9ba'),1.75,.03,1,0,.015,0,.012);
  if(typeof document==='undefined')return group;
  const value=String(message||'').replace(/\r\n?/g,'\n');
  const canvas=packedCardCanvas(value,locale,recipient);
  const map=printedMap(canvas,()=>paintCard(canvas,value,locale,recipient),'إلى For '+recipient+' '+value,invalidate,getCardSignature());
  // Plane geometry maps its top edge toward the rear wall after the rotation.
  const face=mesh(group,new T.PlaneGeometry(1.734,.984),finish('#ffffff',{map}),0,.0308,0);
  face.rotation.x=-Math.PI/2;
  return group;
}
