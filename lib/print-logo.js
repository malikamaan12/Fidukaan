// The quote stores placement and identity. The editable bitmap stays with the browser draft.
export const logoRasterLimit=320;
const whole=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
export function logoSpecification(input) {
  if(!input||typeof input.name!=='string'||!input.name.trim()||input.name.length>120||
     /[\\/\u0000-\u001f\u007f]/.test(input.name)||!whole(input.pw,1,logoRasterLimit)||!whole(input.ph,1,logoRasterLimit)||
     !whole(input.size,10,85)||!whole(input.x,0,100)||!whole(input.y,0,100)||
     !['raised','engraved'].includes(input.style)||!Number.isFinite(input.depth)||input.depth<.4||input.depth>2||
     Math.abs(input.depth*10-Math.round(input.depth*10))>1e-7)return null;
  const {name,pw,ph,size,x,y,style,depth}=input;
  return {name,pw,ph,size,x,y,style,depth};
}
export function hasEditableLogo(logo) {
  if(!logoSpecification(logo)||typeof logo.mask!=='string')return false;
  const bytes=Math.ceil(logo.pw*logo.ph/8);
  return logo.mask.length===Math.ceil(bytes/3)*4 && /^[A-Za-z0-9+/]+={0,2}$/.test(logo.mask) &&
    (logo.mask.endsWith('==')?2:logo.mask.endsWith('=')?1:0)===(3-bytes%3)%3;
}
export function faceLayout(shape,letters) {
  const margin=shape.kind==='keytag'?shape.hole+7:0;
  const face={left:-shape.width/2+margin+4,right:shape.width/2-4,bottom:-shape.depth/2+4,top:shape.depth/2-4};
  const width=face.right-face.left,height=face.top-face.bottom;
  let logo=null,spaces=[face];
  if(shape.logo){
    const a=shape.logo,scale=Math.min(width/a.pw,height/a.ph)*a.size/100;
    const w=scale*a.pw,h=scale*a.ph,travelX=width-w,travelY=height-h;
    const x=face.left+w/2+travelX*a.x/100,y=face.top-h/2-travelY*a.y/100;
    logo={x,y,width:w,height:h,travelX,travelY,leftMM:shape.width/2+x,topMM:shape.depth/2-y};
    const gap=Math.min(1,Math.min(width,height)*.04);
    spaces=[{...face,left:x+w/2+gap},{...face,right:x-w/2-gap},{...face,top:y-h/2-gap},{...face,bottom:y+h/2+gap}];
  }
  let text=null;
  if(letters){
    for(const box of spaces){
      const factor=Math.min((box.right-box.left)/letters.width,(box.top-box.bottom)/letters.height);
      if(factor>0&&(!text||factor>text.scale))text={x:(box.left+box.right)/2,y:(box.bottom+box.top)/2,scale:factor};
    }
  }
  return {face,logo,text};
}
export function placementFrame(shape,width,height){
  const scale=Math.min((width-18)/shape.width,(height-18)/shape.depth);
  return {cx:width/2,cy:height/2,scale:Math.max(.001,scale)};
}
