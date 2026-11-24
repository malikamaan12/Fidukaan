import test from 'node:test';
import assert from 'node:assert/strict';
import {giftPackingPlan} from '../lib/gift-packing.js';
import {giftBoxSizes,fitGiftBox,nextGiftBox} from '../lib/gift-box-fit.js';
import {giftProductDimensions} from '../lib/gift-product-dimensions.js';
import {readGiftBox} from '../lib/gift-box.js';
import {giftBoxEstimate,shopQuoteItems} from '../lib/shop-bag.js';

const lin=(sku,quantity=1,spec)=>({sku,quantity,spec,note:''});
const check=(lines,size='small',card='')=>fitGiftBox(lines,giftPackingPlan(lines,card),size);
function checkGeometry(result){
  const [w,d,h]=result.dimensions,blocks=[];
  for(const p of result.placements){
    assert.equal(p.count,p.cols*p.rows*p.levels);
    const b=[p.x-p.width/2,p.z-p.depth/2,p.y,p.x+(p.cols-1)*p.stepX+p.width/2,p.z+(p.rows-1)*p.stepZ+p.depth/2,p.y+(p.levels-1)*p.layerStep+p.height];
    assert.ok(b[0]>=3-1e-7&&b[1]>=3-1e-7&&b[2]>=0&&b[3]<=w-3+1e-7&&b[4]<=d-3+1e-7&&b[5]<=h-4+1e-7);
    for(const old of blocks)assert.ok([0,1,2].some(i=>b[i]>=old[i+3]-1e-7||old[i]>=b[i+3]-1e-7),'occupied blocks overlap');
    blocks.push(b);
  }
  assert.equal(result.packed,result.placements.reduce((n,p)=>n+p.count,0));
  assert.equal(result.total,result.packed+result.outside.reduce((n,p)=>n+p.count,0));
}
test('lid clearance and floor footprint determine the smallest suitable larger box',()=>{
  const lines=[lin('travel-tumbler')],plan=giftPackingPlan(lines,'For Noor');
  const small=fitGiftBox(lines,plan,'small');
  assert.equal(small.outside[0].reason,'height');assert.equal(small.packed,1);
  assert.equal(nextGiftBox(lines,plan,'small'),'medium');
  const fit=fitGiftBox(lines,plan,'medium');assert.equal(fit.packed,2);checkGeometry(fit);
  const two=[lin('desk-object',2,{decor:{size:[120,120,15]}})];
  assert.equal(check(two).packed,1);assert.equal(check(two).outside[0].reason,'space');
  assert.equal(check(two,'medium').packed,2);
  const wall=[lin('wall-piece')];
  assert.equal(nextGiftBox(wall,giftPackingPlan(wall,''),'small'),'xl');
  const enormous=[lin('wall-piece',1,{decor:{size:[730,820,40]}})];
  assert.equal(check(enormous,'xl').outside[0].reason,'dimensions');
  assert.equal(nextGiftBox(enormous,giftPackingPlan(enormous,''),'small'),null);
});
test('the fit accounts for stacked quantities, protected designs, and the complete gift card',()=>{
  const lines=[lin('maple-coaster',50),lin('metal-card',5)];
  for(const size of Object.keys(giftBoxSizes))checkGeometry(check(lines,size,'هدية'));
  const result=check(lines,'medium','هدية');
  assert.equal(result.total,56);assert.equal(result.packed,56);
  assert.ok(result.placements.some(p=>p.levels>1));
  const bulk=check([lin('transfer-decal',10000),lin('gift-box',10000)],'xl','Thanks');
  checkGeometry(bulk);assert.equal(bulk.total,20001);assert.ok(bulk.packed<bulk.total);
  assert.ok(bulk.placements.length<100);
  const nested=check([lin('gift-box'),lin('gift-keyring',2)],'small','Happy birthday');
  assert.equal(nested.packed,4);assert.ok(nested.placements.find(p=>p.key==='card').y>0);checkGeometry(nested);
  const dimensions=giftProductDimensions(lin('desk-organiser',1,{printPlan:{units:'cm',scale:150,mesh:{size:[3,4,5]}}}));
  assert.deepEqual(dimensions,[45,75,60]);
  assert.ok(giftProductDimensions(lin('name-necklace',1,{pendantSize:'40',chainLength:'50'}))[1]>45);
});
test('both quote languages and the estimate use one packaging charge for each size and material',()=>{
  const lines=[lin('maple-coaster')];
  for(const material of ['kraft','cobalt','wood'])for(const size of Object.keys(giftBoxSizes)){
    const estimate=giftBoxEstimate(lines,material,size),quote=shopQuoteItems(lines,{packaging:material,size,message:''});
    const box=quote.at(-1);
    assert.equal(box.quantity,1);assert.equal(box.price,estimate.packing);
    assert.equal(quote.reduce((sum,p)=>sum+p.price*p.quantity,0),estimate.total);
    assert.ok(box.labels.en.includes(giftBoxSizes[size].name[0]));assert.ok(box.labels.ar.includes(giftBoxSizes[size].name[1]));
    assert.ok(readGiftBox({packaging:material,size,message:'',price:0},lines));
  }
  for(const size of ['XXL','constructor',{},null])assert.equal(readGiftBox({size,packaging:'wood',message:''},lines),null);
  assert.deepEqual(readGiftBox({packaging:'wood',message:''},lines),{packaging:'wood',message:''});
});
