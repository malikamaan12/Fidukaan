// The four-module quiet zone is included in every placement and physical measurement.
export const qrMargin=4,qrRelief=.5;
export function qrUrl(value){
  if(typeof value!=='string')return null;
  const raw=value.trim();
  if(!raw||raw.length>512||/[\s\\\u0000-\u001f\u007f]/u.test(raw))return null;
  try{
    const hostPort=/^[^/?#:]+\.[^/?#:]+:\d+(?=[/?#]|$)/u.test(raw);
    const implicit=hostPort||!/^[a-z][a-z\d+.-]*:/i.test(raw);
    if(implicit&&!/^[^/?#:]+\.[^/?#:]+(?=[:/?#]|$)/u.test(raw))return null;
    if(!implicit&&!/^https?:\/\/[^/?#]/i.test(raw))return null;
    const parsed=new URL(implicit?'https://'+raw:raw);
    if(!['http:','https:'].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password||parsed.href.length>512)return null;
    return parsed.href;
  }catch{return null;}
}
export function qrSpecification(q){
  if(!q||qrUrl(q.url)!==q.url||!q.url||!Number.isInteger(q.size)||q.size<15||q.size>100||
    ![q.x,q.y].every(v=>Number.isInteger(v)&&v>=0&&v<=100))return null;
  return {url:q.url,size:q.size,x:q.x,y:q.y};
}
export function qrPlacement(face,area){
  if(!face.qr)return null;
  const {size,x,y}=face.qr,w=area.right-area.left,h=area.top-area.bottom;
  const hasOther=!!(face.logo||face.text?.trim());
  const available=Math.min(w,h,hasOther?Math.max(w,h)*.72:Infinity);
  const width=available*size/100,travelX=w-width,travelY=h-width;
  const cx=area.left+width/2+travelX*x/100,cy=area.top-width/2-travelY*y/100;
  return {x:cx,y:cy,width,height:width,travelX,travelY,leftMM:cx+face.width/2,topMM:face.depth/2-cy};
}
// A preview result belongs to this face, its printable layout and the production scale.
export function qrScanKey(shape,side,scale,material,layer){
  const f=side==='back'?shape.back:shape;
  if(!f?.qr)return null;
  const a=f.logo,q=f.qr;
  const data=JSON.stringify([1,side,shape.width,shape.depth,shape.wall,shape.hole,(f.text||'').trim(),f.lettering,f.relief,
    a&&[a.name,a.pw,a.ph,a.size,a.x,a.y,a.style,a.depth],q.url,q.size,q.x,q.y,scale,material,layer]);
  let hash=2166136261;
  for(let i=0;i<data.length;i++)hash=Math.imul(hash^data.charCodeAt(i),16777619);
  return 'qr1-'+(hash>>>0).toString(16).padStart(8,'0');
}

