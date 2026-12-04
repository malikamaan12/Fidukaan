import test from 'node:test';
import assert from 'node:assert/strict';
import {baseProduct} from '../lib/shop-product.js';
import {suggestedTeamQuote} from '../lib/shop-quote-history.js';
import {normalizeBag,shopQuoteItems,shopSetupCharges,giftBoxEstimate,giftBoxPrice,shopListingSample,shopArtworkDigest,uvDefaults,uvSourcePath,uvOriginals,uvZip,savedBrief,suggestedQuote,decorDefaults} from '../lib/service-quotes.js';

const plaque=overrides=>({sku:'acrylic-plaque',quantity:1,note:'',...overrides});
const total=items=>items.reduce((sum,row)=>sum+row.quantity*Math.round(row.price*100),0)/100;
const black=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAC0lEQVR4nGNgwAIAABUAAapll8QAAAAASUVORK5CYII=','base64');
const white=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAFUlEQVR4nGP8//8/AwMDEwMDA4ICADkbAwP+wj6MAAAAAElFTkSuQmCC','base64');

test('QAR 86 for one plaque and QAR 112 for two, even with separate delivery notes',()=>{
  for(const language of ['en','ar']){
    const notes=language==='en'?['Event desk','Welcome desk']:['مكتب الفعاليات','مكتب الاستقبال'];
    const lines=normalizeBag(notes.map(note=>plaque({note})));
    const saved=setupPricing=>savedBrief('storefront',JSON.stringify({kind:'shop',serviceCode:'storefront',quoteScope:{lines,setupPricing}}));
    assert.equal(total(shopQuoteItems(lines.slice(0,1))),86);
    assert.equal(total(shopQuoteItems([plaque({quantity:2})])),112);
    const rows=suggestedQuote(saved('per-design')).items;
    assert.equal(total(rows),112);
    assert.match(rows[2].labels[language],language==='ar'?/البند ١/:/item 1/);
    assert.equal(total(suggestedQuote(saved(undefined)).items),172);
    const box={packaging:'kraft',size:'small'};
    assert.equal(total(shopQuoteItems(lines,box)),112+giftBoxPrice('kraft','small'));
    assert.equal(giftBoxEstimate(lines,box.packaging).setup,60);
    const split={version:2,groups:[{repeat:1,size:'small',packaging:'kraft'},{repeat:1,size:'medium',packaging:'wood'}]};
    assert.equal(total(shopQuoteItems(lines,{...box,split})),112+giftBoxPrice('kraft','small')+giftBoxPrice('wood','medium'));
    assert.equal(giftBoxEstimate(lines,box.packaging,box.size,split).total,total(shopQuoteItems(lines,{...box,split})));
    assert.deepEqual(shopListingSample(baseProduct('acrylic-plaque'),language),{unit:26,setup:60});
  }
});

test('production changes have their own setup; unused controls and neck-fit measurements share it',()=>{
  const plan=uvDefaults('acrylic-plaque');
  const plans=[plan,{...plan,text:'نور'},{...plan,finish:'gloss'},{...plan,material:'wood'},{...plan,x:60},{...plan,ink:'coral',textSize:9,relief:'bold'}];
  assert.deepEqual(shopSetupCharges(plans.map(uvPlan=>plaque({uvPlan}))).map(r=>r.setup),[60,60,60,60,60,0]);
  const spec=decorDefaults('desk-object');
  const shapes=[spec,{...spec,decor:{...spec.decor,size:[120,120,8]}}];
  assert.deepEqual(shopSetupCharges(shapes.map(spec=>({sku:'desk-object',quantity:1,spec}))).map(r=>r.setup),[90,90]);
  const necklace={item:'name-necklace',inscription:'نور',chainLength:'45',pendantSize:'32',material:'steel',metalColour:'gold',finish:'polished'};
  const designs=[necklace,{...necklace,neckCircumference:36,latinFont:'greatvibes'},{...necklace,pendantSize:'40'}];
  assert.deepEqual(shopSetupCharges(designs.map(spec=>({sku:'name-necklace',spec,quantity:1}))).map(r=>r.setup),[95,0,95]);
});

test('artwork identity uses original bytes and visible layer order, independent of filenames and layer IDs',async()=>{
  const image=(fileName,id)=>({id,type:'image',x:40,y:40,size:32,angle:0,coat:true,fileName,pixels:[2,3]});
  const source=async(baseFile,layer,baseBytes,layerBytes)=>{
    const plan={...uvDefaults('acrylic-plaque'),art:'upload',fileName:baseFile,pixels:[2,3],layers:[layer]};
    const parts=uvOriginals(plan).map((ref,index)=>[uvSourcePath(ref),index?layerBytes:baseBytes]);
    const row=normalizeBag([plaque({uvPlan:plan})])[0];
    row.artworkDigest=await shopArtworkDigest(row,uvZip(Object.fromEntries(parts)));
    return row;
  };
  const first=await source('logo.png',image('monogram.png',1),black,white);
  const renamed=await source('شعار.png',image('ورد.png',88),black,white);
  const replaced=await source('logo.png',image('monogram.png',1),white,white);
  const reversed=await source('logo.png',image('monogram.png',1),white,black);
  const unknown={...first,artworkDigest:undefined};
  assert.deepEqual(shopSetupCharges([first,renamed,replaced,reversed,unknown,unknown]).map(r=>r.setup),[60,0,60,60,60,60]);
  const keyring=async(filename,bytes)=>{const row={sku:'gift-keyring',quantity:1,spec:{item:'keychain',material:'metal',finish:'matte',designFile:filename,placement:'center',colour:'ivory'}};
    row.artworkDigest=await shopArtworkDigest(row,bytes);return row;};
  assert.deepEqual(shopSetupCharges([await keyring('mark.png',black),await keyring('شعار.png',black),await keyring('mark.png',white)]).map(r=>r.setup),[35,0,35]);
});

test('a fresh offer for an old enquiry uses verified originals, keeping historical issued quote prices and stock labels',async()=>{
  const row=name=>({sku:'gift-keyring',quantity:1,note:'',spec:{item:'keychain',material:'metal',finish:'matte',designFile:name,placement:'center',colour:'ivory'}});
  const lines=normalizeBag([row('old.png'),row('copy.png'),row('new.png'),row('removed.png')]);
  const brief={service:'storefront',scope:{lines}},files=[black,black,white,null];
  const issued=suggestedQuote(brief).items,newOffer=(await suggestedTeamQuote(brief,index=>files[index])).items;
  assert.deepEqual(issued.map(row=>row.price),[35,30,35,30,35,30,35,30]);
  assert.deepEqual(newOffer.map(row=>row.price),[35,30,0,30,35,30,35,30]);
  assert.deepEqual(newOffer.map(row=>row.labels),issued.map(row=>row.labels));
  assert.deepEqual(suggestedQuote(brief).items,issued);
  assert.equal(total((await suggestedTeamQuote({service:'storefront',scope:{lines:normalizeBag([plaque(),plaque({note:'Delivery'})])}},null)).items),112);
});
