import { qrRelief } from './print-qr.js';
// Front artwork keeps the original shape fields so existing designs and quotes still open.
export function printFace(shape,side='front'){
  if(side!=='back'||shape.kind!=='keytag')return shape;
  const {kind,width,depth,wall,hole}=shape;
  return {kind,width,depth,wall,hole,text:'',lettering:'raised',relief:1,...shape.back};
}

export function raisedBackHeight(shape){
  const back=shape.kind==='keytag'&&shape.back;
  if(!back)return 0;
  return Math.max(back.text?.trim()&&back.lettering==='raised'?back.relief:0,
    back.logo?.style==='raised'?back.logo.depth:0,back.qr&&back.lettering==='raised'?qrRelief:0);
}

export function reliefPlanes(shape,side){
  const back=side==='back',face=printFace(shape,side),sign=back?-1:1;
  const base=raisedBackHeight(shape)+(back?0:shape.wall);
  const end=(style,depth)=>base+sign*(style==='engraved'?-depth:depth);
  return {base,text:face.text?.trim()?end(face.lettering,face.relief):null,
    logo:face.logo?end(face.logo.style,face.logo.depth):null,qr:face.qr?end(face.lettering,qrRelief):null};
}

// The STL and the dimensioned paper proof use the same rounded perimeter and eyelet.
export function printOutline(shape){
  const w=shape.width/2,h=shape.depth/2,r=Math.min(h*.56,8),outer=[],holes=[];
  for(const [cx,cy,start] of [[w-r,h-r,0],[-w+r,h-r,90],[-w+r,-h+r,180],[w-r,-h+r,270]]){
    for(let k=0;k<=8;k++){
      const a=(start+k*90/8)*Math.PI/180;outer.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);
    }
  }
  if(shape.kind==='keytag')holes.push(Array.from({length:40},(_,i)=>{
    const a=i*Math.PI/20;return [-w+4+shape.hole/2+Math.cos(a)*shape.hole/2,Math.sin(a)*shape.hole/2];
  }));
  return {outer,holes};
}
export const printColours={terracotta:'#ed9970',ivory:'#eee2c8',graphite:'#858d99',blue:'#629de4',sage:'#8cbaa8'};
