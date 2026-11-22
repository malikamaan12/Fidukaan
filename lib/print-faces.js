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
