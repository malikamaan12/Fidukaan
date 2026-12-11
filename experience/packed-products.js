import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { shopItems, uvArea, uvDefaults, uvOriginals, uvWindowOrigin } from '../lib/shop-catalogue.js';
import { decorDefaults } from '../lib/shop-bag.js';
import { defaultShape } from '../lib/print-plan.js';
import {printDimensions as catalogueDimensions} from '../lib/catalogue-print.js';
import { printColours, reliefPlanes } from '../lib/print-faces.js';
import { qrPanel, qrTriangle, sourceStlVertices } from '../lib/print-qr-proof.js';
import { designTriangles } from './print-geometry.js';
import { giftSurfaces, makeGift, paperGrain } from './gift-models.js';
import { letteringDirection, paintGiftArtwork, surfaceFinishes } from './gift-artwork.js';
import { necklaceFontFamily,registerNecklaceFonts } from '../lib/necklace-options.js';
import { finishMetal, makeNamePendant, makeChainGeometry } from './necklace-model.js';
import {loadUploadedChain,uploadedChainId} from './uploaded-chain-source.js';
import {makeUploadedChainGeometry} from './uploaded-chain-geometry.js';
import { necklaceFont, shapeName } from './name-outline.js';

const TAU=Math.PI*2;
const stockColour={wood:'#dab586',metal:'#c2ccd4',acrylic:'#b6d7da',glass:'#a9cfca',
  coated:'#e6e2d3',ceramic:'#f0e6d4',polymer:'#dab3c5',film:'#e4e2db'};

function canvas(width,height){
  const result=document.createElement('canvas');
  result.width=width;result.height=height;
  return result;
}
function texture(image,colour=true){
  const map=new T.CanvasTexture(image);
  if(colour)map.colorSpace=T.SRGBColorSpace;
  return map;
}
const material=(colour,roughness=.55,metalness=0)=>new T.MeshStandardMaterial({color:colour,roughness,metalness});

function mesh(group,geometry,surface,x=0,y=0,z=0){
  const result=new T.Mesh(geometry,surface);
  result.position.set(x,y,z);group.add(result);return result;
}
function block(group,w,h,d,r,surface,x=0,y=0,z=0){
  return mesh(group,new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2,h/2,d/2)),surface,x,y,z);
}
function roundedFace(w,h,r,x=0,y=0){
  const s=new T.Shape(),l=x-w/2,b=y-h/2,right=x+w/2,top=y+h/2;
  s.moveTo(l+r,b);s.lineTo(right-r,b);s.quadraticCurveTo(right,b,right,b+r);
  s.lineTo(right,top-r);s.quadraticCurveTo(right,top,right-r,top);
  s.lineTo(l+r,top);s.quadraticCurveTo(l,top,l,top-r);
  s.lineTo(l,b+r);s.quadraticCurveTo(l,b,l+r,b);
  return s;
}
function grainMap(){
  const paper=canvas(192,96),ctx=paper.getContext('2d');
  ctx.fillStyle='#f9f6ed';ctx.fillRect(0,0,paper.width,paper.height);
  for(let j=0;j<45;j++){
    const y=j*2.32;
    ctx.strokeStyle=j%4?'rgba(99,66,37,.10)':'rgba(93,57,26,.22)';
    ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(0,y);
    ctx.bezierCurveTo(62,y+Math.sin(j)*3.4,111,y-Math.cos(j*.54)*3.1,192,y+.4);ctx.stroke();
  }
  return texture(paper);
}
function inkPlane(group,image,w,h,x,y,z,options={}){
  const ink=new T.MeshStandardMaterial({map:texture(image),transparent:true,alphaTest:.025,depthWrite:false,
    roughness:.7,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,...options});
  return mesh(group,new T.PlaneGeometry(w,h),ink,x,y,z);
}
function inscription(group,text,w,h,x,y,z,colour){
  if(!text)return;
  const layer=canvas(512,128),ctx=layer.getContext('2d');
  ctx.direction=letteringDirection(text);ctx.textAlign='center';ctx.textBaseline='middle';
  let size=80;ctx.font='600 '+size+'px "UV Arabic", Arial, sans-serif';
  const measured=ctx.measureText(text).width;
  if(measured>480)size*=480/measured;
  ctx.font='600 '+size+'px "UV Arabic", Arial, sans-serif';ctx.fillStyle=colour;
  ctx.fillText(text,256,64,480);
  inkPlane(group,layer,w,h,x,y,z);
}

async function attachment(line,loadFile,signal){
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  try{return line.file||await loadFile?.()||null;}
  catch(error){if(signal?.aborted||error?.name==='AbortError')throw error;return null;}
}
function checkActive(signal){
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
}
async function nameFont(text,family=necklaceFont){
  try{await document.fonts?.load('96px '+family,text);}catch{ /* The existing serif fallback supports the same outline path. */ }
}

async function gift(line,{locale,loadFile,signal}){
  const spec=line.spec||{},kind=shopItems[line.sku].code,shade=spec.colour||'ivory';
  let logo=null;
  if(spec.designFile){
    const original=await attachment(line,loadFile,signal);
    if(original)try{logo=await globalThis.uvReadImage(original);}catch{ /* Show the remaining surface and lettering. */ }
  }
  checkActive(signal);
  const art=canvas(1,1),relief=canvas(1,1),finish=spec.finish||'matte',settings=surfaceFinishes[finish];
  paintGiftArtwork(art,relief,{...spec,finish,colour:shade,artImage:logo,message:spec.message||'',
    sampleLettering:!line.spec},giftSurfaces[kind],locale);
  // Retain legibility at close range while keeping the combined box textures light.
  const scaled=canvas(512,Math.max(1,Math.round(512*art.height/art.width)));
  scaled.getContext('2d').drawImage(art,0,0,scaled.width,scaled.height);
  const bump=canvas(scaled.width,scaled.height);
  bump.getContext('2d').drawImage(relief,0,0,bump.width,bump.height);
  const ink=new T.MeshPhysicalMaterial({map:texture(scaled),bumpMap:texture(bump,false),
    transparent:true,alphaTest:.025,depthWrite:false,roughness:settings.roughness,
    metalness:settings.metalness,clearcoat:settings.clearcoat,bumpScale:settings.relief,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const grain=kind==='gift-box'?(spec.material==='wood'?grainMap():paperGrain()):null;
  const group=makeGift(kind,shade,ink,grain);
  if(kind==='keychain'&&spec.material==='metal'){
    const disc=group.children[0].material;disc.metalness=.45;disc.roughness=.36;
  }
  if(kind==='gift-box'&&spec.material==='wood')
    group.children.slice(0,3).forEach(part=>part.material.color.lerp(new T.Color('#c7955d'),.38));
  group.userData.artworkUnavailable=!!spec.designFile&&!logo;
  return group;
}

function printedSurface(plan,source){
  const area=uvArea(plan),layers=globalThis.uvPrintTexture(plan,source,512/Math.max(area.w,area.h));
  const image=canvas(layers.W,layers.H),ctx=image.getContext('2d');
  ctx.drawImage(layers.white,0,0);ctx.globalAlpha=plan.white==='under'?1:.82;ctx.drawImage(layers.colour,0,0);
  const raised=plan.finish==='raised'&&plan.side!=='reverse';
  const ink=new T.MeshStandardMaterial({map:texture(image),transparent:true,alphaTest:.02,depthWrite:false,
    roughness:.8,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  if(plan.finish!=='matte'){
    const coat=canvas(layers.W,layers.H),paint=coat.getContext('2d');
    paint.fillStyle='white';paint.fillRect(0,0,coat.width,coat.height);
    if(raised)ink.bumpMap=texture(layers.mask,false);
    const gloss=canvas(layers.W,layers.H),gc=gloss.getContext('2d');
    gc.drawImage(layers.mask,0,0);gc.globalCompositeOperation='source-in';gc.fillStyle='#494949';gc.fillRect(0,0,gloss.width,gloss.height);
    paint.drawImage(gloss,0,0);ink.roughnessMap=texture(coat,false);
    if(raised)ink.bumpScale={fine:.005,medium:.011,bold:.018}[plan.relief];
  }
  return ink;
}
async function uvProduct(line,{loadFile,signal}){
  const sku=shopItems[line.sku],plan=line.uvPlan||uvDefaults(line.sku),refs=uvOriginals(plan);
  let source=null;
  const fontReady=globalThis.uvReadyFonts(plan).catch(()=>{});
  if(refs.length){
    const file=await attachment(line,loadFile,signal);
    if(file)try{source=await globalThis.uvSources(plan,file);}catch{ /* Render the submitted text and any built-in artwork. */ }
  }
  await fontReady;checkActive(signal);
  const group=new T.Group(),ink=printedSurface(plan,source),scale=.025;
  const w=sku.size[0]*scale,h=sku.size[1]*scale,shape=sku.shape,area=uvArea(plan),origin=uvWindowOrigin(plan);
  const clear=['glass','acrylic'].includes(plan.material);
  const body=material(stockColour[plan.material],plan.material==='metal'?.30:clear?.18:.54,plan.material==='metal'?.65:.02);
  if(clear){body.transparent=true;body.opacity=plan.side==='reverse'?.36:.68;body.depthWrite=false;}
  if(plan.material==='wood')body.map=grainMap();
  if(shape==='cylinder'){
    const radius=w*.5;
    mesh(group,new T.CylinderGeometry(radius*.98,radius,h,42,1,true,-Math.PI),body);
    const inner=material('#3f4748',.55,.25);
    inner.side=T.DoubleSide;
    mesh(group,new T.CylinderGeometry(radius*.93,radius*.94,h*.29,40,1,true),inner,0,-h*.355);
    const dark=mesh(group,new T.CircleGeometry(radius*.93,40),inner,0,-h*.21);dark.rotation.x=Math.PI/2;
    const base=mesh(group,new T.CircleGeometry(radius*.98,40),body,0,h/2);base.rotation.x=-Math.PI/2;
    const metal=material('#d4d6cc',.27,.65);
    const rim=mesh(group,new T.TorusGeometry(radius*.975,radius*.031,7,44),metal,0,-h/2);rim.rotation.x=Math.PI/2;
    const angle=area.w/sku.size[0]*2;
    const halfTaper=.01*area.h/sku.size[1];
    mesh(group,new T.CylinderGeometry(radius*(.995-halfTaper),radius*(.995+halfTaper),area.h*scale,64,1,true,-angle/2,angle),ink,0,0);
  }else{
    const d=(shape==='disc'?4:shape==='card'?1.3:shape==='case'?8:shape==='decal'?.65:5)*scale;
    if(shape==='disc'){
      const disc=mesh(group,new T.CylinderGeometry(w/2,w*.488,d,56),body);
      disc.rotation.x=Math.PI/2;
    }else{
      if(shape==='case'){
        const back=roundedFace(w,h,w*.13),cx=-w*.245,cy=h*.348;
        const aperture=roundedFace(w*.37,h*.202,w*.072,cx,cy);
        back.holes.push(aperture);
        solidShape(group,back,d,body,0,0,-d/2);
        const lip=roundedFace(w*.414,h*.224,w*.091,cx,cy);lip.holes.push(aperture);
        solidShape(group,lip,.035,material('#9e7c91',.4),0,0,d/2);
      }else if(shape==='card'){
        solidShape(group,roundedFace(w,h,w*.05),d,body,0,0,-d/2);
      }else{
        block(group,w,h,d,.045,body);
      }
      if(shape==='decal'){
        const corner=new T.Shape();
        corner.moveTo(w*.33,h*.5);corner.lineTo(w*.5,h*.31);corner.lineTo(w*.5,h*.5);corner.closePath();
        mesh(group,new T.ShapeGeometry(corner),material('#c7cacc'),0,0,d/2+.01);
      }
    }
    const y=h/2-(origin.y+area.h/2)*scale;
    const depth=plan.side==='reverse'?-d/2+.002:d/2+.003;
    if(clear)ink.side=T.DoubleSide;
    mesh(group,new T.PlaneGeometry(area.w*scale,area.h*scale),ink,0,y,depth);
  }
  group.userData.artworkUnavailable=!!refs.length&&!source;
  return group;
}

async function printedPart(line,{locale,loadFile,signal}){
  const spec=line.spec||{},shape=spec.printPlan?.shape||defaultShape(shopItems[line.sku].code);
  let vertices=null;
  if(spec.designFile){
    const file=await attachment(line,loadFile,signal);
    if(file)vertices=sourceStlVertices(await file.arrayBuffer());
  }
  const original=!!vertices;
  let front=shape;
  if(!vertices){
    const sample=!line.spec&&shape.kind!=='organiser'?(locale==='ar'?'دكان':'Dukaan'):'';
    const text=shape.text||sample;
    if(text)await nameFont(text);
    checkActive(signal);
    // A stored binary includes both sides and the original logo contours.
    front={...shape,text,logo:undefined,back:shape.back?{...shape.back,logo:undefined}:undefined};
    const outline=text?shapeName(canvas(1,1),text):null;
    const back=front.back?.text?shapeName(canvas(1,1),front.back.text):null;
    vertices=designTriangles(front,outline,null,{text:back});
  }
  checkActive(signal);
  const colour=printColours[spec.previewColour]||printColours.terracotta;
  const rawRoughness={pla:.58,petg:.39,resin:.45};
  const body=material(colour,spec.finish==='painted'?.29:spec.finish==='sanded'?.76:rawRoughness[spec.material]??.58);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  if(front.kind!=='organiser'){
    const colourBase=new T.Color(colour),dim=colourBase.clone().multiplyScalar(.56);
    const colours=new Float32Array(vertices.length),bright=new T.Color('#f4f1e5'),dark=new T.Color('#202323');
    const sides=front.back?['front','back']:['front'];
    const caps=sides.flatMap(side=>{const p=reliefPlanes(front,side);return [p.text,p.logo].filter(n=>n!=null);});
    const panels=sides.map(side=>qrPanel(front,side)).filter(Boolean);
    for(let i=0;i<vertices.length;i+=9){
      const qr=panels.reduce((n,p)=>n||qrTriangle(vertices,i,p),0);
      const marked=caps.some(z=>Math.abs(vertices[i+2]-z)<.00002||Math.abs(vertices[i+5]-z)<.00002||Math.abs(vertices[i+8]-z)<.00002);
      const selected=qr===2?bright:qr?dark:marked?dim:colourBase;
      for(let j=i;j<i+9;j+=3)selected.toArray(colours,j);
    }
    geometry.setAttribute('color',new T.BufferAttribute(colours,3));body.vertexColors=true;body.color.set('#ffffff');
  }
  geometry.center();geometry.computeVertexNormals();
  const group=new T.Group(),part=mesh(group,geometry,body);
  if(front.kind==='organiser')part.rotation.x=Math.PI*.5;
  group.userData.artworkUnavailable=!!spec.designFile&&!original;
  return group;
}

class PackedChainCurve extends T.CatmullRomCurve3 {
  constructor(points,slack){super(points);this.slack=slack;}
  getPoint(t,target) {
    const point=super.getPoint(t,target),u=3*t-1;
    if(!this.slack||u<=0||u>=1)return point;
    // Fold the extra strand across the top of the insert, lifting each return
    // over the preceding one. Both ends of the curve stay on the name's eyelets.
    const wave=this.slack*Math.sin(Math.PI*u)**2,angle=4*Math.PI*u;
    point.x+=1.26*wave*Math.sin(angle);
    point.y-=.60*wave*(1-Math.cos(angle));
    point.z+=.09*wave*(1+Math.sin(angle));
    return point;
  }
}

export function arrangePackedNecklace(pendant,anchors,length) {
  pendant.position.set(0,0,0);
  const bounds=new T.Box3().setFromObject(pendant);
  const target=-.92*length/45,y=T.MathUtils.clamp(target,-2.115-bounds.min.y,2.115-bounds.max.y);
  pendant.position.set(0,y,.26);
  const left=anchors[0].clone().add(pendant.position),right=anchors[1].clone().add(pendant.position);
  const w=Math.max(Math.abs(left.x)+.10,Math.abs(right.x)+.10,2.05-.014*Math.max(0,40-length));
  const high=1.83,slack=Math.min(1,Math.max(0,length-50)/70+Math.max(0,y-target)*.22);
  return new PackedChainCurve([left,new T.Vector3(-w,.8,.17),new T.Vector3(-w*.72,high,.16),
    new T.Vector3(0,high+.09,.16),new T.Vector3(w*.72,high,.16),new T.Vector3(w,.8,.17),right],slack);
}

async function necklace(line,{locale,signal}){
  const s=line.spec||{},name=s.inscription||(locale==='ar'?'نور':'Noor');
  const options=line.product?.necklaceOptions, option=options?.chainStyle?.[s.chainStyle],chain=option?.profile;
  registerNecklaceFonts(options);
  const family=necklaceFontFamily(s.latinFont,s.arabicFont,options);
  const modelKey=uploadedChainId(option);
  const [,uploaded]=await Promise.all([nameFont(name,family),modelKey?loadUploadedChain(option).catch(()=>null):null]);
  checkActive(signal);
  const profile=shapeName(canvas(1,1),name,family),group=new T.Group();
  const gold=new T.MeshPhysicalMaterial();
  finishMetal(gold,s.metalColour||'gold',s.finish||'polished');
  // Keep the fitted pendant and drape its chain on a soft jewellery insert.
  const {pendant,anchors}=makeNamePendant(profile,gold,Number(s.pendantSize)||32);
  const length=Number(s.chainLength)||45;
  const base=material('#384454',.98);
  block(group,5.55,4.45,.18,.083,base);
  const curve=arrangePackedNecklace(pendant,anchors,length);group.add(pendant);
  if(uploaded) {
    try {
      const geometry=makeUploadedChainGeometry(curve,uploaded,{surface:'flat',displayScale:curve.getLength()/Math.max(10,length-3)});
      group.add(new T.Mesh(geometry,gold));
    } catch {group.userData.artworkUnavailable=true;}
  } else if(modelKey) group.userData.artworkUnavailable=true;
  else group.add(new T.Mesh(makeChainGeometry(curve,chain??s.chainStyle),gold));
  return group;
}

function archedPanel(width,height){
  const shape=new T.Shape(),r=Math.min(width*.5,height*.48);
  shape.moveTo(-width/2,-height/2);shape.lineTo(width/2,-height/2);shape.lineTo(width/2,height/2-r);
  shape.bezierCurveTo(width/2,height/2+r*.32,-width/2,height/2+r*.32,-width/2,height/2-r);
  shape.closePath();return shape;
}
function solidShape(group,shape,depth,surface,x=0,y=0,z=0){
  return mesh(group,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:20}),surface,x,y,z);
}
function decor(line){
  const spec=line.spec||decorDefaults(line.sku),d=spec.decor,[w,h,depth]=d.size.map(n=>n/100);
  const colours={cobalt:'#3951cc',sand:'#dfc6a1',coral:'#f08873'};
  const colour=colours[d.colour]||stockColour[spec.material],polished=spec.finish==='polished';
  const surface=material(colour,polished?.23:spec.finish==='painted'?.48:.7,spec.material==='metal'?.60:.04);
  if(spec.material==='wood'&&spec.finish!=='painted')surface.map=grainMap();
  const lettering=d.colour==='cobalt'?'#fff':'#352e39',group=new T.Group();
  if(line.sku==='desk-object'){
    for(let j=0;j<11;j++){
      const k=j/10,diameter=.44+.56*Math.sin(k*Math.PI);
      const band=mesh(group,new T.TorusGeometry(1,.068,7,42),surface,0,h*(-.40+k*.82),0);
      band.rotation.x=Math.PI/2-.06;band.rotation.y=.04;
      band.scale.set(w*.48*diameter,depth*.46*diameter,h*.16);
    }
    if(d.display==='plinth'||d.text){
      block(group,w*.70,h*.13,depth*.88,.025,surface,0,-h*.49);
      inscription(group,d.text,w*.63,h*.10,0,-h*.49,depth*.441,lettering);
    }
  }else if(line.sku==='wall-piece'){
    // A continuous arch frames the crescent relief used by the decor designer.
    const arch=new T.Shape();
    arch.moveTo(-w*.5,-h*.5);arch.lineTo(-w*.5,h*.06);
    arch.bezierCurveTo(-w*.5,h*.646,w*.5,h*.646,w*.5,h*.06);
    arch.lineTo(w*.5,-h*.5);arch.lineTo(w*.414,-h*.5);arch.lineTo(w*.414,h*.06);
    arch.bezierCurveTo(w*.414,h*.55,-w*.414,h*.55,-w*.414,h*.06);
    arch.lineTo(-w*.414,-h*.5);arch.closePath();
    solidShape(group,arch,depth*.56,surface);
    const moon=new T.Shape();moon.absellipse(0,0,w*.425,h*.41,0,TAU,false,0);
    const cut=new T.Path();cut.absellipse(0,h*.055,w*.355,h*.336,0,TAU,true,0);moon.holes.push(cut);
    solidShape(group,moon,depth*.49,surface,0,-h*.02);
    if(d.display==='standoff'){
      for(const x of [-.455,.455])block(group,w*.06,h*.12,depth*.42,.014,surface,x*w,-h*.30,-depth*.19);
    }
    inscription(group,d.text,w*.48,h*.07,0,-h*.38,depth*.50,lettering);
  }else{
    const rear=surface;
    const rose=d.colour==='original'?material('#e5a5b1',.36):rear;
    const blue=d.colour==='original'?material('#7881c4',.36):rear;
    solidShape(group,archedPanel(w*.55,h*.96),depth*.23,rear,-w*.035,h*.02);
    solidShape(group,archedPanel(w*.53,h*.7),depth*.20,rose,w*.235,-h*.12,depth*.24);
    solidShape(group,archedPanel(w*.49,h*.54),depth*.16,blue,-w*.255,-h*.20,depth*.45);
    const baseH=h*(d.display==='foot'?.07:.035);
    block(group,w,baseH,depth,.018,surface,0,-h*.48,depth*.20);
    inscription(group,d.text,w*.43,h*.14,-w*.25,-h*.24,depth*.62,lettering);
  }
  return group;
}

/** Produce one independent prototype per design; copies may share its geometry and maps. */
async function packedCatalogueEnvelope(line,signal){
  const group=new T.Group(),selection=line.spec?.cataloguePrint,details=line.product.printDetails;
  const [w,h,d]=catalogueDimensions(line.product,selection).map(value=>value*.025);
  const colour=details.colours.find(v=>v.id===selection?.colours)?.hex||details.colours[0].hex;
  block(group,w,h,d,.08,material(colour,.8));
  try{
    const photo=await new T.TextureLoader().loadAsync(new URL(line.product.image,document.baseURI).href);
    photo.colorSpace=T.SRGBColorSpace;
    if(signal?.aborted){photo.dispose();checkActive(signal);}
    const size=Math.min(w,h)*.88;
    mesh(group,new T.PlaneGeometry(size,size),new T.MeshStandardMaterial({map:photo,roughness:.8}),0,0,d/2+.005);
  }catch(error){if(signal?.aborted)throw error;group.userData.artworkUnavailable=true;}
  return group;
}

export async function makePackedProduct(line,{locale='en',loadFile,signal}={}){
  checkActive(signal);
  const collection=shopItems[line.sku]?.group;
  let model;
  if(line.sku==='catalogue-print')model=await packedCatalogueEnvelope(line,signal);
  else if(collection==='uv')model=await uvProduct(line,{loadFile,signal});
  else if(collection==='gifts')model=await gift(line,{locale,loadFile,signal});
  else if(collection==='print')model=await printedPart(line,{locale,loadFile,signal});
  else if(collection==='jewellery')model=await necklace(line,{locale,signal});
  else if(collection==='decor')model=decor(line);
  else throw Error('Unknown catalogue item');
  if(signal?.aborted){
    // An input change can invalidate a preview while fonts or artwork are decoding.
    const resources=new Set();
    model.traverse(object=>{
      if(!object.isMesh)return;
      if(object.isInstancedMesh)object.dispose();
      resources.add(object.geometry);
      for(const surface of [].concat(object.material)){
        resources.add(surface);
        for(const map of Object.values(surface))if(map?.isTexture)resources.add(map);
      }
    });
    resources.forEach(resource=>resource.dispose());
    checkActive(signal);
  }
  model.rotation.x=-Math.PI/2;
  const bounds=new T.Box3().setFromObject(model),centre=bounds.getCenter(new T.Vector3());
  model.position.set(-centre.x,-bounds.min.y,-centre.z);
  const group=new T.Group();group.name=line.sku;group.userData.artworkUnavailable=!!model.userData.artworkUnavailable;
  group.add(model);group.updateMatrixWorld(true);
  return group;
}
