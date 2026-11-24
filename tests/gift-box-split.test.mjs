import test from 'node:test';
import assert from 'node:assert/strict';
import {giftPackingPlan,giftPackingLayout,moveGiftPiece} from '../lib/gift-packing.js';
import {fitGiftBox} from '../lib/gift-box-fit.js';
import {giftBoxPrice,readGiftBox} from '../lib/gift-box.js';
import {giftBoxEstimate,shopQuoteItems} from '../lib/shop-bag.js';
import {boxSizeCounts,giftSplitFits,parcelPlan,readGiftSplit,splitBoxAt,splitBoxCount,suggestGiftSplit,transferGiftPart,setGiftParcelLayout,updateGiftSplitCard} from '../lib/gift-box-split.js';

const line=(sku,quantity=1)=>({sku,quantity,note:''});
const lines=[line('event-display',2),line('travel-tumbler')];
const message='For Noor · إلى نور';
const plan=giftPackingPlan(lines,message);
const proposed=suggestGiftSplit(lines,plan);

function checkAllocation(lines,plan,split){
  assert.deepEqual(readGiftSplit(split,plan),split);
  assert.equal(giftSplitFits(lines,plan,split),true);
  const counts=new Map();
  for(const group of split.groups){
    const subset=parcelPlan(plan,group.parts,group.positions),fit=fitGiftBox(lines,subset,group.size);
    assert.equal(fit.packed,fit.total);
    for(const p of subset.pieces)counts.set(p.key,(counts.get(p.key)||0)+p.count*group.repeat);
  }
  assert.deepEqual(counts,new Map(plan.pieces.map(p=>[p.key,p.count])));
}

test('a split accounts for both displays, the tumbler and a single card at the quoted QAR rates',()=>{
  checkAllocation(lines,plan,proposed);
  assert.deepEqual(boxSizeCounts(proposed),{xl:2});
  assert.ok(splitBoxAt(proposed,0).group.parts.some(p=>p.key==='card'));
  assert.deepEqual(splitBoxAt(proposed,1).group.parts,[{key:'0.1',count:1}]);
  for(const [packaging,price,total] of [['cobalt',72,598],['wood',118,690]]){
    const box=readGiftBox({packaging,size:'xl',message,split:proposed},lines);
    assert.deepEqual(giftBoxEstimate(lines,packaging,'xl',box.split),{pieces:204,setup:250,packing:2*price,total});
    const rows=shopQuoteItems(lines,box);
    assert.deepEqual(rows.map(({quantity,price})=>[quantity,price]),[[2,75],[1,54],[1,250],[2,price]]);
    assert.ok(rows.at(-1).labels.en&&rows.at(-1).labels.ar);
  }
});

test('move pieces and the only gift card, create a smaller box and remove it when empty',()=>{
  const transfer=(split,from,to,key,count=1)=>transferGiftPart(lines,plan,split,{from,to,key,count});
  assert.deepEqual(transfer(proposed,1,0,'0.1'),{error:'capacity'});
  assert.deepEqual(transfer(proposed,1,'new','0.1'),{error:'empty'});
  assert.deepEqual(transfer(proposed,0,0,'card'),{error:'destination'});
  assert.deepEqual(transfer(proposed,0,1,'card',2),{error:'quantity'});
  const moved=transfer(proposed,0,1,'card');
  checkAllocation(lines,plan,moved.split);
  assert.equal(moved.index,1);
  assert.ok(splitBoxAt(moved.split,1).group.parts.some(p=>p.key==='card'));
  const third=transfer(moved.split,0,'new','1.0');
  checkAllocation(lines,plan,third.split);
  assert.equal(third.index,2);
  assert.deepEqual(boxSizeCounts(third.split),{xl:2,medium:1});
  const after=giftBoxEstimate(lines,'cobalt','xl',third.split);
  assert.equal(after.total,598+giftBoxPrice('cobalt','medium'));
  const merged=transfer(third.split,2,0,'1.0');
  assert.deepEqual(merged,{split:moved.split,index:0});
});

test('a single fitting order and an indivisible oversize piece do not receive a split offer',()=>{
  for(const order of [[],[line('travel-tumbler')],[line('wall-piece')],[{...line('wall-piece',2),spec:{decor:{size:[900,150,12]}}} ]]){
    assert.equal(suggestGiftSplit(order,giftPackingPlan(order,'Gift')),null);
  }
});

test('the final parcel can be smaller and each of its packaging fees agrees with the quote',()=>{
  const order=[line('gift-box',7)],packing=giftPackingPlan(order,''),split=suggestGiftSplit(order,packing);
  checkAllocation(order,packing,split);
  assert.deepEqual(boxSizeCounts(split),{xl:1,small:1});
  const packingRows=shopQuoteItems(order,{packaging:'kraft',size:'xl',split}).slice(2);
  assert.deepEqual(packingRows.map(({quantity,price})=>[quantity,price]),[[1,40],[1,12]]);
  assert.equal(giftBoxEstimate(order,'kraft','xl',split).packing,52);
});

test('reject manifests with missing, duplicate or malformed allocations and detect impossible sizes',()=>{
  for(const edit of [
    s=>{s.version=2;},s=>{s.groups=[];},s=>{s.groups[0].size='constructor';},
    s=>{s.groups[0].repeat=2;},s=>{s.groups[1].parts[0].count=0;},
    s=>{s.groups[1].parts[0].count=.5;},s=>{s.groups[0].parts.pop();},
    s=>{s.groups[1].parts.push({key:'card',count:1});},s=>{s.groups[1].parts[0].key='5.0';},
    s=>{s.groups[0].parts.push({...s.groups[0].parts[0]});}
  ]){
    const split=structuredClone(proposed);edit(split);
    assert.equal(readGiftSplit(split,plan),null);
    assert.equal(readGiftBox({packaging:'wood',size:'xl',message,split},lines),null);
  }
  const tooSmall=structuredClone(proposed);tooSmall.groups[0].size='small';
  assert.ok(readGiftSplit(tooSmall,plan));
  assert.equal(giftSplitFits(lines,plan,tooSmall),false);
});

test('adding and removing a message keeps a manually separated group of tumblers in its numbered box',()=>{
  const order=[line('travel-tumbler',35)],before=giftPackingPlan(order,'');
  const split=suggestGiftSplit(order,before);
  const moved=transferGiftPart(order,before,split,{from:0,to:'new',key:'0.3',count:2}).split;
  assert.equal(splitBoxCount(moved),4);
  const withCard=giftPackingPlan(order,'لك'),updated=updateGiftSplitCard(order,withCard,moved);
  checkAllocation(order,withCard,updated);
  assert.equal(splitBoxCount(updated),4);
  for(let i=0;i<4;i++){
    const after=splitBoxAt(updated,i).group,old=splitBoxAt(moved,i).group;
    assert.deepEqual(after.parts.filter(p=>p.key!=='card'),old.parts);
    assert.equal(after.size,old.size);
  }
  assert.deepEqual(updateGiftSplitCard(order,before,updated),moved);
});

test('arranging a numbered box changes only that box even when many boxes share one original design',()=>{
  const order=[line('event-display',10000)],plan=giftPackingPlan(order,'');
  const split=suggestGiftSplit(order,plan),index=499,part=splitBoxAt(split,index).group.parts;
  const subset=parcelPlan(plan,part),piece=subset.pieces[0];
  const custom=moveGiftPiece(subset,piece.key,piece.slot,90).positions;
  const edited=setGiftParcelLayout(order,plan,split,index,custom);
  checkAllocation(order,plan,edited);
  assert.deepEqual(splitBoxAt(edited,index).group.positions,custom);
  assert.equal(splitBoxAt(edited,index-1).group.positions,undefined);
  assert.equal(splitBoxAt(edited,index+1).group.positions,undefined);
  assert.deepEqual(setGiftParcelLayout(order,plan,edited,index,giftPackingLayout(subset).positions),split);
  const invalid=structuredClone(edited);
  splitBoxAt(invalid,index).group.positions[0].slot=-1;
  assert.equal(readGiftSplit(invalid,plan),null);
});

test('large quantities stay compressed, support random access and respect the quote row quantity limit',()=>{
  const order=Array.from({length:25},()=>line('event-display',10000)),packing=giftPackingPlan(order,'');
  const split=suggestGiftSplit(order,packing);
  checkAllocation(order,packing,split);
  assert.equal(splitBoxCount(split),250000);
  assert.ok(split.groups.length<=100);
  const last=splitBoxAt(split,249999);
  assert.equal(last.last,249999);assert.equal(last.first,250000-split.groups.at(-1).repeat);
  assert.deepEqual(last.group,split.groups.at(-1));
  for(const index of [-1,1.5,250000])assert.equal(splitBoxAt(split,index),null);
  const rows=shopQuoteItems(order,{packaging:'wood',size:'xl',split});
  assert.deepEqual(rows.slice(26).map(r=>r.quantity),[100000,100000,50000]);
  assert.equal(rows.reduce((sum,r)=>sum+r.quantity*r.price,0),giftBoxEstimate(order,'wood','xl',split).total);
  const fitsInOne=[line('gift-keyring',2)],smallPlan=giftPackingPlan(fitsInOne,'');
  const separately={version:1,groups:smallPlan.pieces.map(p=>({size:'small',repeat:1,parts:[{key:p.key,count:1}]}))};
  assert.deepEqual(transferGiftPart(fitsInOne,smallPlan,separately,{from:0,to:1,key:'0.0',count:1}),{single:'small',index:0});
});
