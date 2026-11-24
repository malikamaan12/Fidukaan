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
function parcelPlan(plan,parts,positions){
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
  if(last&&last.size===group.size&&last.parts.length===group.parts.length&&
    last.parts.every((p,i)=>p.key===group.parts[i].key&&p.count===group.parts[i].count)&&
    JSON.stringify(last.positions)===JSON.stringify(group.positions)){
    last.repeat+=repeat;
  }else groups.push({...group,repeat});
}
function readGiftSplit(raw,plan){
  if(raw?.version!==1||!Array.isArray(raw.groups)||!raw.groups.length)return null;
  const remaining=new Map(plan.pieces.map(p=>[p.key,p.count]));
  const groups=[];
  for(const g of raw.groups){
    if(!g||typeof g.size!=='string'||!Object.hasOwn(giftBoxSizes,g.size)||!positive(g.repeat)||
      !Array.isArray(g.parts)||!g.parts.length||g.parts.length>plan.pieces.length)return null;
    const counts=new Map();
    for(const p of g.parts){
      if(!p||!remaining.has(p.key)||counts.has(p.key)||!positive(p.count))return null;
      const available=remaining.get(p.key);
      if(g.repeat>Math.floor(available/p.count))return null;
      remaining.set(p.key,available-p.count*g.repeat);counts.set(p.key,p.count);
    }
    const parts=plan.pieces.filter(p=>counts.has(p.key)).map(p=>({key:p.key,count:counts.get(p.key)}));
    const group={size:g.size,repeat:g.repeat,parts};
    if(Object.hasOwn(g,'positions')){
      const subset=parcelPlan(plan,parts),positions=readPositions(g.positions,subset);
      if(!positions)return null;
      Object.assign(group,positionFields(positions,subset));
    }
    addRun(groups,group);
  }
  const result={version:1,groups};
  return splitBoxCount(result)>=2&&[...remaining.values()].every(n=>n===0)?result:null;
}
function giftSplitFits(lines,plan,split){
  return split.groups.every(group=>{
    const fit=fitGiftBox(lines,parcelPlan(plan,group.parts,group.positions),group.size);
    return fit.packed===fit.total;
  });
}
function smallestParcel(lines,plan,parts,previousPositions){
  if(!parts.length)return null;
  const subset=parcelPlan(plan,parts);
  let restored;
  if(previousPositions){
    const keys=new Set(parts.map(p=>p.key));
    const saved=new Map(previousPositions.filter(p=>keys.has(p.key)).map(p=>[p.key,p]));
    const occupied=new Set([...saved.values()].map(p=>p.slot));
    const positions=subset.pieces.map(({key,slot,turn})=>{
      if(saved.has(key))return saved.get(key);
      if(occupied.has(slot)){slot=0;while(occupied.has(slot))slot++;}
      occupied.add(slot);return {key,slot,turn};
    });
    restored=positionFields(positions,subset).positions;
  }
  for(const size of sizes){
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
function transferGiftPart(lines,plan,split,{from,to,key,count}){
  const total=splitBoxCount(split),source=splitBoxAt(split,from);
  const destination=to==='new'?null:splitBoxAt(split,to);
  if(!source||to===from||(to!=='new'&&!destination))return {error:'destination'};
  const available=source.group.parts.find(p=>p.key===key)?.count||0;
  if(!positive(count)||count>available)return {error:'quantity'};
  const left=changeParts(plan,source.group.parts,key,-count);
  if(!left.length&&to==='new')return {error:'empty'};
  const combined=changeParts(plan,destination?.group.parts||[],key,count);
  const next=smallestParcel(lines,plan,combined,destination?.group.positions);
  if(!next)return {error:'capacity'};
  const updated=left.length?smallestParcel(lines,plan,left,source.group.positions):null;
  if(left.length&&!updated)return {error:'capacity'};
  if(!updated&&total===2&&to!=='new')return {single:next.size,index:0,...(next.positions?{layout:{version:1,positions:next.positions}}:{})};
  const edits=new Map([[from,updated]]);
  if(destination)edits.set(to,next);
  const groups=replaceBoxes(split,edits);
  if(to==='new')addRun(groups,next);
  const newIndex=to==='new'?total:to;
  return {split:{version:1,groups},index:newIndex-(!updated&&from<newIndex?1:0)};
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
  const edited={size:group.size,repeat:1,parts:group.parts,...positionFields(positions,subset)};
  return {version:1,groups:replaceBoxes(split,new Map([[index,edited]]))};
}

export {splitBoxCount,splitBoxAt,boxSizeCounts,parcelPlan,readGiftSplit,giftSplitFits,suggestGiftSplit,transferGiftPart,setGiftParcelLayout,updateGiftSplitCard};
