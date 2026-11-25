import test from 'node:test';
import assert from 'node:assert/strict';
import {giftPackingPlan,giftPackingLayout,moveGiftPiece} from '../lib/gift-packing.js';
import {giftBoxRows,readGiftBox} from '../lib/gift-box.js';
import {giftBoxEstimate,shopQuoteItems} from '../lib/shop-bag.js';
import {parcelPlan,splitBoxAt,splitBoxCount,suggestGiftSplit,readGiftSplit,giftSplitFits,giftParcelDetails,personaliseGiftParcel,transferGiftPart,setGiftParcelLayout,refitPersonalParcels,splitForRecipients} from '../lib/gift-box-split.js';

const lines=[{sku:'event-display',id:'display',quantity:2},{sku:'travel-tumbler',id:'tumbler',quantity:1}];
const plan=giftPackingPlan(lines,'For Layla');
const original={packaging:'kraft',size:'xl',message:'For Layla',layout:giftPackingLayout(plan),split:suggestGiftSplit(lines,plan)};
function change(order,box,index,patch){
  const result=personaliseGiftParcel(order,box,index,patch);
  assert.equal(result.error,undefined);
  return {packaging:box.packaging,size:box.size,message:'',layout:result.layout,split:result.split};
}
function personalised(){
  let box=change(lines,original,0,{packaging:'cobalt'});
  box=change(lines,box,0,{recipient:'ليلى'});
  box=change(lines,box,1,{packaging:'wood'});
  box=change(lines,box,1,{recipient:'Yusuf'});
  return change(lines,box,1,{message:'Your gift\nهدية لك'});
}
test('legacy card migrates once, recipient labels and local cards survive editing, pricing and quote validation',()=>{
  const migrated=change(lines,original,1,{recipient:'Yusuf'});
  assert.equal(giftParcelDetails(migrated,0).message,'For Layla');
  assert.deepEqual(giftParcelDetails(migrated,1),{packaging:'kraft',recipient:'Yusuf',message:''});
  const box=personalised(),p=giftPackingPlan(lines,'',box.layout);
  assert.deepEqual(readGiftBox(box,lines),box);
  assert.ok(giftSplitFits(lines,p,box.split));
  assert.deepEqual(box.split.groups.map(g=>parcelPlan(p,g.parts,g.positions).pieces.filter(p=>p.key==='card').length),[1,1]);
  assert.deepEqual(giftBoxEstimate(lines,'kraft','xl',box.split),{pieces:204,setup:250,packing:190,total:644});
  assert.deepEqual(shopQuoteItems(lines,box).map(r=>[r.quantity,r.price]),[[2,75],[1,54],[1,250],[1,72],[1,118]]);
  for(const locale of ['en','ar']){
    const rows=giftBoxRows(box,locale);
    for(const value of ['ليلى','Yusuf','For Layla','Your gift\nهدية لك'])assert.ok(rows.some(r=>r[1]===value));
  }
  const removed=change(lines,box,1,{message:'  '});
  assert.equal(splitBoxAt(removed.split,1).group.parts.some(p=>p.key==='card'),false);
  assert.equal(giftParcelDetails(removed,1).recipient,'Yusuf');
  assert.deepEqual(giftParcelDetails(removed,0),giftParcelDetails(box,0));
});
test('fees group by both material and size, and editing one identical box isolates that box',()=>{
  const bulk=[{sku:'travel-tumbler',id:'t',quantity:60}],plan=giftPackingPlan(bulk,'');
  const base={packaging:'kraft',size:'xl',message:'',split:suggestGiftSplit(bulk,plan)};
  const before=giftBoxEstimate(bulk,'kraft','xl',base.split).total;
  const box=change(bulk,base,1,{packaging:'wood'});
  assert.equal(splitBoxCount(box.split),4);
  assert.deepEqual([0,1,2,3].map(i=>giftParcelDetails(box,i).packaging),['kraft','wood','kraft','kraft']);
  assert.equal(giftBoxEstimate(bulk,'kraft','xl',box.split).total-before,78);
  const same=change(bulk,box,1,{packaging:'kraft'});
  assert.ok(same.split.groups.some(g=>g.repeat===2));
  assert.equal(shopQuoteItems(bulk,same).slice(2).find(r=>r.price===40).quantity,3);
});
test('invalid recipient, packaging, message or local card cannot enter a saved enquiry',()=>{
  const box=personalised();
  for(const mutate of [
    g=>g.packaging='unknown',g=>g.packaging='constructor',g=>g.recipient='x'.repeat(81),
    g=>g.recipient='A\nB',g=>g.message='x'.repeat(281),g=>g.parts.pop(),g=>g.message='',
    g=>g.parts.push({key:'card',count:1}),g=>g.parts.find(p=>p.key==='card').count=2
  ]){
    const raw=structuredClone(box);mutate(raw.split.groups[1]);assert.equal(readGiftBox(raw,lines),null);
  }
  assert.equal(readGiftBox({...box,message:'overlapping shared card'},lines),null);
  const cost=structuredClone(box);cost.split.groups[0].price=0;
  assert.deepEqual(readGiftBox(cost,lines),box);
});
test('cards consume physical space while the recipient-only lid label does not',()=>{
  const wide=[{sku:'event-display',id:'w',quantity:2,spec:{decor:{size:[530,395,100]}}}];
  const base={packaging:'cobalt',size:'xl',message:'',split:suggestGiftSplit(wide,giftPackingPlan(wide,''))};
  const labelled=change(wide,base,1,{recipient:'نور'});
  assert.deepEqual(personaliseGiftParcel(wide,labelled,1,{message:'هدية'}),{error:'capacity'});
  assert.ok(giftSplitFits(wide,giftPackingPlan(wide,''),labelled.split));
});
test('transfers and local rotations keep recipient details with the box; a new box starts unaddressed',()=>{
  const box=personalised(),p=giftPackingPlan(lines,'',box.layout),second=giftParcelDetails(box,1);
  const moved=transferGiftPart(lines,p,box.split,{from:0,to:1,key:'1.0',count:1},box.packaging);
  assert.equal(moved.index,1);
  assert.deepEqual(giftParcelDetails({...box,split:moved.split},1),second);
  const g=splitBoxAt(moved.split,1).group,sub=parcelPlan(p,g.parts,g.positions);
  const layout=moveGiftPiece(sub,'card',sub.pieces.find(p=>p.key==='card').slot,90);
  const turned=setGiftParcelLayout(lines,p,moved.split,1,layout.positions);
  assert.equal(readGiftSplit(turned,p).groups[1].message,second.message);
  const third=transferGiftPart(lines,p,turned,{from:1,to:'new',key:'1.0',count:1},box.packaging);
  assert.deepEqual(giftParcelDetails({...box,split:third.split},2),{packaging:'kraft',recipient:'',message:''});
  assert.deepEqual(transferGiftPart(lines,p,third.split,{from:0,to:1,key:'0.0',count:1}),{error:'personalised'});
});
test('removing a line remaps original design keys while preserving the two messages and materials',()=>{
  const box=personalised(),changed=[lines[0]],p=giftPackingPlan(changed,'');
  const {split}=refitPersonalParcels(changed,p,box.split,lines.map(l=>l.id),'kraft');
  assert.equal(splitBoxCount(split),2);
  for(const i of [0,1])assert.deepEqual(giftParcelDetails({...box,split},i),giftParcelDetails(box,i));
  assert.deepEqual(readGiftSplit(split,p),split);
  const reversed=[...lines].reverse(),newPlan=giftPackingPlan(reversed,'');
  const shifted=refitPersonalParcels(reversed,newPlan,box.split,lines.map(l=>l.id),'kraft').split;
  assert.deepEqual(shifted.groups[0].parts.filter(p=>p.key!=='card').map(p=>p.key),['0.0','1.0']);
  assert.deepEqual(giftParcelDetails({...box,split:shifted},1),giftParcelDetails(box,1));
  const reduced=[{...lines[0],quantity:1}],one=refitPersonalParcels(reduced,giftPackingPlan(reduced,''),box.split,lines.map(l=>l.id),'kraft');
  assert.equal(one.single,'xl');assert.equal(one.details.recipient,'ليلى');assert.equal(one.details.message,'For Layla');
});
test('a changed catalogue order retains the recipient and repacks a crowded tray into measured boxes',()=>{
  const before=[{sku:'desk-sign',quantity:22,id:'s'},{sku:'desk-organiser',quantity:36,id:'o'},{sku:'maple-coaster',quantity:16,id:'c'}];
  const p=giftPackingPlan(before,''),base={packaging:'kraft',size:'xl',message:'',split:suggestGiftSplit(before,p)};
  const box=change(before,base,2,{recipient:'Noor'});
  const after=[{sku:'ceramic-tile',quantity:4,id:'tile'},...before],nextPlan=giftPackingPlan(after,'');
  const result=refitPersonalParcels(after,nextPlan,box.split,before.map(l=>l.id),'kraft');
  assert.ok(result.split.groups.some(g=>g.recipient==='Noor'));
  assert.deepEqual(readGiftSplit(result.split,nextPlan),result.split);
  assert.ok(giftSplitFits(after,nextPlan,result.split));
});

test('two small gifts can be addressed separately even when both fit into one box',()=>{
  const small=[{sku:'gift-keyring',id:'keys',quantity:2}],single={packaging:'kraft',size:'small',message:'Thank you',recipient:'Maha'};
  assert.equal(suggestGiftSplit(small,giftPackingPlan(small,single.message)),null);
  const split=splitForRecipients(small,single);
  assert.equal(splitBoxCount(split),2);
  const box=change(small,{...single,split},1,{recipient:'Dana'});
  assert.deepEqual(giftParcelDetails(box,0),{packaging:'kraft',recipient:'Maha',message:'Thank you'});
  assert.equal(giftParcelDetails(box,1).recipient,'Dana');
  assert.equal(giftBoxEstimate(small,'kraft','small',box.split).packing,24);
});
