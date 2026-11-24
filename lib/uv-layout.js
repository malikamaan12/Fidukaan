import {qrUrl} from './print-qr.js';

export const uvFonts={sans:['Studio sans','خط الاستوديو'],serif:['Serif','خط كلاسيكي'],script:['Handwritten','خط يدوي']};
export const uvLayerTypes={text:['Text','نص'],image:['Image','صورة'],qr:['QR code','رمز QR']};
export const uvLayerLimit=5;
export const uvCustomInk=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
export const uvArchiveName='dukaan-artwork.zip';
const inside=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export const uvPercent=n=>Number.isFinite(n)&&n>=0&&n<=100&&Math.abs(n*100-Math.round(n*100))<1e-7;
export const uvRasterName=s=>typeof s==='string'&&s===s.trim()&&s.length<=200&&!/[\\/\x00-\x1f\x7f]/.test(s)&&/^.+\.(png|jpe?g|webp)$/i.test(s);
export const uvPixels=p=>Array.isArray(p)&&p.length===2&&p.every(n=>inside(n,1,16000))&&p[0]*p[1]<=40000000;
export function uvOriginals(plan){
  if(!plan)return [];
  const refs=[];
  if(plan.art==='upload')refs.push({key:'base',fileName:plan.fileName,pixels:plan.pixels});
  if(Array.isArray(plan.layers))for(const l of plan.layers)if(l?.type==='image')refs.push({key:String(l.id),fileName:l.fileName,pixels:l.pixels});
  return refs;
}
export function uvAttachmentName(plan){
  if(Array.isArray(plan?.layers)&&plan.layers.some(l=>l?.type==='image'))return uvArchiveName;
  return plan?.art==='upload'?plan.fileName||'':'';
}
export function uvLayers(raw,inks){
  if(!Array.isArray(raw)||raw.length>uvLayerLimit)return null;
  const ids=new Set(),layers=[];let qr=false;
  for(const item of raw){
    if(!item||!inside(item.id,1,999)||ids.has(item.id)||!Object.hasOwn(uvLayerTypes,item.type)||
       ![item.x,item.y].every(uvPercent)||!inside(item.size,5,100)||!inside(item.angle,-180,180)||
       typeof item.coat!=='boolean')return null;
    const l={id:item.id,type:item.type,x:item.x,y:item.y,size:item.size,angle:item.angle,coat:item.coat};
    if(item.type==='image'){
      if(!uvRasterName(item.fileName)||!uvPixels(item.pixels))return null;
      Object.assign(l,{fileName:item.fileName,pixels:[...item.pixels]});
    }else if(item.type==='text'){
      if(typeof item.text!=='string'||!item.text.trim()||item.text.length>80||!Object.hasOwn(inks,item.ink)||!Object.hasOwn(uvFonts,item.font))return null;
      Object.assign(l,{text:item.text.trim(),ink:item.ink,font:item.font});
      if(l.ink==='custom'){if(!uvCustomInk(item.inkHex))return null;l.inkHex=item.inkHex.toUpperCase();}
    }else{
      const url=qrUrl(item.url);if(qr||!url)return null;qr=true;Object.assign(l,{url});
    }
    ids.add(item.id);layers.push(l);
  }
  return layers;
}
export function uvFitBox(w,h,ratio,size,x,y,degrees){
  const angle=degrees*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const k=Math.min(w/(c*ratio+s),h/(s*ratio+c))*size/100;
  const width=k*ratio,height=k,bw=c*width+s*height,bh=s*width+c*height;
  return {w,h,width,height,bw,bh,cx:bw/2+(w-bw)*x/100,cy:bh/2+(h-bh)*y/100,angle};
}
export function uvLayerBox(area,item){
  const ratio=item.type==='image'&&uvPixels(item.pixels)?item.pixels[0]/item.pixels[1]:
    item.type==='text'?Math.min(36,Math.max(.9,Array.from(item.text||'').length*.62)):1;
  const b=uvFitBox(area.w,area.h,ratio,item.size,item.x,item.y,item.angle);
  return {...b,ppi:item.type==='image'&&item.pixels?Math.round(item.pixels[0]*25.4/b.width):null};
}
export function uvSelectionPosition(box,cx,cy){
  function axis(p,bound,extent){return extent>=bound-1e-6?50:Math.round(100*Math.max(0,Math.min(100,(p-extent/2)*100/(bound-extent))))/100;}
  return {x:axis(cx,box.w,box.bw),y:axis(cy,box.h,box.bh)};
}

