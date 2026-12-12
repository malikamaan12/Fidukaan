import test from 'node:test';
import assert from 'node:assert/strict';
import {shopItems,shopBagLimit,shopQuoteItems,normalizeBag,decorDefaults,shopLineRates,shopAttachment,intakeDesign,savedBrief,summaryRows,suggestedQuote} from '../lib/service-quotes.js';

const gift={item:'gift-box',material:'board',finish:'foil',colour:'sage',message:'شكراً',textSize:'large',placement:'top',designFile:'art.png'};
const necklace={item:'name-necklace',material:'sterling',finish:'satin',metalColour:'rose',inscription:'نور',chainLength:'50',pendantSize:'40',neckCircumference:36.5};
const line=(sku,spec)=>({sku,spec,quantity:2,note:''});

test('legacy catalogue entries and up to 25 designs fit a single editable quote',()=>{
  assert.deepEqual(Object.keys(shopItems).filter(sku=>shopItems[sku].listing!==false),['gift-box','name-necklace']);
  const legacy=Object.keys(shopItems).filter(sku=>sku!=='catalogue-print').map(sku=>({sku,quantity:1,note:''}));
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

test('one gift box preserves its bilingual card and charges packaging once across collections',()=>{
  const lines=[
    line('name-necklace',necklace),{sku:'maple-coaster',quantity:1,note:''},
    {sku:'two-sided-tag',quantity:3,note:''},line('gift-keyring',undefined),line('desk-object',decorDefaults('desk-object'))
  ];
  const giftBox={packaging:'wood',message:'\n  نور & Noor\nWith love <3  ',price:0};
  const intake=intakeDesign('storefront',{kind:'shop',serviceCode:'storefront',quoteScope:{lines,giftBox}},'ar','');
  const brief=savedBrief('storefront',JSON.stringify(intake.design));
  assert.deepEqual(brief.scope.giftBox,{packaging:'wood',message:'نور & Noor\nWith love <3'});
  const loose=shopQuoteItems(brief.scope.lines),box=suggestedQuote(brief).items;
  const total=items=>items.reduce((sum,item)=>sum+item.quantity*item.price,0);
  assert.equal(total(box),total(loose)+45);
  assert.deepEqual(box.slice(-1).map(x=>[x.quantity,x.price]),[[1,45]]);
  for(const [locale,label] of [['en','Wooden keepsake box'],['ar','صندوق تذكاري خشبي']]){
    const values=summaryRows(brief,locale).map(row=>row[1]);
    assert.ok(values.includes(label));
    assert.ok(values.includes('نور & Noor\nWith love <3'));
  }
});

test('gift box validation rejects incomplete or unknown packaging, empty contents and unnamed necklaces',()=>{
  const lines=[{sku:'maple-coaster',quantity:1,note:''}];
  const submit=(box,items=lines)=>intakeDesign('storefront',{kind:'shop',serviceCode:'storefront',quoteScope:{lines:items,giftBox:box}},'en','');
  for(const bad of [null,{},'kraft',{packaging:'invented',message:''},{packaging:'wood',message:3},{packaging:'wood',message:'x'.repeat(281)}])assert.equal(submit(bad).design,undefined);
  const blank={packaging:'kraft',message:''};
  assert.ok(submit(blank).design);
  assert.ok(submit({packaging:'cobalt',message:'ن'.repeat(280)}).design);
  assert.equal(submit(blank,[]).design,undefined);
  assert.equal(submit(blank,[{sku:'name-necklace',quantity:1,note:''}]).design,undefined);
});

test('maximum-size gift boxes fit the existing team quote editor',()=>{
  const lines=Array.from({length:shopBagLimit},(_,i)=>({...line('name-necklace',necklace),note:String(i)}));
  const source={kind:'shop',serviceCode:'storefront',quoteScope:{lines,giftBox:{packaging:'cobalt',message:''}}};
  const brief=savedBrief('storefront',JSON.stringify(source)),items=suggestedQuote(brief).items;
  assert.equal(items.length,27);
  assert.equal(items.at(-2).price,25*95);
  assert.equal(items.at(-1).price,28);
  assert.ok(items.length<=50);
});
