import test from 'node:test';
import assert from 'node:assert/strict';
import {shopItems,shopBagLimit,normalizeBag,decorDefaults,shopLineRates,shopAttachment,intakeDesign,savedBrief,summaryRows,suggestedQuote} from '../lib/service-quotes.js';

const gift={item:'gift-box',material:'board',finish:'foil',colour:'sage',message:'شكراً',textSize:'large',placement:'top',designFile:'art.png'};
const necklace={item:'name-necklace',material:'sterling',finish:'satin',metalColour:'rose',inscription:'نور',chainLength:'50',pendantSize:'40',neckCircumference:36.5};
const line=(sku,spec)=>({sku,spec,quantity:2,note:''});

test('legacy catalogue entries and up to 25 designs fit a single editable quote',()=>{
  const legacy=Object.keys(shopItems).map(sku=>({sku,quantity:1,note:''}));
  assert.equal(legacy.length,19);
  assert.equal(normalizeBag(legacy).length,19);
  const full=Array.from({length:shopBagLimit},(_,i)=>({...line('name-necklace',necklace),note:String(i)}));
  const source={kind:'shop',serviceCode:'storefront',quoteScope:{lines:full}};
  const design=intakeDesign('storefront',source,'ar','').design;
  const quote=suggestedQuote(savedBrief('storefront',JSON.stringify(design),''));
  assert.equal(quote.items.length,50);
  assert.equal(normalizeBag([...full,full[0]]),null);
});

test('gift originals, necklace specifications and decor fittings survive a bilingual quote round-trip',()=>{
  const decor=decorDefaults('desk-object');
  decor.finish='polished';decor.decor.display='plinth';decor.decor.text='Majlis';
  const lines=[line('gift-box',{...gift,price:0}),line('name-necklace',{...necklace,photo:'device-only'}),line('desk-object',decor)];
  const source={kind:'shop',serviceCode:'storefront',quoteScope:{lines}};
  const saved=intakeDesign('storefront',source,'en','').design;
  const brief=savedBrief('storefront',JSON.stringify(saved),'');
  const specs=brief.scope.lines;
  assert.deepEqual(specs.map(shopAttachment),['art.png','','']);
  assert.equal(specs[0].spec.price,undefined);
  assert.equal(specs[1].spec.photo,undefined);
  assert.deepEqual(specs.map(shopLineRates),[{setup:50,unit:32,review:false},{setup:95,unit:134,review:false},{setup:90,unit:102,review:false}]);
  assert.deepEqual(suggestedQuote(brief).items.map(l=>[l.quantity,l.price]),[[1,50],[2,32],[1,95],[2,134],[1,90],[2,102]]);
  for(const lang of ['en','ar']){
    const text=summaryRows(brief,lang).flat().join(' ');
    for(const v of ['نور','شكراً','Majlis',lang==='ar'?'قاعدة عرض':'Display plinth'])assert.ok(text.includes(v));
  }
});

test('each catalogue design accepts only its own supported choices and files',()=>{
  const base=decorDefaults('wall-piece');
  for(const [sku,spec] of [
    ['gift-keyring',gift],['gift-box',{...gift,material:'metal'}],['gift-box',{...gift,designFile:'file.obj'}],
    ['name-necklace',{...necklace,inscription:'   '}],['name-necklace',{...necklace,designFile:'photo.png'}],
    ['wall-piece',{...base,decor:{...base.decor,display:'plinth'}}],['wall-piece',{...base,decor:{...base.decor,size:[0,1,2]}}],
    ['printed-nameplate',{item:'display',material:'pla',finish:'raw',designFile:'wrong.stl'}]
  ])assert.equal(normalizeBag([line(sku,spec)]),null,sku);
});
