import {readGiftDetails} from './gift-box-options.js';
import {giftPackingPlan,giftPackingLayout} from './gift-packing.js';
import {fitGiftBox,giftBoxSizes} from './gift-box-fit.js';

const sizes=Object.keys(giftBoxSizes);
const positive=n=>Number.isSafeInteger(n)&&n>0;

function splitBoxCount(split){
  return split.groups.reduce((sum,g)=>sum+g.repeat,0);
}
function splitBoxAt(split,index){
  if(!Number.isSafeInteger(index)||index<0)return null;
  let first=0;
  for(const group of split.groups){
    const end=first+group.repeat;
    if(index<end)return {group,first,last:end-1};
    first=end;
  }
  return null;
}
function boxSizeCounts(split){
  const counts={};
  for(const g of split.groups)counts[g.size]=(counts[g.size]||0)+g.repeat;
  return counts;
}
// Keys and line indices stay in the order of the original enquiry and its uploaded artwork.
function withCardSlot(plan){
  if(plan.pieces.some(p=>p.key==='card'))return plan;
  const occupied=new Set(plan.pieces.map(p=>p.slot));
  let slot=0;while(occupied.has(slot))slot++;
  return {...plan,pieces:[...plan.pieces,{key:'card',line:null,copy:0,count:1,slot,turn:0}]};
}
function parcelPlan(plan,parts,positions){
  if(parts.some(p=>p.key==='card'))plan=withCardSlot(plan);
  const counts=new Map(parts.map(p=>[p.key,p.count]));
  const poses=new Map(positions?.map(p=>[p.key,p]));
  const pieces=plan.pieces.filter(p=>counts.has(p.key)).map(p=>({...p,...poses.get(p.key),count:counts.get(p.key)}));
  return {...plan,pieces};
}
// A position belongs to one numbered box. An untouched box uses the order's initial layout.
function readPositions(raw,subset){
  if(!Array.isArray(raw)||raw.length!==subset.pieces.length)return null;
  const byKey=new Map(),slots=new Set(),capacity=subset.columns*subset.rows;
  for(const p of raw){
    if(!p||byKey.has(p.key)||slots.has(p.slot)||!Number.isInteger(p.slot)||p.slot<0||p.slot>=capacity||
      ![0,90,180,270].includes(p.turn))return null;
    slots.add(p.slot);byKey.set(p.key,p);
  }
  if(subset.pieces.some(p=>!byKey.has(p.key)))return null;
  return subset.pieces.map(({key})=>({key,slot:byKey.get(key).slot,turn:byKey.get(key).turn}));
}
function positionFields(positions,subset){
  return positions?.some((p,i)=>p.slot!==subset.pieces[i].slot||p.turn!==subset.pieces[i].turn)?{positions}:{};
}
function addRun(groups,group,repeat=group.repeat){
  if(!repeat)return;
  const last=groups.at(-1);
  if(last&&last.size===group.size&&last.packaging===group.packaging&&last.recipient===group.recipient&&last.message===group.message&&
    last.parts.length===group.parts.length&&
    last.parts.every((p,i)=>p.key===group.parts[i].key&&p.count===group.parts[i].count)&&
    JSON.stringify(last.positions)===JSON.stringify(group.positions)){
    last.repeat+=repeat;
  }else groups.push({...group,repeat});
}
function readGiftSplit(raw,plan){
  if(![1,2].includes(raw?.version)||!Array.isArray(raw.groups)||!raw.groups.length)return null;
  const personal=raw.version===2;
  if(personal)plan=withCardSlot(plan);
  const remaining=new Map(plan.pieces.filter(p=>!personal||p.key!=='card').map(p=>[p.key,p.count]));
  const groups=[];
  const itemCount=[...remaining.values()].reduce((sum,n)=>sum+n,0);
  let cardOnly=0;
  for(const g of raw.groups){
    if(!g||typeof g.size!=='string'||!Object.hasOwn(giftBoxSizes,g.size)||!positive(g.repeat)||
      !Array.isArray(g.parts)||!g.parts.length||g.parts.length>plan.pieces.length)return null;
    const details=personal?readGiftDetails(g):null;
    if(personal?!details:['packaging','recipient','message'].some(key=>Object.hasOwn(g,key)))return null;
    const counts=new Map();
    for(const p of g.parts){
      if(!p||counts.has(p.key)||!positive(p.count))return null;
      if(personal&&p.key==='card'){
        if(!details.message||p.count!==1)return null;
      }else{
        if(!remaining.has(p.key))return null;
        const available=remaining.get(p.key);
        if(g.repeat>Math.floor(available/p.count))return null;
        remaining.set(p.key,available-p.count*g.repeat);
      }
      counts.set(p.key,p.count);
    }
    if(personal&&Boolean(details.message)!==counts.has('card'))return null;
    // Cards separated from their gifts still represent at most one card per original gift.
    if(personal&&counts.size===1&&counts.has('card')&&(cardOnly+=g.repeat)>itemCount)return null;
    const parts=plan.pieces.filter(p=>counts.has(p.key)).map(p=>({key:p.key,count:counts.get(p.key)}));
    const group={size:g.size,repeat:g.repeat,parts,...details};
    if(Object.hasOwn(g,'positions')){
      const subset=parcelPlan(plan,parts),positions=readPositions(g.positions,subset);
      if(!positions)return null;
      Object.assign(group,positionFields(positions,subset));
    }
    addRun(groups,group);
  }
  const result={version:raw.version,groups};
  return splitBoxCount(result)>=2&&[...remaining.values()].every(n=>n===0)?result:null;
}
function giftSplitFits(lines,plan,split){
  return split.groups.every(group=>{
    const fit=fitGiftBox(lines,parcelPlan(plan,group.parts,group.positions),group.size);
    return fit.packed===fit.total;
  });
}
function smallestParcel(lines,plan,parts,previousPositions,minimumSize=sizes[0]){
  if(!parts.length)return null;
  const subset=parcelPlan(plan,parts);
  let restored;
  if(previousPositions){
    const keys=new Set(parts.map(p=>p.key));
    const saved=new Map(previousPositions.filter(p=>keys.has(p.key)&&p.slot<plan.columns*plan.rows).map(p=>[p.key,p]));
    const occupied=new Set([...saved.values()].map(p=>p.slot));
    const positions=subset.pieces.map(({key,slot,turn})=>{
      if(saved.has(key))return saved.get(key);
      if(occupied.has(slot)){slot=0;while(occupied.has(slot))slot++;}
      occupied.add(slot);return {key,slot,turn};
    });
    restored=positionFields(positions,subset).positions;
  }
  for(const size of sizes.slice(sizes.indexOf(minimumSize))){
    if(restored){
      const preferred=fitGiftBox(lines,parcelPlan(plan,parts,restored),size);
      if(preferred.packed===preferred.total)return {size,repeat:1,parts,positions:restored};
    }
    const fit=fitGiftBox(lines,subset,size);
    if(fit.packed===fit.total)return {size,repeat:1,parts};
  }
  return null;
}
function placedParts(plan,fit){
  const placed=new Map();
  for(const p of fit.placements)placed.set(p.key,(placed.get(p.key)||0)+p.count);
  return plan.pieces.filter(p=>placed.has(p.key)).map(p=>({key:p.key,count:placed.get(p.key)}));
}
// Fill one XL tray, then size that parcel down if possible. Repeated identical
// trays are stored as one run, even when an order contains thousands of copies.
function suggestGiftSplit(lines,plan){
  const remaining=new Map(plan.pieces.map(p=>[p.key,p.count]));
  const groups=[];
  while(remaining.size){
    const outstanding=[...remaining].map(([key,count])=>({key,count}));
    let fit=fitGiftBox(lines,parcelPlan(plan,outstanding),'xl');
    if(!fit.packed||fit.outside.some(p=>p.reason!=='space'))return null;
    if(!groups.length&&fit.packed===fit.total)return null;
    let parts=placedParts(plan,fit),group=smallestParcel(lines,plan,parts);
    // Reducing a bulk quantity can change the fitter's choice of stack or turn.
    // Keep only a subset the same fitter can reproduce from its saved allocation.
    while(!group){
      fit=fitGiftBox(lines,parcelPlan(plan,parts),'xl');
      if(!fit.packed)return null;
      parts=placedParts(plan,fit);group=smallestParcel(lines,plan,parts);
    }
    const repeat=Math.min(...parts.map(p=>Math.floor(remaining.get(p.key)/p.count)));
    addRun(groups,group,repeat);
    for(const p of parts){
      const left=remaining.get(p.key)-p.count*repeat;
      if(left)remaining.set(p.key,left);else remaining.delete(p.key);
    }
  }
  return groups.length?{version:1,groups}:null;
}
function changeParts(plan,parts,key,delta){
  const counts=new Map(parts.map(p=>[p.key,p.count]));
  counts.set(key,(counts.get(key)||0)+delta);
  return plan.pieces.filter(p=>counts.get(p.key)>0).map(p=>({key:p.key,count:counts.get(p.key)}));
}
// Edit two box numbers without expanding repeated box patterns. Source removal
// shifts the displayed destination number only when the whole source was emptied.
function transferGiftPart(lines,plan,split,{from,to,key,count},defaultPackaging='kraft'){
  const personal=split.version===2;
  if(personal){if(key==='card')return {error:'personalised'};plan=withCardSlot(plan);}
  const total=splitBoxCount(split),source=splitBoxAt(split,from);
  const destination=to==='new'?null:splitBoxAt(split,to);
  if(!source||to===from||(to!=='new'&&!destination))return {error:'destination'};
  const available=source.group.parts.find(p=>p.key===key)?.count||0;
  if(!positive(count)||count>available)return {error:'quantity'};
  const left=changeParts(plan,source.group.parts,key,-count);
  if(personal&&!left.some(p=>p.key!=='card')&&(source.group.recipient||source.group.message))return {error:'personalised'};
  if(!left.length&&to==='new')return {error:'empty'};
  const combined=changeParts(plan,destination?.group.parts||[],key,count);
  const next=smallestParcel(lines,plan,combined,destination?.group.positions);
  if(!next)return {error:'capacity'};
  const updated=left.length?smallestParcel(lines,plan,left,source.group.positions):null;
  if(left.length&&!updated)return {error:'capacity'};
  if(personal){
    Object.assign(next,destination?readGiftDetails(destination.group):{packaging:defaultPackaging,recipient:'',message:''});
    if(updated)Object.assign(updated,readGiftDetails(source.group));
  }
  if(!updated&&total===2&&to!=='new')return {single:next.size,index:0,...(personal?{details:readGiftDetails(next)}:{}),...(next.positions?{layout:{version:1,positions:next.positions}}:{})};
  const edits=new Map([[from,updated]]);
  if(destination)edits.set(to,next);
  const groups=replaceBoxes(split,edits);
  if(to==='new')addRun(groups,next);
  const newIndex=to==='new'?total:to;
  return {split:{version:split.version,groups},index:newIndex-(!updated&&from<newIndex?1:0)};
}
function replaceBoxes(split,edits){
  const positions=[...edits.keys()].sort((a,b)=>a-b);
  const groups=[];
  let first=0;
  for(const g of split.groups){
    const end=first+g.repeat;
    let cursor=first;
    for(const index of positions){
      if(index<first||index>=end)continue;
      addRun(groups,g,index-cursor);
      if(edits.get(index))addRun(groups,edits.get(index));
      cursor=index+1;
    }
    addRun(groups,g,end-cursor);first=end;
  }
  return groups;
}
// A card edit can use a spare space in an existing parcel without moving the customer's gifts.
function updateGiftSplitCard(lines,plan,split){
  const needsCard=plan.pieces.some(p=>p.key==='card');
  if(needsCard===split.groups.some(g=>g.parts.some(p=>p.key==='card')))return null;
  let index=0;
  for(const g of split.groups){
    if(needsCard||g.parts.some(p=>p.key==='card')){
      const parts=changeParts(plan,g.parts,'card',needsCard?1:-1);
      const resized=parts.length?smallestParcel(lines,plan,parts,g.positions):null;
      if(!parts.length||resized&&sizes.indexOf(resized.size)<=sizes.indexOf(g.size)){
        const replacement=resized?{...resized,size:g.size}:null;
        const candidate=readGiftSplit({version:1,groups:replaceBoxes(split,new Map([[index,replacement]]))},plan);
        if(candidate&&giftSplitFits(lines,plan,candidate))return candidate;
      }
    }
    index+=g.repeat;
  }
  return null;
}
function setGiftParcelLayout(lines,plan,split,index,raw){
  const group=splitBoxAt(split,index)?.group;
  if(!group)return null;
  const subset=parcelPlan(plan,group.parts),positions=readPositions(raw,subset);
  if(!positions)return null;
  const fit=fitGiftBox(lines,parcelPlan(plan,group.parts,positions),group.size);
  if(fit.packed!==fit.total)return null;
  const edited={...group,repeat:1};delete edited.positions;
  Object.assign(edited,positionFields(positions,subset));
  return {version:split.version,groups:replaceBoxes(split,new Map([[index,edited]]))};
}

function giftParcelDetails(box,index){
  const entry=box.split&&splitBoxAt(box.split,index);
  if(!entry)return {packaging:box.packaging,recipient:box.recipient||'',message:box.message};
  const g=entry.group;
  if(box.split.version===2)return {packaging:g.packaging,recipient:g.recipient,message:g.message};
  const card=g.parts.some(p=>p.key==='card');
  return {packaging:box.packaging,recipient:(box.message?card:index===0)?box.recipient||'':'',message:card?box.message:''};
}

// The first personal edit keeps the shared card in the box that already contained it.
// Product keys remain order-wide, while each addressed card occupies one local slot.
function personaliseGiftParcel(lines,box,index,patch){
  if(!box.split||!splitBoxAt(box.split,index)||!patch||Object.keys(patch).length!==1||
    !['packaging','recipient','message'].includes(Object.keys(patch)[0]))return {error:'details'};
  const next=readGiftDetails({...giftParcelDetails(box,index),...patch});
  if(!next)return {error:'details'};
  const previousPlan=giftPackingPlan(lines,box.message,box.layout);
  const plan=box.split.version===2?previousPlan:giftPackingPlan(lines,'',giftPackingLayout(previousPlan));
  let split=box.split;
  if(split.version===1){
    const groups=[];let first=0;
    for(const old of split.groups){
      const details=giftParcelDetails(box,first);
      const converted=smallestParcel(lines,plan,old.parts,old.positions,old.size);
      if(!converted)return {error:'capacity'};
      if(!first&&!box.message&&details.recipient&&old.repeat>1){
        addRun(groups,{...converted,...details},1);
        addRun(groups,{...converted,...details,recipient:''},old.repeat-1);
      }else addRun(groups,{...converted,...details},old.repeat);
      first+=old.repeat;
    }
    split={version:2,groups};
  }
  const {group}=splitBoxAt(split,index);
  let edited={...group,...next,repeat:1};
  if(Boolean(group.message)!==Boolean(next.message)){
    const parts=group.parts.filter(p=>p.key!=='card');
    if(next.message)parts.push({key:'card',count:1});
    if(!parts.length)return {error:'empty'};
    const fitted=smallestParcel(lines,plan,parts,group.positions,group.size);
    if(!fitted)return {error:'capacity'};
    edited={...fitted,...next};
  }
  return {split:{version:2,groups:replaceBoxes(split,new Map([[index,edited]]))},layout:giftPackingLayout(plan),details:next};
}

// Keep addressed gifts together when an order line is edited, removed or renumbered.
// Repeated identical parcels are allocated as runs so bulk orders stay compact.
function refitPersonalParcels(lines,plan,split,oldIds,packaging){
  if(!lines.length)return {empty:true};
  const byId=new Map(lines.map((l,i)=>[l.id,i])),remaining=new Map(plan.pieces.filter(p=>p.key!=='card').map(p=>[p.key,p.count]));
  const keysByLine=lines.map((_,i)=>plan.pieces.filter(p=>p.line===i).map(p=>p.key));
  const retained=split.groups.map(()=>[]);
  const priority=g=>g.recipient||g.message?0:g.packaging!==packaging?1:2;
  const order=split.groups.map((g,i)=>i).sort((a,b)=>priority(split.groups[a])-priority(split.groups[b])||a-b);
  for(const index of order){
    const g=split.groups[index],assigned=retained[index];
    const demands=[];
    for(const p of g.parts){
      if(p.key==='card')continue;
      const [line,copy]=p.key.split('.'),next=byId.get(oldIds[Number(line)]);
      if(next!==undefined)demands.push({oldKey:p.key,key:next+'.'+copy,line:next,count:p.count});
    }
    if(!demands.length){
      if(g.parts.every(p=>p.key==='card')){
        const fitted=smallestParcel(lines,plan,g.parts,g.positions,g.size);
        addRun(assigned,{...fitted,...readGiftDetails(g)},g.repeat);
      }
      continue;
    }
    let boxes=g.repeat;
    while(boxes){
      const counts=new Map(),mapped=new Map();
      for(const d of demands){
        let needed=d.count;
        const alternatives=[d.key,...keysByLine[d.line].filter(k=>k!==d.key)];
        for(const key of alternatives){
          const available=(remaining.get(key)||0)-(counts.get(key)||0),take=Math.min(needed,available);
          if(take<=0)continue;
          counts.set(key,(counts.get(key)||0)+take);
          if(!mapped.has(d.oldKey))mapped.set(d.oldKey,key);
          needed-=take;if(!needed)break;
        }
      }
      if(!counts.size)break;
      const repeat=Math.min(boxes,...[...counts].map(([key,n])=>Math.floor(remaining.get(key)/n)));
      const parts=plan.pieces.filter(p=>counts.has(p.key)).map(p=>({key:p.key,count:counts.get(p.key)}));
      if(g.message)parts.push({key:'card',count:1});
      const previous=g.positions?.filter(p=>p.key==='card'||mapped.has(p.key)).map(p=>({...p,key:mapped.get(p.key)||p.key}));
      const fitted=smallestParcel(lines,plan,parts,previous,g.size);
      const packed=fitted?[fitted]:suggestGiftSplit(lines,parcelPlan(plan,parts))?.groups||[{size:'xl',repeat:1,parts}];
      for(const parcel of packed){
        const message=parcel.parts.some(p=>p.key==='card')?g.message:'';
        addRun(assigned,{...parcel,packaging:g.packaging,recipient:g.recipient,message},repeat*parcel.repeat);
      }
      for(const [key,n] of counts)remaining.set(key,remaining.get(key)-n*repeat);
      boxes-=repeat;
    }
  }
  let groups=[];for(const runs of retained)for(const g of runs)addRun(groups,g);
  const extra=plan.pieces.filter(p=>remaining.get(p.key)>0).map(p=>({key:p.key,count:remaining.get(p.key)}));
  if(extra.length){
    let placed=false,first=0;
    for(const g of groups){
      const parts=g.parts.map(p=>({...p}));
      for(const part of extra){
        const same=parts.find(p=>p.key===part.key);
        if(same)same.count+=part.count;else parts.push(part);
      }
      const fitted=smallestParcel(lines,plan,parts,g.positions,g.size);
      if(fitted?.size===g.size){
        const edit={...fitted,...readGiftDetails(g)};
        groups=replaceBoxes({groups},new Map([[first,edit]]));placed=true;break;
      }
      first+=g.repeat;
    }
    if(!placed){
      const single=smallestParcel(lines,plan,extra);
      const boxes=single?[single]:suggestGiftSplit(lines,parcelPlan(plan,extra))?.groups||[{size:'xl',repeat:1,parts:extra}];
      for(const g of boxes)addRun(groups,{...g,packaging,recipient:'',message:''});
    }
  }
  if(groups.length===1&&groups[0].repeat===1){
    const g=groups[0],details=readGiftDetails(g),local=parcelPlan(plan,g.parts,g.positions);
    const layout=giftPackingLayout(giftPackingPlan(lines,details.message,giftPackingLayout(local)));
    return {single:g.size,details,layout};
  }
  const clean=readGiftSplit({version:2,groups},plan);
  return clean?{split:clean}:null;
}
function splitForRecipients(lines,box){
  if(lines.reduce((n,l)=>n+l.quantity,0)<2)return null;
  const plan=giftPackingPlan(lines,box.message,box.layout);
  const parts=plan.pieces.map(({key,count})=>({key,count}));
  for(const piece of [...plan.pieces].reverse()){
    if(piece.key==='card')continue;
    const left=smallestParcel(lines,plan,changeParts(plan,parts,piece.key,-1));
    const right=smallestParcel(lines,plan,[{key:piece.key,count:1}]);
    if(left&&right)return {version:1,groups:[left,right]};
  }
  return null;
}

export {splitBoxCount,splitBoxAt,boxSizeCounts,parcelPlan,readGiftSplit,giftSplitFits,suggestGiftSplit,transferGiftPart,setGiftParcelLayout,updateGiftSplitCard,giftParcelDetails,personaliseGiftParcel,refitPersonalParcels,splitForRecipients};
