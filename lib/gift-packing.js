// Logical packing positions are shared by the editor, saved quotes and read-only previews.
const copiesPerDesign=4;

function packingPieces(lines,message){
  const pieces=[];
  lines.forEach((line,index)=>{
    const visible=Math.min(copiesPerDesign,line.quantity);
    for(let copy=0;copy<visible;copy++){
      const count=copy===visible-1?line.quantity-copy:1;
      pieces.push({key:index+'.'+copy,line:index,copy,count});
    }
  });
  if(message?.trim())pieces.push({key:'card',line:null,copy:0,count:1});
  return pieces;
}

const validTurn=turn=>Number.isInteger(turn)&&turn>=0&&turn<360&&turn%90===0;

export function giftPackingPlan(lines,message,layout){
  const pieces=packingPieces(lines,message);
  const columns=Math.max(2,Math.ceil(Math.sqrt((pieces.length+1)*4/3)));
  const rows=Math.max(2,Math.ceil((pieces.length+1)/columns));
  const capacity=columns*rows;
  const saved=new Map((layout?.positions||[]).map(p=>[p.key,p]));
  const occupied=new Set();
  for(const piece of pieces){
    const p=saved.get(piece.key);
    piece.turn=validTurn(p?.turn)?p.turn:0;
    if(p&&Number.isInteger(p.slot)&&p.slot>=0&&p.slot<capacity&&!occupied.has(p.slot)){
      piece.slot=p.slot;occupied.add(p.slot);
    }
  }
  // Fill the centre first so a small selection sits together in the open tray.
  const distance=i=>((i%columns+.5)/columns-.5)**2+((Math.floor(i/columns)+.5)/rows-.5)**2;
  const empty=Array.from({length:capacity},(_,i)=>i).filter(i=>!occupied.has(i))
    .sort((a,b)=>distance(a)-distance(b)||a-b);
  let next=0;
  for(const piece of pieces)if(piece.slot===undefined)piece.slot=empty[next++];
  return {columns,rows,pieces};
}

export function giftPackingLayout(plan){
  return {version:1,positions:plan.pieces.map(({key,slot,turn})=>({key,slot,turn}))};
}

export function readGiftPacking(raw,lines,message){
  if(!raw||raw.version!==1||!Array.isArray(raw.positions))return null;
  const plan=giftPackingPlan(lines,message);
  if(raw.positions.length!==plan.pieces.length)return null;
  const keys=new Set(plan.pieces.map(p=>p.key)),slots=new Set(),capacity=plan.columns*plan.rows;
  for(const p of raw.positions){
    if(!p||!keys.delete(p.key)||!Number.isInteger(p.slot)||p.slot<0||p.slot>=capacity||slots.has(p.slot)||!validTurn(p.turn))return null;
    slots.add(p.slot);
  }
  return giftPackingLayout(giftPackingPlan(lines,message,raw));
}

// Saved browser lines have stable IDs, while a quote references the order of the submitted designs.
export function remapGiftPacking(layout,oldIds,lines,message){
  const nextIndices=new Map(lines.map((line,i)=>[line.id,i]));
  const positions=[];
  for(const p of layout.positions){
    if(p.key==='card'){positions.push(p);continue;}
    const [previous,copy]=p.key.split('.');
    const next=nextIndices.get(oldIds[Number(previous)]);
    if(next!==undefined)positions.push({...p,key:next+'.'+copy});
  }
  return giftPackingLayout(giftPackingPlan(lines,message,{positions}));
}

export function moveGiftPiece(plan,key,slot,turn){
  const layout=giftPackingLayout(plan),piece=layout.positions.find(p=>p.key===key);
  if(!piece||!Number.isInteger(slot)||slot<0||slot>=plan.columns*plan.rows||!validTurn(turn))return null;
  const other=layout.positions.find(p=>p.slot===slot&&p!==piece);
  if(other)other.slot=piece.slot;
  piece.slot=slot;piece.turn=turn;
  return layout;
}
