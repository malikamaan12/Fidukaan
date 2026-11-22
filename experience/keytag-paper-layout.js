// Coordinates are physical millimetres from the top-left of an A4 sheet.
export const paperMargin=15,overlap=10;
const portrait=[210,297],landscape=[297,210];

function windows(length,pane,qr){
  if(length<=pane)return [(length-pane)/2];
  const step=pane-overlap,minimum=Math.ceil((length-overlap)/step);
  for(let count=minimum;count<=minimum+1;count++){
    const firstMin=length-pane-(count-1)*step,centre=firstMin/2;
    let first=qr?null:centre;
    // Pick the most centred grid of this length that covers the tag and contains
    // the complete code on one sheet. Only add a sheet if every shorter grid splits it.
    if(qr)for(let i=0;i<count;i++){
      const low=Math.max(firstMin,qr.end-pane-i*step),high=Math.min(0,qr.start-i*step);
      if(low>high+1e-8)continue;
      const candidate=Math.max(low,Math.min(centre,high));
      if(first===null||Math.abs(candidate-centre)<Math.abs(first-centre))first=candidate;
    }
    if(first!==null)return Array.from({length:count},(_,i)=>first+i*step);
  }
  throw Error('proofSize');
}

export function paperSheets(width,height,faces){
  const [pw,ph]=portrait,bodyTop=64,bodyBottom=ph-37,sectionGap=6;
  function linkHeight(face){return face.lines.length?7+face.lines.length*4:0;}
  const heights=faces.map(face=>18+height+linkHeight(face));
  const spare=bodyBottom-bodyTop-sectionGap-heights[0]-heights[1];
  if(width<=pw-2*paperMargin-2&&spare>=2){
    let start=bodyTop;
    const sections=faces.map((face,i)=>{
      const total=heights[i]+spare/2,top=start,artTop=top+11;
      start+=total+sectionGap;
      return {side:face.side,top,frame:{x:paperMargin,y:artTop,w:pw-2*paperMargin,h:total-18-linkHeight(face)},
        destinationY:top+total-linkHeight(face)+1};
    });
    return [{size:portrait,sections}];
  }
  function pages(size){
    const [w,h]=size,result=[];
    for(const face of faces){
      const area={x:paperMargin,y:50,w:w-2*paperMargin,h:h-74-linkHeight(face)};
      const q=face.box;
      if(q&&(q.size>area.w||q.size>area.h))return null;
      const zone=(at,length,pane)=>{
        if(!q)return null;
        const pad=Math.min(1,(pane-q.size)/2);
        return {start:Math.max(0,at-pad),end:Math.min(length,at+q.size+pad)};
      };
      const columns=windows(width,area.w,zone(q?.left,width,area.w));
      const rows=windows(height,area.h,zone(q?.top,height,area.h));
      for(let row=0;row<rows.length;row++)for(let col=0;col<columns.length;col++){
        const tile={row,col,rows:rows.length,cols:columns.length,x:columns[col],y:rows[row]};
        result.push({size,sections:[{side:face.side,top:42,frame:area,tile,destinationY:area.y+area.h+5.5}]});
      }
    }
    return result;
  }
  const upright=pages(portrait),across=pages(landscape);
  return across&&across.length<upright.length?across:upright;
}

