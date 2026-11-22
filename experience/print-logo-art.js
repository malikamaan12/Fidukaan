import { drawQrPlacement } from './print-qr-art.js';
import { traceName } from './name-outline.js';
import { faceLayout, hasEditableLogo, logoRasterLimit, placementFrame } from '../lib/print-logo.js';

const outlines=new Map();
export function logoProfile(logo){
  if(!hasEditableLogo(logo))throw Error('logoImage');
  const key=logo.pw+'x'+logo.ph+':'+logo.mask;
  if(outlines.has(key))return outlines.get(key);
  const bytes=atob(logo.mask),alpha=new Uint8Array(logo.pw*logo.ph);
  for(let i=0;i<alpha.length;i++)alpha[i]=(bytes.charCodeAt(i>>3)&(1<<(i%8)))?255:0;
  const profile=traceName(alpha,logo.pw,logo.ph);
  if(!profile)throw Error('logoEmpty');
  let points=0;
  for(const region of profile.polygons)for(const ring of region)points+=ring.length;
  if(profile.polygons.length>220||points>4800)throw Error('logoDetail');
  if(outlines.size>=4)outlines.delete(outlines.keys().next().value);
  outlines.set(key,profile);return profile;
}

// Opaque artwork uses the most common colour on its perimeter as paper.
// Transparent art retains every opaque colour, including white.
export function silhouette(rgba,width,height) {
  const pixels=width*height,buckets=new Map();
  let transparent=0;
  for(let i=0;i<pixels;i++){
    const j=i*4,x=i%width,y=Math.floor(i/width);
    if(rgba[j+3]<48)transparent++;
    else if(x===0||y===0||x===width-1||y===height-1){
      const key=(rgba[j]>>4)*256+(rgba[j+1]>>4)*16+(rgba[j+2]>>4);
      const bin=buckets.get(key)||[0,0,0,0];
      bin[0]++;for(let c=0;c<3;c++)bin[c+1]+=rgba[j+c];buckets.set(key,bin);
    }
  }
  const alphaOnly=transparent>=Math.max(1,pixels*.003);
  const bg=[0,0,0];let best=0;
  for(const bin of buckets.values())if(bin[0]>best){best=bin[0];for(let c=0;c<3;c++)bg[c]=bin[c+1]/bin[0];}
  const ink=new Uint8Array(pixels);let left=width,right=-1,top=height,bottom=-1;
  for(let i=0;i<pixels;i++){
    const j=i*4;if(rgba[j+3]<110)continue;
    if(!alphaOnly&&Math.abs(bg[0]-rgba[j])<44&&Math.abs(bg[1]-rgba[j+1])<44&&Math.abs(bg[2]-rgba[j+2])<44)continue;
    ink[i]=1;const x=i%width,y=Math.floor(i/width);
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<left||bottom<top)throw Error('logoEmpty');
  const pw=right-left+1,ph=bottom-top+1,packed=new Uint8Array(Math.ceil(pw*ph/8));
  for(let y=0;y<ph;y++)for(let x=0;x<pw;x++)if(ink[(y+top)*width+x+left]){
    const i=y*pw+x;packed[i>>3]|=1<<(i%8);
  }
  return {pw,ph,mask:btoa(String.fromCharCode(...packed))};
}
async function staticSvg(file){
  const text=await file.text();
  const doc=new DOMParser().parseFromString(text,'image/svg+xml'),svg=doc.documentElement;
  if(svg.localName!=='svg'||svg.namespaceURI!=='http://www.w3.org/2000/svg'||doc.querySelector('parsererror,script,foreignObject,animate,animateMotion,animateTransform,set'))throw Error('logoSvg');
  for(const element of svg.querySelectorAll('use,image,feImage')){
    const href=element.getAttribute('href')||element.getAttributeNS('http://www.w3.org/1999/xlink','href')||'';
    if(href&&!href.startsWith('#')&&!/^data:image\/(?:png|jpeg|webp);base64,/i.test(href))throw Error('logoSvg');
  }
  if(/@import\s|url\(\s*['"]?\s*(?:https?:|\/\/)/i.test(text))throw Error('logoSvg');
  const box=svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if(box?.length===4&&box.every(Number.isFinite)&&box[2]>0&&box[3]>0){
    const factor=logoRasterLimit/Math.max(box[2],box[3]);svg.setAttribute('width',String(Math.max(1,Math.round(box[2]*factor))));svg.setAttribute('height',String(Math.max(1,Math.round(box[3]*factor))));
  }
  // Decode as an isolated image, never as an element in the document.
  return new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'});
}
export async function readLogoArtwork(file){
  const ext=file.name.split('.').pop().toLowerCase();
  if(!['png','jpg','jpeg','webp','svg'].includes(ext))throw Error('logoType');
  if(!file.size||file.size>5000000)throw Error('logoSize');
  const blob=ext==='svg'?await staticSvg(file):file,url=URL.createObjectURL(blob);
  const image=new Image();image.decoding='async';
  try{
    image.src=url;try{await image.decode();}catch{throw Error('logoImage');}
    const w=image.naturalWidth,h=image.naturalHeight;
    if(!w||!h)throw Error('logoImage');
    const factor=Math.min(1,logoRasterLimit/Math.max(w,h)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('logoImage');
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const art=silhouette(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
    const name=file.name.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,120)||'logo.'+ext;
    const logo={name,...art,size:55,x:12,y:50,style:'raised',depth:1};
    logoProfile(logo);return logo;
  }finally{URL.revokeObjectURL(url);}
}
export function drawLogoPlacement(canvas,shape,letters,selected='logo') {
  if(!canvas||(!shape.logo&&!shape.qr))return;
  const rect=canvas.getBoundingClientRect();
  if(rect.width<1||rect.height<1)return;
  const ratio=Math.min(window.devicePixelRatio||1,2),w=Math.round(rect.width*ratio),h=Math.round(rect.height*ratio);
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  const ctx=canvas.getContext('2d'),frame=placementFrame(shape,rect.width,rect.height);
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,rect.width,rect.height);
  ctx.translate(frame.cx,frame.cy);ctx.scale(frame.scale,-frame.scale);
  const {logo,text,qr}=faceLayout(shape,letters),sw=shape.width,sh=shape.depth;
  ctx.beginPath();ctx.roundRect(-sw/2,-sh/2,sw,sh,Math.min(sh*.28,8));
  if(shape.kind==='keytag'){
    const cx=-sw/2+4+shape.hole/2;ctx.moveTo(cx+shape.hole/2,0);ctx.arc(cx,0,shape.hole/2,0,Math.PI*2);
  }
  ctx.fillStyle='#e3e9de';ctx.fill('evenodd');ctx.lineWidth=1/frame.scale;ctx.strokeStyle='#89978c';ctx.stroke();
  function paint(profile,x,y,scaleX,scaleY,colour){
    ctx.fillStyle=colour;
    for(const region of profile.polygons){
      ctx.beginPath();
      for(const ring of region){ring.forEach(([px,py],i)=>{if(i)ctx.lineTo(x+px*scaleX,y+py*scaleY);else ctx.moveTo(x+px*scaleX,y+py*scaleY);});ctx.closePath();}
      ctx.fill('evenodd');
    }
  }
  if(text&&letters)paint(letters,text.x,text.y,text.scale,text.scale,'#52675b');
  if(logo){
    const profile=logoProfile(shape.logo);
    paint(profile,logo.x,logo.y,logo.width/profile.width,logo.height/profile.height,'#9a4526');
  }
  if(qr)drawQrPlacement(ctx,shape.qr,qr);
  const active=selected==='qr'?qr:logo;if(!active)return;
  const pad=2/frame.scale;ctx.setLineDash([3/frame.scale,3/frame.scale]);ctx.strokeStyle='#a65332';
  ctx.strokeRect(active.x-active.width/2-pad,active.y-active.height/2-pad,active.width+2*pad,active.height+2*pad);ctx.setLineDash([]);
}
