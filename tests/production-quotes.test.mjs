import test from 'node:test';
import assert from 'node:assert/strict';
import { baseProduct, catalogueSnapshot } from '../lib/shop-product.js';
import { changedNecklaceAssets, normalizeNecklaceOptions, selectedNecklaceProduct } from '../lib/necklace-custom.js';
import { necklaceFees, normalizeNecklaceRates } from '../lib/necklace-pricing.js';
import {chainCombinationLength,normalizeChainCombinations} from '../lib/necklace-combinations.js';
import { intakeDesign, savedBrief, suggestedQuote, summaryRows, productionSeed, fieldsFor, validateScope, normalizeBag, shopLineRates } from '../lib/service-quotes.js';

const quote=(service,fields,file='')=>{
  const {design,error}=intakeDesign(service,{serviceCode:service,kind:'service',quoteScope:fields},'en','',file);
  assert.ok(design,error);
  return suggestedQuote(savedBrief(service,JSON.stringify(design),file));
};
test('chain length, colour and surface form a single priced selection across a design, bag and quote',()=>{
  const row={length:'47.5',metal:'rose',finish:'satin',priceMinor:2275,available:true};
  const free={length:'62',metal:'silver',finish:'polished',priceMinor:0,available:true};
  const unavailable={...row,metal:'gold',priceMinor:8900,available:false};
  const chain={label:['Cable','حلقات بيضاوية'],profile:{pattern:'cable',width:100,length:100,thickness:100},combinations:[row,free,unavailable]};
  const options={chainStyle:{cable:chain}},product={...baseProduct('name-necklace'),revision:2,necklaceOptions:options,necklaceRatesMinor:{chainStyle:{cable:3500}}};
  assert.equal(chainCombinationLength('٤٧٫٥'),'47.5');
  assert.equal(chainCombinationLength('۴۷٫۵'),'47.5');
  for(const length of ['19.9','120.1','47.51',true])assert.equal(chainCombinationLength(length),null);
  assert.equal(normalizeChainCombinations([row,{...row,length:'٤٧٫٥٠'}]),null);
  assert.equal(normalizeChainCombinations([{...row,priceMinor:1.5}]),null);
  const spec={item:'name-necklace',inscription:'Noor نور',quantity:2,material:'steel',chainStyle:'cable',chainLength:'47.5',metalColour:'rose',finish:'satin',pendantSize:'32'};
  const fields=fieldsFor('gifts',spec,options);
  assert.deepEqual(fields.chainLength.options['47.5'],['47.5 cm','٤٧٫٥ سم']);
  assert.deepEqual(Object.keys(fields.metalColour.options),['rose']);
  assert.deepEqual(Object.keys(fields.finish.options),['satin']);
  assert.deepEqual(validateScope('gifts',{...spec,chainLength:'٤٧٫٥'},'',options).errors,{});
  for(const override of [{metalColour:'gold'},{finish:'polished'},{chainLength:'62'},{chainLength:'50'}]){
    assert.ok(Object.keys(validateScope('gifts',{...spec,...override},'',options).errors).length);
    assert.equal(normalizeBag([{sku:'name-necklace',spec:{...spec,...override},quantity:2,note:'',product}]),null);
  }
  assert.equal(normalizeBag([{sku:'name-necklace',quantity:1,note:'',product}]),null);
  assert.ok(normalizeBag([{sku:'name-necklace',quantity:1,note:''}]));
  const bag=normalizeBag([{sku:'name-necklace',spec,quantity:2,note:'',product}]);
  assert.deepEqual(bag[0].product.necklaceOptions.chainStyle.cable.combinations,[row]);
  assert.deepEqual(shopLineRates(bag[0]),{setup:95,unit:73.75,review:false});
  const brief=savedBrief('gifts',JSON.stringify({kind:'jewellery',serviceCode:'gifts',quoteScope:spec,necklaceProduct:bag[0].product}));
  const total=brief=>suggestedQuote(brief).items.reduce((n,i)=>n+Math.round(i.price*100)*i.quantity,0);
  assert.equal(total(brief),24250);
  assert.equal(total({service:'storefront',scope:{lines:bag}}),24250);
  assert.ok(summaryRows(brief,'ar').some(([name])=>name.includes('٤٧٫٥ سم')&&name.includes('ذهبي وردي')));
  const freeSpec={...spec,chainLength:free.length,metalColour:free.metal,finish:free.finish};
  assert.equal(shopLineRates({sku:'name-necklace',product,spec:freeSpec,quantity:1}).unit,51);
  const onSale={...bag[0],product:{...bag[0].product,unit:product.unit-10}};
  assert.equal(shopLineRates(onSale).unit,63.75);
  chain.combinations=[];
  assert.equal(shopLineRates(bag[0]).unit,73.75);
  assert.ok(validateScope('gifts',spec,'',options).errors.chainLength);
});
test('new option fees apply per worn script and per necklace, with one setup and a frozen sale price',()=>{
  const rates={latinFont:{greatvibes:475},arabicFont:{lateef:625},chainStyle:{figaro:1250}};
  const product=catalogueSnapshot({...baseProduct('name-necklace'),unit:45,regularUnit:55,revision:1,necklaceRatesMinor:rates},'name-necklace');
  const spec={item:'name-necklace',inscription:'Noor نُور',material:'steel',metalColour:'gold',finish:'polished',chainLength:'45',pendantSize:'32',quantity:2,latinFont:'greatvibes',arabicFont:'lateef',chainStyle:'figaro'};
  const total=items=>items.reduce((sum,i)=>sum+Math.round(i.price*100)*i.quantity,0);
  for(const [name,fee] of [['Zoë ١٢٣',1725],['نُور 42',1875],['Noor نُور',2350],['١٢٣',1250]]) {
    assert.equal(necklaceFees({...spec,inscription:name},rates).reduce((sum,row)=>sum+row.minor,0),fee);
  }
  const bag=normalizeBag([{sku:'name-necklace',quantity:2,note:'',spec,product}]);
  assert.deepEqual(shopLineRates(bag[0]),{setup:95,unit:78.5,review:false});
  const design={kind:'jewellery',serviceCode:'gifts',quoteScope:spec,necklaceProduct:product};
  const brief=savedBrief('gifts',JSON.stringify(design));
  assert.equal(total(suggestedQuote(brief).items),25200);
  assert.equal(total(suggestedQuote({service:'storefront',scope:{lines:bag}}).items),25200);
  assert.equal(total(suggestedQuote(savedBrief('gifts',JSON.stringify({...design,necklaceProduct:undefined}))).items),22500);
  const en=summaryRows(brief,'en'),ar=summaryRows(brief,'ar');
  assert.ok(en.some(([k])=>k.includes('Great Vibes') && k.includes('per necklace')));
  assert.ok(ar.some(([k])=>k.includes('لطيف') && k.includes('لكل قلادة')));
  const submitted=intakeDesign('gifts',{...design,necklaceProduct:{...product,unit:0}},'en','');
  assert.equal(submitted.design.necklaceProduct,undefined);
});
test('custom options belong to the chosen necklace and retain their labels, geometry and QAR rates on a saved design',()=>{
  const id=n=>'custom-'+String(n).repeat(32);
  const script={label:['Pearl Script','خط اللؤلؤ'],fontKey:'a'.repeat(64)};
  const arabic={label:['Doha Script','خط الدوحة'],fontKey:'b'.repeat(64)};
  const links={label:['Long paperclip','حلقات طويلة'],profile:{pattern:'paperclip',length:145,width:95,thickness:110}};
  const options={latinFont:{[id(1)]:script,[id(4)]:script},arabicFont:{[id(2)]:arabic},chainStyle:{[id(3)]:links}};
  const rates={latinFont:{[id(1)]:475,[id(4)]:800},arabicFont:{[id(2)]:625},chainStyle:{[id(3)]:1250}};
  const product=catalogueSnapshot({...baseProduct('name-necklace'),revision:3,necklaceOptions:options,necklaceRatesMinor:rates},'name-necklace');
  const spec={item:'name-necklace',inscription:'Noor نور',material:'steel',metalColour:'gold',finish:'polished',
    chainLength:'45',pendantSize:'32',quantity:2,latinFont:id(1),arabicFont:id(2),chainStyle:id(3)};
  assert.deepEqual(validateScope('gifts',spec,'',options).errors,{});
  assert.ok(validateScope('gifts',spec).errors.chainStyle);
  assert.equal(normalizeBag([{sku:'name-necklace',spec,quantity:2,note:''}]),null);
  const bag=normalizeBag([{sku:'name-necklace',spec,product,quantity:2,note:''}]);
  assert.deepEqual(shopLineRates(bag[0]),{setup:95,unit:88.5,review:false});
  assert.ok(!Object.hasOwn(bag[0].product.necklaceOptions.latinFont,id(4)));
  assert.equal(bag[0].product.necklaceRatesMinor.latinFont[id(4)],undefined);
  const design={kind:'jewellery',serviceCode:'gifts',quoteScope:spec,necklaceProduct:selectedNecklaceProduct(product,spec)};
  const stored=JSON.stringify(design),brief=savedBrief('gifts',stored);
  assert.deepEqual(brief.necklaceProduct.necklaceOptions.chainStyle[id(3)].profile,links.profile);
  for(const [locale,index] of [['en',0],['ar',1]]){
    const summary=summaryRows(brief,locale).flat().join(' ');
    for(const entry of [script,arabic,links])assert.ok(summary.includes(entry.label[index]));
  }
  const total=suggestedQuote(brief).items.reduce((sum,item)=>sum+item.quantity*item.price,0);
  assert.equal(total,272);
  assert.equal(normalizeNecklaceOptions({chainStyle:{[id(3)]:{...links,profile:{...links.profile,length:181}}}}),null);
  assert.equal(normalizeNecklaceOptions({arabicFont:{allura:script}}),null);
});

test('catalogue chain photos and meshes survive an issued quote for built-in and custom styles',()=>{
  const label=['Oval chain','سلسلة بيضاوية'],profile={pattern:'cable',width:100,length:100,thickness:100};
  const photoKey='a'.repeat(64),modelKey='b'.repeat(64),custom='custom-'+'c'.repeat(32);
  const media={label,profile,photoKey,photoFit:{x:43,y:62,width:32},modelKey,modelMode:'repeat',modelTurn:90};
  for(const code of ['cable',custom]){
    const options=normalizeNecklaceOptions({chainStyle:{[code]:media}});
    assert.deepEqual(options.chainStyle[code],media);
    assert.deepEqual(changedNecklaceAssets(options,options),{});
    assert.deepEqual(changedNecklaceAssets(options,{chainStyle:{[code]:{photoKey}}}),{chainStyle:{[code]:{modelKey}}});
    const product=catalogueSnapshot({...baseProduct('name-necklace'),revision:2,necklaceOptions:options,necklaceRatesMinor:{chainStyle:{[code]:1375}}},'name-necklace');
    const spec={item:'name-necklace',inscription:'Noor نور',material:'steel',metalColour:'gold',finish:'polished',
      chainLength:'45',pendantSize:'32',quantity:2,chainStyle:code};
    const order=normalizeBag([{sku:'name-necklace',spec,quantity:2,note:'',product}]);
    assert.deepEqual(order[0].product.necklaceOptions.chainStyle[code],media);
    assert.deepEqual(shopLineRates(order[0]),{setup:95,unit:78.75,review:false});
    const brief=savedBrief('gifts',JSON.stringify({kind:'jewellery',serviceCode:'gifts',quoteScope:spec,necklaceProduct:selectedNecklaceProduct(product,spec)}));
    assert.deepEqual(brief.necklaceProduct.necklaceOptions.chainStyle[code],media);
    assert.ok(summaryRows(brief,'ar').flat().join(' ').includes(label[1]));
  }
  const base={label,profile};
  assert.deepEqual(normalizeNecklaceOptions({chainStyle:{[custom]:base}}).chainStyle[custom],base);
  for(const extra of [{photoKey:'bad'},{modelKey:'bad'},{modelKey,modelTurn:45},{modelMode:'repeat'},
    {modelKey,modelMode:'skip'},{photoFit:{x:30,y:45,width:27}},{photoKey,photoFit:{x:9,y:105,width:22}}]){
    assert.equal(normalizeNecklaceOptions({chainStyle:{[custom]:{...base,...extra}}}),null);
  }
});

test('option price snapshots reject invalid, unknown and fractional minor units and omit zero rates',()=>{
  for(const bad of [null,[],{other:{}},{chainStyle:{bogus:100}},{latinFont:{modern:-1}},{latinFont:{modern:1.5}},{latinFont:{modern:'25'}},{arabicFont:{kufi:100000001}}])
    assert.equal(normalizeNecklaceRates(bad),null);
  assert.deepEqual(normalizeNecklaceRates({chainStyle:{cable:0},latinFont:{allura:0,modern:25}}),{latinFont:{modern:25}});
});
test('necklace lettering and links survive bilingual quote and bag intake at the existing sample rate',()=>{
  const legacy={item:'name-necklace',inscription:'Noor نُور',material:'steel',metalColour:'gold',finish:'polished',chainLength:'45',pendantSize:'32',quantity:1};
  const styles={latinFont:'garamond',arabicFont:'kufi',chainStyle:'figaro'};
  const line=spec=>normalizeBag([{sku:'name-necklace',quantity:1,note:'',spec}])[0];
  const configured=line({...legacy,...styles}),original=line(legacy);
  assert.deepEqual(shopLineRates(configured),shopLineRates(original));
  const seed=productionSeed('gifts',{kind:'jewellery',productCode:'name-necklace',latinFontCode:'garamond',arabicFontCode:'kufi',chainStyleCode:'figaro'});
  for (const [key,value] of Object.entries(styles)) {
    assert.equal(seed[key],value);assert.equal(configured.spec[key],value);
    assert.equal(validateScope('gifts',{...legacy,[key]:'absent'}).errors[key],'select');
  }
  for (const [locale,index] of [['en',0],['ar',1]]) {
    const {design}=intakeDesign('gifts',{serviceCode:'gifts',kind:'jewellery',quoteScope:{...legacy,...styles}},locale,'');
    const brief=savedBrief('gifts',JSON.stringify(design)),rows=Object.fromEntries(summaryRows(brief,locale));
    for (const [key,value] of Object.entries(styles)) {
      const field=fieldsFor('gifts',brief.scope)[key];
      assert.equal(rows[field.label[index]],field.options[value][index]);
    }
  }
});
test('production quotes charge one setup per design and materials and finishing per unit',()=>{
  const cases=[
    ['3d-printing',{item:'prototype',material:'petg',finish:'sanded',quantity:'٤'},[[1,85],[4,30],[4,8]]],
    ['uv-printing',{item:'panel',material:'acrylic',finish:'gloss',quantity:'۱۰'},[[1,60],[10,16],[10,10]]],
    ['decor',{item:'wall',material:'wood',finish:'natural',quantity:3},[[1,140],[3,65],[3,0]]],
    ['gifts',{item:'gift-box',material:'board',finish:'foil',quantity:8},[[1,50],[8,18],[8,14]]],
    ['gifts',{item:'name-necklace',inscription:'نور',material:'sterling',metalColour:'rose',finish:'satin',quantity:1,chainLength:'50',pendantSize:'40',neckCircumference:'٣٨٫٥'},[[1,95],[1,100],[1,14],[1,8],[1,12]]]
  ];
  for (const [service,spec,rates] of cases) {
    const {items,brief}=quote(service,spec,'design.pdf');
    assert.deepEqual(items.map(x=>[x.quantity,x.price]),rates);
    assert.ok(items.every(x=>x.labels.en&&x.labels.ar));
    assert.notDeepEqual(summaryRows(brief,'en'),summaryRows(brief,'ar'));
    assert.equal(brief.scope.designFile,'design.pdf');
  }
});
test('studio drafts preserve custom print requests, personalised lettering and appropriate material options',()=>{
  const print=productionSeed('3d-printing',{kind:'print',quantity:2,material:'Marble PLA blend',finish:'Hand-painted initials',dimensions:'40 mm'});
  assert.equal(print.material,'other');
  assert.equal(print.finishNote,'Hand-painted initials');
  const {brief}=quote('3d-printing',{...print,item:'custom',designNote:'Desk initials'});
  assert.equal(brief.scope.materialNote,'Marble PLA blend');
  assert.equal(summaryRows(brief,'ar').some(([key,value])=>value==='Hand-painted initials'),true);
  assert.ok(!Object.hasOwn(fieldsFor('gifts',{item:'gift-box'}).material.options,'sterling'));
  assert.equal(validateScope('gifts',{item:'acrylic',material:'sterling'}).errors.material,'select');
  assert.equal(validateScope('gifts',{item:'name-necklace',neckCircumference:'4'}).errors.neckCircumference,'measurement');
  assert.ok(validateScope('gifts',{item:'name-necklace',inscription:' '}).errors.inscription);
  assert.equal(validateScope('decor',{item:'wall',quantity:0,designNote:''}).errors.designNote,'design');
  const old={kind:'jewellery',productCode:'name-necklace',quantity:2,metalCode:'gold',finishCode:'polished',chainLengthCode:'45',pendantSizeCode:'32',inscription:'Lina'};
  assert.equal(savedBrief('gifts',JSON.stringify(old)).scope.material,'review');
  assert.equal(savedBrief('decor',JSON.stringify(old)),null);
  assert.equal(savedBrief('3d-printing','{}'),null);
});
test('production intake binds the actual file to the quote and drops supplied prices and private preview data',()=>{
  const spec={item:'panel',quantity:2,material:'glass',finish:'raised',designFile:'bogus.pdf',price:1,photo:'private',pose:{x:24}};
  const input={kind:'service',serviceCode:'uv-printing',quoteScope:spec};
  assert.equal(intakeDesign('uv-printing',input,'en','').field,'designNote');
  const {design}=intakeDesign('uv-printing',input,'ar','','revised.pdf');
  assert.deepEqual(design.quoteScope,{item:'panel',quantity:2,material:'glass',finish:'raised',designFile:'revised.pdf'});
  assert.equal(intakeDesign('uv-printing',{...input,kind:'gift'},'en','','a.png').design,undefined);
  assert.equal(intakeDesign('gifts',{...input,kind:'jewellery',serviceCode:'gifts'},'en','').design,undefined);
  assert.equal(validateScope('gifts',{item:'constructor'}).errors.item,'select');
});
