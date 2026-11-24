import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {shopItems,shopImage,uvDefaults,uvPlacement,uvArea,validUV,isUV,normalizeBag,intakeDesign,suggestedQuote,savedBrief,productionSeed,summaryRows} from '../lib/service-quotes.js';
import {artworkPixels,artworkMatches} from '../lib/uv-file.js';

test('every catalogue item has an image and each UV surface produces a bilingual quote',()=>{
  for(const [sku,item] of Object.entries(shopItems)){
    assert.ok(existsSync(new URL('../public/site/'+shopImage(sku),import.meta.url)),sku);
    if(!isUV(sku))continue;
    const uvPlan={...uvDefaults(sku),text:'دكان'},source={kind:'uv',serviceCode:'uv-printing',uvPlan,quantity:3};
    const result=intakeDesign('uv-printing',{...source,quoteScope:productionSeed('uv-printing',source)},'ar','');
    assert.ok(result.design,sku+JSON.stringify(result));
    const brief=savedBrief('uv-printing',JSON.stringify(result.design),'');
    const quote=suggestedQuote(brief);assert.deepEqual(quote.items.map(l=>[l.quantity,l.price]),[[1,item.setup],[3,item.unit]]);
    for(const lang of ['en','ar'])assert.ok(summaryRows(brief,lang).some(([,v])=>v.includes('دكان')));
  }
});
test('rotated art stays within each printable area and effective resolution follows print scale',()=>{
  for(const sku of Object.keys(shopItems).filter(isUV)){
    const plan={...uvDefaults(sku),art:'upload',fileName:'mark.png',pixels:[1400,300]};
    const area=uvArea(sku);
    for(const angle of [-178,-90,-39,0,85,180])for(const position of [0,100]){
      const a=uvPlacement({...plan,angle,x:position,y:position,scale:100});
      const w=(Math.abs(Math.cos(a.angle))*a.width+Math.abs(Math.sin(a.angle))*a.height)/2;
      const h=(Math.abs(Math.sin(a.angle))*a.width+Math.abs(Math.cos(a.angle))*a.height)/2;
      assert.ok(a.cx-w>=-1e-8&&a.cx+w<=area.w+1e-8&&a.cy-h>=-1e-8&&a.cy+h<=area.h+1e-8);
    }
    assert.ok(uvPlacement({...plan,scale:35}).ppi>uvPlacement(plan).ppi);
    assert.equal(uvPlacement({...uvDefaults(sku),art:'upload'}).ppi,null);
  }
});
test('invalid reverse substrates, empty finish masks, file mismatches and invalid lines cannot be quoted',()=>{
  const plate=uvDefaults('acrylic-plaque');
  for(const config of [{material:'wood',side:'reverse'},{finish:'gloss',target:'text'}, {art:'none',text:' '},{scale:101},{art:'upload',pixels:[500,400],fileName:'logo.png'}])assert.equal(validUV({...plate,...config}),null);
  for(const patch of [{sku:'__proto__'},{quantity:0},{quantity:10001},{quantity:2.1},{note:'x'.repeat(241)},{sku:'wall-piece',uvPlan:plate}])assert.equal(normalizeBag([{sku:'glass-panel',quantity:1,note:'',...patch}]),null);
  assert.equal(normalizeBag(Array(26).fill({sku:'glass-panel',quantity:1,note:''})),null);
  assert.equal(validUV({...plate,art:'upload',pixels:[500,400],fileName:'logo.png'},'other.png'),null);
});
test('a mixed bag prices each design and quantity on the server and preserves distinct artwork',()=>{
  const a={...uvDefaults('travel-tumbler'),finish:'raised',relief:'bold',text:'نور'};
  const lines=[{sku:a.sku,uvPlan:a,quantity:3,note:'first',price:0},{sku:a.sku,uvPlan:{...a,finish:'gloss'},quantity:1,note:'second'},{sku:'gift-box',quantity:2,note:''}];
  const received=intakeDesign('storefront',{kind:'shop',serviceCode:'storefront',quoteScope:{lines}},'ar','').design;
  const brief=savedBrief('storefront',JSON.stringify(received),'');assert.equal(brief.scope.lines[0].price,undefined);
  assert.deepEqual(suggestedQuote(brief).items.map(l=>[l.quantity,l.price]),[[1,80],[3,67],[1,80],[1,58],[1,50],[2,23]]);
  assert.ok(summaryRows(brief,'ar').some(([k,v])=>k.includes('الكم')||String(v).includes('نور')));
  assert.ok(!intakeDesign('storefront',{kind:'uv',serviceCode:'uv-printing',quoteScope:{lines}},'en','').design);
});
test('an attachment must have a supported raster signature, dimensions and matching placed file',()=>{
  const data=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAADElEQVR4nGNgwAIAABUAAYnDUrsAAAAASUVORK5CYII=','base64');
  const bytes=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  assert.deepEqual(artworkPixels(bytes,'a.png'),[2,3]);
  assert.ok(artworkMatches(bytes,{fileName:'a.png',pixels:[2,3]}));assert.ok(!artworkMatches(bytes,{fileName:'a.png',pixels:[4,3]}));
  assert.equal(artworkPixels(bytes,'a.jpg'),null);assert.equal(artworkPixels(bytes.slice(0,20),'a.png'),null);
});
