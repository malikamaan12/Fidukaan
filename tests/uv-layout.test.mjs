import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync} from 'fflate';
import {isUV,shopItems,uvLayerBox,uvArea,uvFitBox,uvSelectionPosition,uvWindowOrigin,unitPrice,uvDefaults,validUV,uvAttachmentName,uvOriginals,uvSourcePath,uvZip,uvSourceBytes,savedBrief,suggestedQuote,productionSeed,intakeDesign,summaryRows,normalizeBag} from '../lib/service-quotes.js';
import {uvMatchesOriginals} from '../lib/uv-assets.js';
const small=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAADElEQVR4nGNgwAIAABUAAYnDUrsAAAAASUVORK5CYII=','base64'));
const element={id:1,type:'image',x:25.35,y:80,size:42,angle:19,coat:true,fileName:'شعار.png',pixels:[2,3]};
const text={id:2,type:'text',x:40,y:22,size:45,angle:-18,coat:false,text:'مرحبا',font:'script',ink:'coral'};
const code={id:3,type:'qr',x:78,y:75,size:38,angle:0,coat:false,url:'https://example.com/qa'};
const plan={...uvDefaults('acrylic-plaque'),art:'upload',fileName:'first.png',pixels:[2,3],text:'DUKAAN',layers:[element,text,code],white:'text',finish:'gloss',side:'reverse',letterPose:{x:50,y:18,angle:5,font:'sans'}};

test('layered files, QR destinations, lettering and selective plates survive server and shop intake in both languages',()=>{
  for(const locale of ['en','ar']){
    const file=uvAttachmentName(plan);assert.equal(file,'dukaan-artwork.zip');
    const selection={kind:'uv',serviceCode:'uv-printing',uvPlan:plan,quantity:6};
    const accepted=intakeDesign('uv-printing',{...selection,quoteScope:productionSeed('uv-printing',selection)},locale,'',file);
    assert.ok(accepted.design);const brief=savedBrief('uv-printing',JSON.stringify(accepted.design),file);
    assert.deepEqual(brief.scope.uvPlan,validUV(plan,file));
    for(const value of [element.fileName,text.text,code.url])assert.ok(summaryRows(brief,locale).some(row=>String(row[1]).includes(value)));
    const bag=normalizeBag([{sku:plan.sku,quantity:6,note:'',uvPlan:plan}]);
    assert.deepEqual(bag[0].uvPlan,brief.scope.uvPlan);
    assert.deepEqual(suggestedQuote(brief).items.map(l=>[l.quantity,l.price]),[[1,60],[6,33]]);
  }
});
test('invalid or empty layers, duplicate IDs or QR codes, out-of-bounds coordinates and mismatched sources are rejected',()=>{
  const rejects=layers=>assert.equal(validUV({...plan,layers},'dukaan-artwork.zip'),null);
  for(const extra of [{...element,id:2},{...element,x:-2},{...element,y:1.234},{...element,id:0},{...element,fileName:'../asset.png'},{...element,pixels:[9999,9999]}, {...element,type:'unknown'}])rejects([extra,text,code]);
  rejects([element,{...text,text:'   '},code]);rejects([element,text,code,{...code,id:4}]);rejects([element,text,{...code,url:'data:text/html,hello'}]);
  assert.equal(validUV(plan,plan.fileName),null);
  const plate={...uvDefaults('glass-panel'),art:'none',white:'text',layers:[text]};
  assert.ok(validUV(plate));assert.equal(validUV({...plate,finish:'raised',target:'text'}),null);
  assert.ok(validUV({...plate,layers:[{...text,coat:true}],finish:'raised',target:'text'}));
});
test('originals archives retain exact per-layer bytes and reject wrong filenames, compressed entries and incorrect image sizes',()=>{
  const entries=Object.fromEntries(uvOriginals(plan).map(r=>[uvSourcePath(r),small]));
  const bytes=uvZip(entries),parts=uvSourceBytes(plan,bytes);
  assert.deepEqual(parts.base,small);assert.deepEqual(parts['1'],small);
  assert.ok(uvMatchesOriginals(bytes,plan));
  assert.ok(!uvMatchesOriginals(uvZip({...entries,unrelated:small}),plan));assert.ok(!uvMatchesOriginals(zipSync(entries,{level:6}),plan));
  assert.ok(!uvMatchesOriginals(uvZip({[uvSourcePath(uvOriginals(plan)[0])]:small}),plan));
  assert.ok(!uvMatchesOriginals(bytes,{...plan,pixels:[2,5]}));
  assert.ok(uvMatchesOriginals(small,{...plan,layers:undefined}));
});
test('custom print windows and brand inks retain physical dimensions across all nine substrates',()=>{
  const ids=Object.keys(shopItems).filter(isUV);assert.equal(ids.length,9);
  for(const sku of ids){
    const template=uvDefaults(sku),max=uvArea(sku),full=uvWindowOrigin(template);
    const window={w:max.w-7.5,h:max.h-3.4},ink={ink:'custom',inkHex:'#9a5Bc4'};
    const reduced={...template,window,...ink,layers:[{...text,...ink}]},saved=validUV(reduced);
    assert.ok(saved);assert.deepEqual(uvArea(saved),window);assert.equal(saved.inkHex,'#9A5BC4');assert.equal(saved.layers[0].inkHex,'#9A5BC4');
    const offset=uvWindowOrigin(saved);assert.ok(Math.abs(offset.x-full.x-3.75)<.00001&&Math.abs(offset.y-full.y-1.7)<.00001);
    assert.equal(unitPrice(sku,saved),unitPrice(sku,template));
    assert.equal(validUV({...template,window:max}).window,undefined);
    for(const w of [0,.9,max.w+.1,4.12,null,'12',NaN,Infinity])assert.equal(validUV({...template,window:{...window,w}}),null);
    for(const value of ['black','#abc','#zz0000',''])assert.equal(validUV({...reduced,inkHex:value}),null);
    assert.equal(validUV({...reduced,layers:[{...text,ink:'custom'}]}),null);
  }
  assert.deepEqual(uvWindowOrigin(uvDefaults('phone-case')),{x:4,y:45});
  assert.equal(uvWindowOrigin(uvDefaults('travel-tumbler')).y,22.5);
});

test('millimetre nudging and rotated layout handles stay within every printable area',()=>{
  for(const sku of Object.keys(shopItems).filter(isUV)){
    const area=uvArea(sku);
    for(const template of [element,text,code])for(const angle of [-180,-39,0,90,150]){
      const layer={...template,x:50,y:50,angle},b=uvLayerBox(area,layer),pos=uvSelectionPosition(b,b.cx+1,b.cy-1);
      const moved=uvLayerBox(area,{...layer,...pos});
      assert.ok(Math.abs(moved.cx-b.cx-1)<.02&&Math.abs(moved.cy-b.cy+1)<.02);
      for(const extreme of [0,100]){const z=uvLayerBox(area,{...layer,x:extreme,y:extreme});assert.ok(z.cx-z.bw/2>=-.0001&&z.cy+z.bh/2<=area.h+.0001);}
    }
  }
  const full=uvFitBox(50,50,1,100,50,50,0);assert.deepEqual(uvSelectionPosition(full,17,9),{x:50,y:50});
});
