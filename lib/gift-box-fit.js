import {giftProductDimensions,giftCardDimensions} from './gift-product-dimensions.js';
import {shopItems} from './shop-catalogue.js';

const giftBoxSizes={
  small:{name:['Small','صغير'],dimensions:[200,150,65],extra:{kraft:0,cobalt:0,wood:0}},
  medium:{name:['Medium','متوسط'],dimensions:[300,225,95],extra:{kraft:7,cobalt:10,wood:18}},
  large:{name:['Large','كبير'],dimensions:[400,300,130],extra:{kraft:16,cobalt:24,wood:41}},
  xl:{name:['Extra large','كبير جداً'],dimensions:[540,405,180],extra:{kraft:28,cobalt:44,wood:73}}
};

// Millimetres. Each article has tissue around it and the box closes above the tallest stack.
const wall=3,gap=2,lidClearance=4,layerGap=1;
const stackableShapes=new Set(['disc','card','glass','decal','tile','plaque','case']);
function canStack(line){
  if(!line)return false;
  const item=shopItems[line.sku];
  return item.group==='uv'&&stackableShapes.has(item.shape)||item.code==='keytag'||item.code==='nameplate';
}

// Split the remaining floor into maximal empty rectangles after occupying one block.
// Free rectangles may overlap each other. Every occupied footprint is removed from all of them.
function removeFootprint(free,block){
  const result=[];
  const right=block.x+block.w,front=block.z+block.d;
  for(const r of free){
    const farX=r.x+r.w,farZ=r.z+r.d;
    if(block.x>=farX||right<=r.x||block.z>=farZ||front<=r.z){result.push(r);continue;}
    if(r.x<block.x)result.push({...r,w:block.x-r.x});
    if(right<farX)result.push({...r,x:right,w:farX-right});
    if(r.z<block.z)result.push({...r,d:block.z-r.z});
    if(front<farZ)result.push({...r,z:front,d:farZ-front});
  }
  return result.filter((r,i)=>!result.some((other,j)=>i!==j&&other.x<=r.x&&other.z<=r.z&&
    other.x+other.w>=r.x+r.w&&other.z+other.d>=r.z+r.d&&
    (j<i||other.w>r.w||other.d>r.d)));
}
function earlierScore(a,b){
  if(!b)return true;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]<b[i];
  return false;
}
function candidateFor(piece,remaining,maxLayers,free,strategy){
  let best,score;
  const [w,d,h]=piece.dims;
  for(const turn of [piece.turn,(piece.turn+90)%360]){
    const sideways=turn%180!==0,width=sideways?d:w,depth=sideways?w:d;
    const stepX=width+gap,stepZ=depth+gap,layerStep=h+layerGap;
    for(const r of free){
      const across=Math.floor(r.w/stepX),deep=Math.floor(r.d/stepZ);
      if(!across||!deep)continue;
      const levels=Math.min(maxLayers,remaining),stacks=Math.floor(remaining/levels);
      const cols=Math.min(across,stacks),rows=Math.min(deep,Math.floor(stacks/cols));
      const count=cols*rows*levels,bw=cols*stepX,bd=rows*stepZ;
      const x=strategy==='preferred'?Math.max(r.x,Math.min(r.x+r.w-bw,piece.aimX-bw/2)):r.x;
      const z=strategy==='preferred'?Math.max(r.z,Math.min(r.z+r.d-bd,piece.aimZ-bd/2)):r.z;
      const distance=(x+bw/2-piece.aimX)**2+(z+bd/2-piece.aimZ)**2;
      const shortWaste=Math.min(r.w-bw,r.d-bd),waste=r.w*r.d-bw*bd,rotated=Number(turn!==piece.turn);
      const rank=strategy==='preferred'?[-count,rotated,distance,shortWaste,waste]:
        strategy==='rows'?[-count,z+bd,x,shortWaste,rotated]:[-count,shortWaste,waste,rotated,z,x];
      if(!earlierScore(rank,score))continue;
      score=rank;
      best={block:{x,z,w:bw,d:bd},placement:{key:piece.key,x:x+stepX/2,z:z+stepZ/2,y:0,width,depth,height:h,
        count,cols,rows,levels,stepX,stepZ,layerStep,turn}};
    }
  }
  return best;
}
function cardOnTop(piece,placements,supports,clearHeight){
  for(const base of supports){
    const y=base.y+(base.levels-1)*base.layerStep+base.height+layerGap;
    if(y+giftCardDimensions[2]>clearHeight)continue;
    for(const turn of [piece.turn,(piece.turn+90)%360]){
      const width=giftCardDimensions[turn%180?1:0],depth=giftCardDimensions[turn%180?0:1];
      if(width+gap>base.width||depth+gap>base.depth)continue;
      const {x,z}=base;
      const blocked=placements.some(p=>p.y<y+giftCardDimensions[2]&&p.y+(p.levels-1)*p.layerStep+p.height>y&&
        x+width/2>p.x-p.width/2&&x-width/2<p.x+(p.cols-1)*p.stepX+p.width/2&&
        z+depth/2>p.z-p.depth/2&&z-depth/2<p.z+(p.rows-1)*p.stepZ+p.depth/2);
      if(!blocked)return {key:'card',x,z,y,width,depth,height:giftCardDimensions[2],count:1,cols:1,rows:1,levels:1,
        stepX:width+gap,stepZ:depth+gap,layerStep:giftCardDimensions[2]+layerGap,turn};
    }
  }
  return null;
}
function packPieces(pieces,dimensions,strategy){
  const [width,depth,height]=dimensions,clearHeight=height-lidClearance;
  const boxFloor={x:wall-gap/2,z:wall-gap/2,w:width-2*wall+gap,d:depth-2*wall+gap};
  let free=[boxFloor],packed=0;
  const placements=[],outside=[],towers=[],supports=[];
  const sorted=[...pieces].sort((a,b)=>{
    if(strategy==='preferred')return a.slot-b.slot;
    if(a.key==='card'||b.key==='card')return Number(a.key==='card')-Number(b.key==='card');
    const major=p=>strategy==='rows'?Math.max(p.dims[0],p.dims[1]):p.dims[0]*p.dims[1];
    return major(b)-major(a)||a.slot-b.slot;
  });
  for(const piece of sorted){
    const [w,d,h]=piece.dims;
    let remaining=piece.count;
    const room=clearHeight>=h,maxLayers=piece.stackable?Math.floor((clearHeight+layerGap)/(h+layerGap)):1;
    const fitsFloor=(w+gap<=boxFloor.w&&d+gap<=boxFloor.d)||(d+gap<=boxFloor.w&&w+gap<=boxFloor.d);
    while(remaining&&room&&fitsFloor){
      let match=strategy==='preferred'?candidateFor(piece,remaining,maxLayers,free,strategy):null;
      if(!match&&piece.stackable){
        for(const t of towers){
          if(t.line!==piece.line||t.layers>=maxLayers)continue;
          const levels=Math.min(remaining,maxLayers-t.layers),p=t.placement;
          const upper={...p,key:piece.key,y:t.layers*p.layerStep,count:levels,levels,
            turn:piece.turn%180===p.turn%180?piece.turn:p.turn};
          placements.push(upper);if(piece.supportsCard)supports.push(upper);
          packed+=levels;remaining-=levels;t.layers+=levels;
          if(!remaining)break;
        }
      }
      if(!remaining)break;
      match=match||candidateFor(piece,remaining,maxLayers,free,strategy);
      if(!match){
        const onTop=piece.key==='card'&&cardOnTop(piece,placements,supports,clearHeight);
        if(onTop){placements.push(onTop);packed++;remaining--;}
        break;
      }
      const p=match.placement;
      placements.push(p);packed+=p.count;remaining-=p.count;
      free=removeFootprint(free,match.block);
      if(piece.supportsCard)supports.push(p);
      if(piece.stackable&&p.cols===1&&p.rows===1&&p.levels<maxLayers)towers.push({line:piece.line,placement:p,layers:p.levels});
    }
    if(remaining)outside.push({key:piece.key,count:remaining,reason:!room?'height':!fitsFloor?'dimensions':'space'});
  }
  return {placements,outside,packed};
}
function fitGiftBox(lines,plan,size){
  const dimensions=giftBoxSizes[size].dimensions,[w,d]=dimensions;
  const stocks=lines.map(giftProductDimensions);
  const pieces=plan.pieces.map(p=>({...p,dims:p.key==='card'?giftCardDimensions:stocks[p.line],stackable:canStack(lines[p.line]),
    supportsCard:canStack(lines[p.line])||lines[p.line]?.sku==='gift-box',
    aimX:(p.slot%plan.columns+.5)*w/plan.columns,aimZ:(Math.floor(p.slot/plan.columns)+.5)*d/plan.rows}));
  const total=pieces.reduce((sum,p)=>sum+p.count,0);
  let result;
  for(const method of ['preferred','compact','rows']){
    const attempt=packPieces(pieces,dimensions,method);
    if(!result||attempt.packed>result.packed)result=attempt;
    if(result.packed===total)break;
  }
  return {size,dimensions,total,...result};
}
function nextGiftBox(lines,plan,size){
  const sizes=Object.keys(giftBoxSizes);
  for(const larger of sizes.slice(sizes.indexOf(size)+1)){
    const fit=fitGiftBox(lines,plan,larger);
    if(fit.packed===fit.total)return larger;
  }
  return null;
}
function giftBoxDimensionsLabel(size,locale){
  const ar=locale==='ar',n=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-GB',{maximumFractionDigits:1});
  return '\u2066'+giftBoxSizes[size].dimensions.map(mm=>n.format(mm/10)).join(' × ')+'\u2069 '+(ar?'سم':'cm');
}

export {giftBoxSizes,fitGiftBox,nextGiftBox,giftBoxDimensionsLabel};
