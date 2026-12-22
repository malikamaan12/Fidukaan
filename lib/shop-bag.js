import {shopItems,isShopItem,isUV,uvDefaults,validUV,uvAttachmentName,uvRasterName,uvSpecRows,uvStocks,uvFinishes,unitPrice} from './shop-catalogue.js';
import {usesChainCombinations,availableChainCombinations} from './necklace-combinations.js';
import {necklaceChoicesFor} from './necklace-pricing.js';
import {selectedNecklaceProduct} from './necklace-custom.js';
import {catalogueSnapshot} from './shop-product.js';
import {printSelection,printListingRates,printSelectionRows} from './catalogue-print.js';
import {uvSourceBytes} from './uv-assets.js';
import {uvOriginals} from './uv-layout.js';
import {productionItems,giftMaterials} from './production-quotes.js';

import {giftBoxPackaging,giftBoxPrice,packagingBreakdown} from './gift-box-options.js';
import {giftBoxSizes} from './gift-box-fit.js';
import {decorFormats} from './gift-product-dimensions.js';
export {decorFormats};

// Two quote rows per design fit in the existing 50-row team quote editor.
export const shopBagLimit=25;
export const decorColours={original:['Material tone','لون الخامة'],cobalt:['Cobalt','أزرق كوبالت'],sand:['Sand','رملي'],coral:['Coral','مرجاني']};
export const shopService=sku=>({print:'3d-printing',gifts:'gifts',jewellery:'gifts',decor:'decor',uv:'uv-printing'})[shopItems[sku]?.group];
export const shopAttachment=line=>line?.uvPlan?uvAttachmentName(line.uvPlan):line?.spec?.designFile||'';
export function shopLineBrief(line){
  if(line.uvPlan)return {service:'uv-printing',scope:{uvPlan:line.uvPlan,quantity:line.quantity}};
  if(!line.spec)return null;
  return {service:shopService(line.sku),scope:{...line.spec,quantity:line.quantity},
    ...(line.sku==='name-necklace'&&line.product?{necklaceProduct:line.product}:{})};
}
export function decorDefaults(sku){
  const d=decorFormats[sku];
  return {item:shopItems[sku].code,material:d.material,finish:'natural',decor:{size:[...d.size],display:Object.keys(d.options)[0],colour:'original',text:''}};
}
function cleanDecor(sku,value){
  if(!value||!Array.isArray(value.size)||value.size.length!==3||!value.size.every(n=>Number.isInteger(n)&&n>=5&&n<=2000)||
    !Object.hasOwn(decorFormats[sku].options,value.display)||!Object.hasOwn(decorColours,value.colour)||typeof value.text!=='string'||value.text.length>80)return null;
  return {size:[...value.size],display:value.display,colour:value.colour,text:value.text.trim()};
}
function cleanSpec(sku,input,qty,validate,customOptions){
  if(!input||typeof input!=='object'||Array.isArray(input)||isUV(sku))return null;
  const p=shopItems[sku],group=p.group,id=shopService(sku);
  if(group==='print'){
    if(input.printPlan?.shape?.kind!==p.code||input.designFile!=='dukaan-'+p.code+'.stl'||!['raw','sanded','painted'].includes(input.finish))return null;
  }else if(input.item!==p.code||input.printPlan!=null)return null;
  if(input.designFile&&(group!=='print'&&!(group==='gifts'&&uvRasterName(input.designFile))))return null;
  if((group==='gifts'||group==='jewellery')&&!Object.hasOwn(giftMaterials(p.code),input.material))return null;
  if(group==='jewellery'&&!/\p{Letter}/u.test(input.inscription||''))return null;
  if(group==='gifts'&&(!input.colour||(input.message||input.designFile)&&!input.placement))return null;
  let decor;
  if(group==='decor'){
    if(!['wood','acrylic','metal'].includes(input.material)||!['natural','painted','polished'].includes(input.finish))return null;
    decor=cleanDecor(sku,input.decor);if(!decor)return null;
    input={...input,dimensions:decor.size.join(' × '),designNote:input.designNote||''};
  }
  const {scope,errors}=validate(id,{...input,quantity:qty},'',customOptions);
  // A dimensioned catalogue decor design is already a complete brief without free text.
  if(decor&&errors.designNote==='design')delete errors.designNote;
  if(Object.keys(errors).length)return null;
  const {quantity,...result}=scope;
  if(decor)result.decor=decor;
  return result;
}
/** @returns {{sku:string,quantity:number,note:string,artworkDigest?:string,product?:NonNullable<ReturnType<typeof catalogueSnapshot>>,uvPlan?:import('./shop-catalogue.js').UVPlan,spec?:any}[]|null} */
export function readBag(input,validate){
  if(!Array.isArray(input)||!input.length||input.length>shopBagLimit)return null;
  const out=[];
  for(const raw of input){
    if(!raw||!isShopItem(raw.sku)||!Number.isInteger(raw.quantity)||raw.quantity<1||raw.quantity>10000||typeof raw.note!=='string'||raw.note.length>240)return null;
    const line={sku:raw.sku,quantity:raw.quantity,note:raw.note.trim()};
    if(raw.product!=null){
      const product=catalogueSnapshot(raw.product,line.sku);if(!product)return null;
      line.product=product;
    }
    if(raw.uvPlan!=null){
      const plan=validUV(raw.uvPlan,uvAttachmentName(raw.uvPlan));if(!plan||plan.sku!==line.sku)return null;
      line.uvPlan=plan;
    }else if(isUV(line.sku))line.uvPlan=uvDefaults(line.sku);
    if(line.sku==='catalogue-print'){
      if(!line.product?.printDetails || line.product.printDetails.quoteOnly)return null;
      const selected=printSelection(line.product.printDetails,raw.spec?.cataloguePrint);
      if(!selected || raw.spec && (Object.keys(raw.spec).some(key=>!['cataloguePrint','designFile'].includes(key)) || !raw.spec.cataloguePrint))return null;
      line.spec={cataloguePrint:selected};
      if(raw.spec?.designFile!==undefined){
        if(!line.product.printDetails.artwork||!uvRasterName(raw.spec.designFile))return null;
        line.spec.designFile=raw.spec.designFile;
      }
    }else if(raw.spec!=null){const spec=cleanSpec(line.sku,raw.spec,line.quantity,validate,line.product?.necklaceOptions);if(!spec)return null;line.spec=spec;}
    if(line.sku==='name-necklace' && !line.spec && usesChainCombinations(line.product?.necklaceOptions))return null;
    if(line.product?.necklaceOptions)line.product=selectedNecklaceProduct(line.product,line.spec);
    if(shopAttachment(line)&&typeof raw.artworkDigest==='string'&&/^[a-f0-9]{64}$/.test(raw.artworkDigest))line.artworkDigest=raw.artworkDigest;
    out.push(line);
  }
  return out;
}
function templateRates(line){
  const p=shopItems[line.sku];
  if(!line.spec)return {setup:p.setup,unit:unitPrice(line.sku,line.uvPlan),review:false};
  const items=productionItems(shopLineBrief(line));
  if(!items.length)return {setup:p.setup,unit:p.unit,review:true};
  let unit=items.slice(1).reduce((v,l)=>v+Math.round(l.price*100),0)/100;
  if(p.group==='decor'){
    const d=line.spec.decor,defaults=decorFormats[line.sku],baseArea=defaults.size[0]*defaults.size[1];
    const scale=Math.max(.65,(d.size[0]*d.size[1]/baseArea)**.75*(d.size[2]/defaults.size[2])**.20);
    const baseMaterial={wood:65,metal:90,acrylic:48}[defaults.material];
    unit=Math.round((unit+p.unit-baseMaterial)*scale)+(d.display===Object.keys(defaults.options)[0]?0:12);
  }
  return {setup:items[0].price,unit,review:false};
}
export function shopLineRates(line){
  if(line.sku==='catalogue-print' && line.product?.printDetails)return printListingRates(line.product,line.spec?.cataloguePrint);
  const rates=templateRates(line);
  if(!line.product || (line.sku==='name-necklace' && line.spec))return rates;
  const base=shopItems[line.sku];
  const adjusted=key=>Math.max(0,Math.round(rates[key]*100)+Math.round(line.product[key]*100)-Math.round(base[key]*100))/100;
  return {...rates,unit:adjusted('unit'),setup:adjusted('setup')};
}
export function shopListingSample(product,language='en'){
  if(product.printDetails?.quoteOnly)return null;
  if(product.template!=='name-necklace')return {unit:product.unit,setup:product.setup};
  const options=product.necklaceOptions,choices=necklaceChoicesFor(options),prices=product.necklaceRatesMinor||{};
  const cheapestFont=group=>Object.keys(choices[group]).reduce((a,b)=>(prices[group]?.[b]||0)<(prices[group]?.[a]||0)?b:a);
  const base={item:'name-necklace',inscription:language==='ar'?'نور':'Noor',material:'steel',pendantSize:'25',
    latinFont:cheapestFont('latinFont'),arabicFont:cheapestFont('arabicFont')};
  let lowest=null;
  for(const chainStyle of Object.keys(choices.chainStyle)){
    const combinations=availableChainCombinations(options,chainStyle);
    const available=combinations?.filter(row=>row.stock!==0);
    if(available&&!available.length)continue;
    const row=available?.reduce((a,b)=>b.priceMinor<a.priceMinor?b:a);
    const spec={...base,chainStyle,chainLength:row?.length||'40',finish:row?.finish||'polished',metalColour:row?.metal||'gold'};
    const rate=shopLineRates({sku:'name-necklace',product,spec,quantity:1});
    if(!lowest||rate.unit<lowest.unit)lowest=rate;
  }
  return lowest;
}
export async function artworkHash(bytes){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function shopArtworkDigest(line,bytes){
  if(!shopAttachment(line))return '';
  if(!line.uvPlan)return artworkHash(bytes);
  const parts=uvSourceBytes(line.uvPlan,new Uint8Array(bytes));
  const hashes=await Promise.all(uvOriginals(line.uvPlan).map(ref=>artworkHash(parts[ref.key])));
  return hashes.length===1?hashes[0]:artworkHash(new TextEncoder().encode(JSON.stringify(hashes)));
}
function printedUVOptions(plan){
  if(!plan)return null;
  const options={...plan};
  if(!plan.text)for(const key of ['ink','inkHex','textSize','textRow','letterPose'])delete options[key];
  else if(plan.letterPose)delete options.textRow;
  if(plan.art==='none')for(const key of ['x','y','angle','scale'])delete options[key];
  if(plan.finish!=='raised')delete options.relief;
  if(plan.finish==='matte'){
    delete options.target;
    if(options.layers)options.layers=options.layers.map(({coat,...layer})=>layer);
  }
  return options;
}
function productionKey(line){
  const {sku,artworkDigest}=line,plan=line.uvPlan||(isUV(sku)?uvDefaults(sku):null);
  let spec=line.spec||null;
  if(spec?.item==='name-necklace'){
    spec={...spec};
    if(!/(?=\p{L})\p{Script=Latin}/u.test(spec.inscription))delete spec.latinFont;
    if(!/(?=\p{L})\p{Script=Arabic}/u.test(spec.inscription))delete spec.arabicFont;
  }
  // Filenames and layer handles identify stored files; print order and verified bytes identify the artwork.
  if(shopAttachment(line)&&!artworkDigest)return null;
  const clean=(_key,value)=>{
    if(!value||typeof value!=='object'||Array.isArray(value))return value;
    const excluded=new Set(['fileName','designFile','qrScans','neckCircumference']);
    if(value.type&&Number.isInteger(value.id))excluded.add('id');
    if(value.pw&&value.ph)excluded.add('name');
    return Object.fromEntries(Object.keys(value).filter(k=>!excluded.has(k)).sort().map(k=>[k,value[k]]));
  };
  return JSON.stringify([(line.product?.sku||sku).toLowerCase(),sku,spec,printedUVOptions(plan),artworkDigest||''],clean);
}
export function shopSetupCharges(lines,perDesign=true){
  const first=new Map();
  return lines.map((line,index)=>{
    const rate=shopLineRates(line),key=perDesign?productionKey(line):null;
    if(key===null)return rate;
    const previous=first.get(key);
    if(previous!==undefined)return {...rate,setup:0,sharedWith:previous};
    first.set(key,index);
    return rate;
  });
}
export function giftBoxEstimate(lines,packaging,size='small',split=null){
  let pieces=0,setup=0;
  const charges=shopSetupCharges(lines);
  for(const [i,line] of lines.entries()){
    const rates=charges[i];
    pieces+=line.quantity*Math.round(rates.unit*100);
    setup+=Math.round(rates.setup*100);
  }
  const packing=packagingBreakdown(packaging,size,split).reduce((sum,row)=>sum+row.quantity*giftBoxPrice(row.packaging,row.size),0);
  return {pieces:pieces/100,setup:setup/100,packing,total:(pieces+setup+Math.round(packing*100))/100};
}

export function shopQuoteItems(lines,box,perDesign=true,legacyLabels=false){
  const charges=shopSetupCharges(lines,perDesign);
  if(box){
    let setupCents=0;
    const pieces=lines.map((line,i)=>{
      const p=line.product||shopItems[line.sku],rate=charges[i],ar=(i+1).toLocaleString('ar-QA-u-nu-arab');
      setupCents+=Math.round(rate.setup*100);
      return {quantity:line.quantity,price:rate.unit,labels:{
        en:(i+1)+'. '+p.name[0]+(rate.review?' · provisional allowance':''),
        ar:ar+'. '+p.name[1]+(rate.review?' · تقدير مبدئي':'')
      }};
    });
    const packaging=[];
    for(const {size:key,quantity:count,packaging:material} of packagingBreakdown(box.packaging,box.size,box.split)){
      const size=box.size&&giftBoxSizes[key],pack=giftBoxPackaging[material];
      const labels={en:'Gift box packaging · '+pack.name[0]+(size?' · '+size.name[0]:''),
        ar:'تغليف صندوق الهدايا · '+pack.name[1]+(size?' · '+size.name[1]:'')};
      // A quote row accepts up to 100,000 units, even for a larger run of boxes.
      for(let remaining=count;remaining>0;remaining-=100000)packaging.push({quantity:Math.min(remaining,100000),price:giftBoxPrice(material,key),labels});
    }
    return [...pieces,{quantity:1,price:setupCents/100,labels:{en:'Design setup for the box contents',ar:'تجهيز تصاميم محتويات الصندوق'}},...packaging];
  }
  return lines.flatMap((line,i)=>{
    const p=line.product||shopItems[line.sku],ar=(i+1).toLocaleString('ar-QA-u-nu-arab'),r=charges[i];
    const shared=r.sharedWith==null||legacyLabels?null:r.sharedWith+1;
    const labelEn=shared?' · setup included in item '+shared:' · design setup';
    const labelAr=shared?' · التجهيز محسوب في البند '+shared.toLocaleString('ar-QA-u-nu-arab'):' · تجهيز التصميم';
    return [{quantity:1,price:r.setup,labels:{en:(i+1)+'. '+p.name[0]+labelEn,ar:ar+'. '+p.name[1]+labelAr}},
      {quantity:line.quantity,price:r.unit,labels:{en:(i+1)+'. '+p.name[0]+(r.review?' · provisional allowance':' · per piece'),ar:ar+'. '+p.name[1]+(r.review?' · تقدير مبدئي':' · للقطعة')}}];
  });
}
export function decorRows(sku,d,locale){
  const i=locale==='ar'?1:0;
  return [[[ 'Display fitting','طريقة العرض'][i],decorFormats[sku].options[d.display][i]],[['Product colour','لون القطعة'][i],decorColours[d.colour][i]],...(d.text?[[['Personalisation','التخصيص'][i],d.text]]:[])];
}
export function bagRows(lines,locale,summary){
  const ar=locale==='ar',i=ar?1:0,rows=[],num=n=>n.toLocaleString(ar?'ar-QA-u-nu-arab':'en-GB');
  for(const [index,line] of lines.entries()){
    const p=line.product||shopItems[line.sku],plan=line.uvPlan;
    rows.push([num(index+1)+'. '+p.name[i],num(line.quantity)+(ar?' قطعة':' pcs')]);
    if(line.product)rows.push([ar?'رمز المنتج':'SKU',line.product.sku]);
    if(plan)rows.push([ar?'الخامة والتشطيب':'Material and finish',uvStocks[plan.material][i]+' · '+uvFinishes[plan.finish][i]],...uvSpecRows(plan,locale).slice(1));
    if(line.sku==='catalogue-print' && line.product?.printDetails){
      rows.push(...printSelectionRows(line.product,line.spec?.cataloguePrint,locale));
      if(line.spec?.designFile)rows.push([ar?'ملف التصميم':'Artwork file',line.spec.designFile]);
    }
    else if(line.spec){
      const detail=summary(shopLineBrief(line),locale);
      rows.push(...detail.filter(([label])=>!['Quantity','الكمية'].includes(label)));
      if(line.spec.decor)rows.push(...decorRows(line.sku,line.spec.decor,locale));
    }
    if(line.note)rows.push([ar?'ملاحظات القطعة':'Item notes',line.note]);
  }
  return rows;
}
