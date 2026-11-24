import test from 'node:test';
import assert from 'node:assert/strict';
import {giftPackingPlan,giftPackingLayout,moveGiftPiece,readGiftPacking,remapGiftPacking} from '../lib/gift-packing.js';
import {intakeDesign,savedBrief,suggestedQuote} from '../lib/service-quotes.js';

const lines=[{id:'line-a',sku:'gift-keyring',quantity:2,note:''},{id:'line-b',sku:'maple-coaster',quantity:1,note:''}];
const gift={message:'إلى نور\nLove',packaging:'wood'};
const selected=(plan,id)=>plan.pieces.find(p=>p.key===id);
const payload=(items,box)=>({kind:'shop',serviceCode:'storefront',quoteScope:{lines:items,giftBox:box}});

test('copies and the optional card swap positions and retain independent angles in the same quote',()=>{
  const plan=giftPackingPlan(lines,gift.message);
  assert.deepEqual(plan.pieces.map(p=>p.key),['0.0','0.1','1.0','card']);
  const a=selected(plan,'0.1'),card=selected(plan,'card');
  const layout=moveGiftPiece(plan,a.key,card.slot,90);
  const result=intakeDesign('storefront',payload(lines,{...gift,layout}),'ar','');
  const saved=savedBrief('storefront',JSON.stringify(result.design));
  assert.deepEqual(saved.scope.giftBox,{...gift,layout});
  const placed=giftPackingPlan(lines,gift.message,saved.scope.giftBox.layout);
  assert.equal(selected(placed,'card').slot,a.slot);assert.equal(selected(placed,a.key).turn,90);
  assert.equal(selected(placed,'0.0').turn,0);
  assert.deepEqual(suggestedQuote(saved).items,suggestedQuote({service:'storefront',scope:{lines,giftBox:gift}}).items);
  const earlier=savedBrief('storefront',JSON.stringify(payload(lines,gift)));
  assert.deepEqual(earlier.scope.giftBox,gift);
});

test('quote intake rejects overlapping, missing, out-of-bounds or invented packing positions',()=>{
  const original=giftPackingLayout(giftPackingPlan(lines,gift.message));
  for(const edit of [
    l=>l.positions.pop(),l=>l.positions.push(l.positions[0]),l=>{l.version=2;},
    l=>{l.positions[0].slot=l.positions[1].slot;},l=>{l.positions[0].slot=-1;},l=>{l.positions[0].slot=1000;},
    l=>{l.positions[0].turn=17;},l=>{l.positions[0].key='9.0';},l=>{l.positions[0]=null;}
  ]){
    const layout=structuredClone(original);edit(layout);
    assert.equal(intakeDesign('storefront',payload(lines,{...gift,layout}),'en','').field,'giftBox');
  }
  assert.equal(readGiftPacking(original,lines,''),null);
});

test('line removal, copy changes and a card added later preserve surviving placements by stable design ID',()=>{
  const start=giftPackingPlan(lines,gift.message),occupied=selected(start,'0.0').slot;
  const layout=moveGiftPiece(start,'1.0',occupied,270);
  const next=[lines[1],{id:'new',sku:'maple-coaster',quantity:5,note:''}];
  const mapped=remapGiftPacking(layout,lines.map(l=>l.id),next,'');
  const plan=giftPackingPlan(next,'',mapped);
  assert.equal(selected(plan,'0.0').turn,270);assert.equal(selected(plan,'0.0').slot,occupied);
  assert.equal(selected(plan,'card'),undefined);
  assert.equal(plan.pieces.reduce((sum,p)=>sum+p.count,0),6);
  assert.ok(readGiftPacking(mapped,next,''));
  const withCard=remapGiftPacking(mapped,next.map(l=>l.id),next,'هدية');
  assert.equal(withCard.positions.find(p=>p.key==='0.0').turn,270);
  assert.ok(withCard.positions.some(p=>p.key==='card'));
});

test('very large quantities have bounded scene complexity and accurate stack counts',()=>{
  const bulk=Array.from({length:25},()=>({quantity:10000}));
  const plan=giftPackingPlan(bulk,'For you');
  assert.equal(plan.pieces.length,101);
  assert.equal(plan.pieces.filter(p=>p.key!=='card').reduce((sum,p)=>sum+p.count,0),250000);
  assert.equal(new Set(plan.pieces.map(p=>p.slot)).size,plan.pieces.length);
  assert.ok(plan.rows*plan.columns>plan.pieces.length);
  assert.deepEqual(readGiftPacking(giftPackingLayout(plan),bulk,'For you'),giftPackingLayout(plan));
});
