import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultPrintDetails,normalizePrintDetails,printSelection,printDimensions,productPromotion,normalizeMerchandising,catalogueCollections,printSelectionRows} from '../lib/catalogue-print.js';
import {catalogueSnapshot} from '../lib/shop-product.js';
import {normalizeBag,shopLineRates,shopSetupCharges,shopQuoteItems,shopRows,giftProductDimensions,shopArtworkDigest,shopAttachment} from '../lib/service-quotes.js';

const product={sku:'test-studio-print',template:'catalogue-print',name:['Test print','مطبوعة تجريبية'],description:['An original sample print.','قطعة مطبوعة تجريبية.'],unit:65,setup:20,image:'/site/shop-media/edition-02/coat-pen-cup.webp',revision:1,printDetails:defaultPrintDetails()};
const line=(text='Noor')=>({sku:'catalogue-print',product,quantity:2,note:'',spec:{cataloguePrint:{...printSelection(product.printDetails),text}}});

test('selected print options determine bag, quote and packing dimensions in both languages',()=>{
  for(const locale of ['en','ar']){
    const item=line(locale==='ar'?'نور':'Noor');
    Object.assign(item.spec.cataloguePrint,{sizes:'large',finishes:'painted',materials:'petg'});
    const bag=normalizeBag([item]);assert.ok(bag);
    assert.deepEqual(shopLineRates(bag[0]),{unit:125,setup:20,review:false});
    assert.equal(shopQuoteItems(bag).reduce((sum,row)=>sum+row.quantity*row.price,0),270);
    assert.deepEqual(giftProductDimensions(bag[0]),[125,125,150]);
    assert.ok(shopRows(bag,locale).some(([,value])=>value===item.spec.cataloguePrint.text));
  }
});
test('identical print designs share one setup charge and different personalisations retain theirs',()=>{
  const lines=normalizeBag([line(),line(),line('Mariam')]);
  assert.deepEqual(shopSetupCharges(lines).map(v=>v.setup),[20,0,20]);
});
test('unknown choices, missing product data, invalid prices and fabricated attachments are rejected',()=>{
  assert.equal(normalizeBag([{...line(),product:undefined}]),null);
  const bad=line();bad.spec.cataloguePrint.sizes='free-large';assert.equal(normalizeBag([bad]),null);
  assert.equal(normalizeBag([{...line(),spec:{...line().spec,designFile:'injected.stl'}}]),null);
  for(const extra of [-1,Infinity,.001]){
    const options=defaultPrintDetails();options.finishes[1].extra=extra;assert.equal(normalizePrintDetails(options),null);
  }
  const options=defaultPrintDetails();options.colours[0]=null;assert.equal(normalizePrintDetails(options),null);
  options.colours=[];assert.equal(normalizePrintDetails(options),null);
  assert.equal(catalogueSnapshot({...product,printDetails:undefined},'catalogue-print'),null);
});
test('catalogue images are constrained to local assets and promotions expire in Qatar time',()=>{
  assert.ok(catalogueSnapshot(product,'catalogue-print'));
  assert.ok(catalogueSnapshot({...product,image:'/site/shop-media/edition-03/souq-courtyard-miniature.webp'},'catalogue-print'));
  assert.equal(catalogueSnapshot({...product,image:'https://untrusted.invalid/p.jpg'},'catalogue-print'),null);
  assert.equal(catalogueSnapshot({...product,image:'/site/shop-media/edition-02/../private.webp'},'catalogue-print'),null);
  const item={merchandising:{newUntil:'2027-01-11',trendingUntil:''}};
  assert.equal(productPromotion(item,'newUntil',Date.parse('2027-01-11T20:59:59Z')),true);
  assert.equal(productPromotion(item,'newUntil',Date.parse('2027-01-11T21:00:00Z')),false);
  assert.equal(normalizeMerchandising({newUntil:'2027-02-30'}),null);
  assert.deepEqual(printDimensions(product),[100,100,120]);
});

test('mixed-media listings retain collection membership and bilingual option headings in quote summaries',()=>{
  const options={...defaultPrintDetails(),collections:['qatar','print','uv','decor','gifts'],process:['UV + 3D relief','طباعة UV ومجسّم بارز'],labels:{colours:['Frame finish','تشطيب الإطار']}};
  const frame={...product,image:'/site/shop-media/edition-04/doha-skyline-relief-frame.webp',printDetails:normalizePrintDetails(options)};
  assert.deepEqual(catalogueCollections(frame),['qatar','print','uv','decor','gifts']);
  assert.deepEqual(catalogueCollections({group:'uv'}),['uv']);
  const saved=catalogueSnapshot(frame,'catalogue-print');assert.ok(saved);
  assert.deepEqual(saved.printDetails.collections,options.collections);
  assert.ok(catalogueSnapshot({...product,image:'/site/shop-media/edition-06/qatar-skyline-phone-case.webp',printDetails:options},'catalogue-print'));
  assert.equal(printSelectionRows(saved,printSelection(options),'en')[0][0],'Frame finish');
  assert.equal(printSelectionRows(saved,printSelection(options),'ar')[0][0],'تشطيب الإطار');
  for(const collections of [[],['invented'],['uv','uv'],['jewellery','jewellery']])assert.equal(normalizePrintDetails({...options,collections}),null);
  assert.equal(normalizePrintDetails({...options,labels:{colours:['Frame','']}}),null);
});

test('artwork-enabled catalogue items retain attachment identity and only share setup for identical artwork',async()=>{
  const item=line();
  item.product={...product,image:'/site/shop-media/edition-05/qatar-ceramic-mug.webp',printDetails:{...defaultPrintDetails(),artwork:true,collections:['uv','gifts']}};
  item.spec.designFile='my-logo.png';
  const saved=normalizeBag([item])?.[0];assert.ok(saved);
  assert.equal(shopAttachment(saved),'my-logo.png');
  assert.ok(shopRows([saved],'ar').some(([label,value])=>label==='ملف التصميم'&&value==='my-logo.png'));
  const first={...saved,artworkDigest:await shopArtworkDigest(saved,new Uint8Array([1,2,3]))};
  const same={...saved,artworkDigest:first.artworkDigest,spec:{...saved.spec,designFile:'renamed.png'}};
  const different={...saved,artworkDigest:await shopArtworkDigest(saved,new Uint8Array([3,2,1]))};
  assert.deepEqual(shopSetupCharges([first,same,different]).map(v=>v.setup),[20,0,20]);
  for(const name of ['file.stl','file.svg','file.exe','../file.png','']){
    assert.equal(normalizeBag([{...item,spec:{...item.spec,designFile:name}}]),null);
  }
  assert.equal(normalizeBag([{...item,product:{...item.product,printDetails:defaultPrintDetails()}}]),null);
  assert.equal(normalizePrintDetails({...defaultPrintDetails(),artwork:'yes'}),null);
});

test('garment sizes preserve folded packing dimensions and custom labels without claiming geometric scaling',()=>{
  const details=normalizePrintDetails({...defaultPrintDetails(),dimensionLabel:['Folded dimensions','الأبعاد عند الطي'],process:['Textile print','طباعة نسيجية'],sizes:[{id:'s',label:['Adult S','للبالغين S'],scale:100,extra:0},{id:'xl',label:['Adult XL','للبالغين XL'],scale:100,extra:10}]});
  const garment={...product,printDetails:details},selection={...printSelection(details),sizes:'xl'};
  assert.deepEqual(printDimensions(garment,selection),details.size);
  assert.ok(printSelectionRows(garment,selection,'ar').some(([label])=>label==='الأبعاد عند الطي'));
  assert.equal(catalogueSnapshot(garment,'catalogue-print').printDetails.process[0],'Textile print');
  assert.equal(normalizePrintDetails({...details,dimensionLabel:['','']}),null);
});

test('fabric collection membership and bundled textile imagery survive product snapshots',()=>{
  const options=normalizePrintDetails({...defaultPrintDetails(),collections:['fabric','qatar','jewellery','print','uv','decor','gifts']});
  assert.ok(options);
  const textile={...product,image:'/site/shop-media/edition-09/custom-team-polo.webp',printDetails:options};
  assert.deepEqual(catalogueCollections(catalogueSnapshot(textile,'catalogue-print')),options.collections);
  assert.equal(normalizePrintDetails({...options,collections:[...options.collections,'fabric']}),null);
});

test('company branding and corporate membership survive quotes with the uploaded logo filename',()=>{
  const options=normalizePrintDetails({...defaultPrintDetails(),artwork:true,collections:['corporate','fabric','qatar','jewellery','print','uv','decor','gifts']});
  const corporate={...product,image:'/site/shop-media/edition-10/corporate-a5-logo-notebook.webp',printDetails:options};
  assert.deepEqual(catalogueCollections(catalogueSnapshot(corporate,'catalogue-print')),options.collections);
  const selection={...printSelection(options),text:'Noor Trading'};
  assert.ok(printSelectionRows(corporate,selection,'en').some(([label,value])=>label==='Company name or slogan'&&value==='Noor Trading'));
  assert.equal(normalizePrintDetails({...options,collections:[...options.collections,'corporate']}),null);
});

test('custom jewellery retains metal tone, fit and engraving through the quote without scaling packed dimensions',()=>{
  const details=normalizePrintDetails({...defaultPrintDetails(),collections:['jewellery','gifts'],size:[55,35,55],
    process:['Engraved jewellery','مجوهرات محفورة'],dimensionLabel:['Packed presentation dimensions','أبعاد القطعة للتغليف'],
    labels:{colours:['Metal tone','لون المعدن'],sizes:['Requested inner diameter','القطر الداخلي المطلوب']},
    colours:[{id:'silver',label:['Silver tone','لون فضي'],hex:'#C7CCD1',extra:0},{id:'rose',label:['Rose-gold tone','لون ذهبي وردي'],hex:'#C79181',extra:8}],
    materials:[{id:'steel',label:['Steel base','قاعدة فولاذية'],extra:0}],
    finishes:[{id:'polished',label:['Polished','مصقول'],extra:0},{id:'satin',label:['Satin','ساتان'],extra:12}],
    sizes:[{id:'diameter-16',label:['16 mm inner diameter','16 مم قطر داخلي'],scale:100,extra:0},{id:'diameter-19',label:['19 mm inner diameter','19 مم قطر داخلي'],scale:100,extra:0}]});
  assert.ok(details);
  const ring={...product,sku:'engraved-signet-ring',image:'/site/shop-media/edition-07/engraved-signet-ring.webp',unit:110,setup:35,printDetails:details};
  for(const [locale,text] of [['en','NA'],['ar','نور']]){
    const selection={colours:'rose',materials:'steel',finishes:'satin',sizes:'diameter-19',text};
    const bag=normalizeBag([{...line(),product:ring,spec:{cataloguePrint:selection}}]);assert.ok(bag);
    assert.equal(shopQuoteItems(bag).reduce((sum,row)=>sum+row.quantity*row.price,0),295);
    assert.deepEqual(giftProductDimensions(bag[0]),[55,35,55]);
    const rows=printSelectionRows(bag[0].product,selection,locale);
    assert.ok(rows.some(([,value])=>value===text));
    assert.ok(rows.some(([,value])=>value.includes('19')));
    assert.deepEqual(bag[0].product.printDetails.collections,['jewellery','gifts']);
  }
});

test('office cards preserve all nine collection memberships and per-card quantities through quotes',()=>{
  const details=normalizePrintDetails({...defaultPrintDetails(),artwork:true,collections:['office','corporate','fabric','qatar','jewellery','print','uv','decor','gifts']});
  assert.ok(details);
  const card={...product,sku:'office-visiting-cards',image:'/site/shop-media/edition-11/office-visiting-cards.webp',unit:1.2,setup:40,printDetails:details};
  assert.deepEqual(catalogueCollections(catalogueSnapshot(card,'catalogue-print')),details.collections);
  for(const [locale,name,label] of [['en','Noor Trading','Name, company or title'],['ar','شركة نور','الاسم أو الشركة أو المسمّى']]){
    const selection={...printSelection(details),text:name};
    const bag=normalizeBag([{...line(),product:card,quantity:100,spec:{cataloguePrint:selection}}]);
    assert.ok(bag);
    assert.equal(shopQuoteItems(bag).reduce((sum,row)=>sum+row.quantity*row.price,0),160);
    assert.ok(printSelectionRows(card,selection,locale).some(([key,value])=>key===label&&value===name));
  }
  assert.equal(normalizePrintDetails({...details,collections:[...details.collections,'office']}),null);
});

test('packaging quotes price individual stickers and preserve company details and ten collection memberships',()=>{
  const details=normalizePrintDetails({...defaultPrintDetails(),artwork:true,collections:['packaging','office','corporate','fabric','qatar','jewellery','print','uv','decor','gifts'],
    finishes:[{id:'matte',label:['Matte','مطفي'],extra:0},{id:'gloss',label:['Gloss','لامع'],extra:.15}]});
  assert.ok(details);
  const sticker={...product,sku:'packaging-round-logo-stickers',image:'/site/shop-media/edition-12/packaging-round-logo-stickers.webp',unit:.6,setup:35,printDetails:details};
  assert.deepEqual(catalogueCollections(catalogueSnapshot(sticker,'catalogue-print')),details.collections);
  for(const [locale,name,label] of [['en','Noor Trading','Company name or short message'],['ar','شركة نور','اسم الشركة أو رسالة قصيرة']]){
    const selection={...printSelection(details),finishes:'gloss',text:name};
    const bag=normalizeBag([{...line(),product:sticker,quantity:250,spec:{cataloguePrint:selection}}]);
    assert.ok(bag);
    assert.equal(shopQuoteItems(bag).reduce((sum,row)=>sum+row.quantity*row.price,0),222.5);
    assert.ok(printSelectionRows(sticker,selection,locale).some(([key,value])=>key===label&&value===name));
  }
  assert.equal(normalizePrintDetails({...details,collections:[...details.collections,'packaging']}),null);
});

test('QR signage validates web destinations, preserves eleven memberships and keeps links in quote rows',()=>{
  const details=normalizePrintDetails({...defaultPrintDetails(),qr:true,collections:['signage','packaging','office','corporate','fabric','qatar','jewellery','print','uv','decor','gifts']});
  assert.ok(details);
  assert.equal(normalizePrintDetails({...details,qr:'yes'}),null);
  const sign={...product,sku:'signage-acrylic-qr-stand',image:'/site/shop-media/edition-13/signage-acrylic-qr-stand.webp',printDetails:details};
  assert.equal(catalogueSnapshot(sign,'catalogue-print').printDetails.qr,true);
  assert.deepEqual(catalogueCollections(catalogueSnapshot(sign,'catalogue-print')),details.collections);
  for(const [locale,text,destination] of [['en','Noor Trading','studio.example/menu?branch=doha#menu'],['ar','شركة نور','https://مثال.قطر/قائمة']]){
    const selected=printSelection(details,{...printSelection(details),text,qrUrl:destination});
    assert.ok(selected);
    const canonical=new URL(destination.startsWith('https:')?destination:'https://'+destination).href;
    assert.equal(selected.qrUrl,canonical);
    const bag=normalizeBag([{...line(),product:sign,spec:{cataloguePrint:selected}}]);assert.ok(bag);
    assert.equal(bag[0].spec.cataloguePrint.qrUrl,canonical);
    assert.ok(printSelectionRows(sign,selected,locale).some(([label,value])=>label===(locale==='ar'?'الرابط المستهدف لرمز QR':'QR destination link')&&value===canonical));
  }
  for(const qrUrl of ['javascript:alert(1)','file:///C:/secret','https://user:pass@example.com','not a url','https://example.com/'+ 'a'.repeat(512),12]){
    assert.equal(printSelection(details,{...printSelection(details),qrUrl}),null);
    assert.equal(normalizeBag([{...line(),product:sign,spec:{cataloguePrint:{...printSelection(details),qrUrl}}}]),null);
  }
  assert.equal(printSelection(defaultPrintDetails(),{...printSelection(defaultPrintDetails()),qrUrl:'https://example.com'}),null);
  assert.equal(printSelection(details).qrUrl,'');
});

test('different QR destinations get separate setup charges while identical signage shares setup',()=>{
  const details=normalizePrintDetails({...defaultPrintDetails(),qr:true}),sign={...product,printDetails:details};
  const make=url=>({...line(),product:sign,spec:{cataloguePrint:{...printSelection(details),qrUrl:url}}});
  const bag=normalizeBag([make('https://studio.example/menu'),make('https://studio.example/menu'),make('https://studio.example/reviews')]);
  assert.ok(bag);
  assert.deepEqual(shopSetupCharges(bag).map(row=>row.setup),[20,0,20]);
});

test('award quotes retain recipient names, finishes and twelve collection memberships',()=>{
  const details=normalizePrintDetails({...defaultPrintDetails(),artwork:true,collections:['awards','signage','packaging','office','corporate','fabric','qatar','jewellery','print','uv','decor','gifts']});
  assert.ok(details);
  const award={...product,sku:'award-acrylic-arch',image:'/site/shop-media/edition-14/award-acrylic-arch.webp',unit:95,setup:35,printDetails:details};
  assert.deepEqual(catalogueCollections(catalogueSnapshot(award,'catalogue-print')),details.collections);
  for(const [locale,text,label] of [['en','Noor Ahmed','Recipient name'],['ar','نور أحمد','اسم المكرَّم']]){
    const selection={...printSelection(details),finishes:'sanded',text};
    const bag=normalizeBag([{...line(),product:award,quantity:10,spec:{cataloguePrint:selection}}]);
    assert.ok(bag);
    assert.equal(shopQuoteItems(bag).reduce((sum,row)=>sum+row.quantity*row.price,0),1135);
    assert.ok(printSelectionRows(award,selection,locale).some(([key,value])=>key===label&&value===text));
    assert.equal(bag[0].spec.cataloguePrint.text,text);
  }
  assert.equal(normalizePrintDetails({...details,collections:[...details.collections,'awards']}),null);
});
