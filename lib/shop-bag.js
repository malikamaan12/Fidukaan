import {shopItems,isShopItem,isUV,uvDefaults,validUV,uvAttachmentName,uvRasterName,uvSpecRows,uvStocks,uvFinishes,unitPrice} from './shop-catalogue.js';
import {usesChainCombinations} from './necklace-combinations.js';
import {selectedNecklaceProduct} from './necklace-custom.js';
import {catalogueSnapshot} from './shop-product.js';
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
/** @returns {{sku:string,quantity:number,note:string,product?:NonNullable<ReturnType<typeof catalogueSnapshot>>,uvPlan?:import('./shop-catalogue.js').UVPlan,spec?:any}[]|null} */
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
    if(raw.spec!=null){const spec=cleanSpec(line.sku,raw.spec,line.quantity,validate,line.product?.necklaceOptions);if(!spec)return null;line.spec=spec;}
    if(line.sku==='name-necklace' && !line.spec && usesChainCombinations(line.product?.necklaceOptions))return null;
    if(line.product?.necklaceOptions)line.product=selectedNecklaceProduct(line.product,line.spec);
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
  const rates=templateRates(line);
  if(!line.product || (line.sku==='name-necklace' && line.spec))return rates;
  const base=shopItems[line.sku];
  const adjusted=key=>Math.max(0,Math.round(rates[key]*100)+Math.round(line.product[key]*100)-Math.round(base[key]*100))/100;
  return {...rates,unit:adjusted('unit'),setup:adjusted('setup')};
}
export function giftBoxEstimate(lines,packaging,size='small',split=null){
  let pieces=0,setup=0;
  for(const line of lines){
    const rates=shopLineRates(line);
    pieces+=line.quantity*Math.round(rates.unit*100);
    setup+=Math.round(rates.setup*100);
  }
  const packing=packagingBreakdown(packaging,size,split).reduce((sum,row)=>sum+row.quantity*giftBoxPrice(row.packaging,row.size),0);
  return {pieces:pieces/100,setup:setup/100,packing,total:(pieces+setup+Math.round(packing*100))/100};
}

export function shopQuoteItems(lines,box){
  if(box){
    let setupCents=0;
    const pieces=lines.map((line,i)=>{
      const p=line.product||shopItems[line.sku],rate=shopLineRates(line),ar=(i+1).toLocaleString('ar-QA-u-nu-arab');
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
    const p=line.product||shopItems[line.sku],ar=(i+1).toLocaleString('ar-QA-u-nu-arab'),r=shopLineRates(line);
    return [{quantity:1,price:r.setup,labels:{en:(i+1)+'. '+p.name[0]+' · design setup',ar:ar+'. '+p.name[1]+' · تجهيز التصميم'}},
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
    if(line.spec){
      const detail=summary(shopLineBrief(line),locale);
      rows.push(...detail.filter(([label])=>!['Quantity','الكمية'].includes(label)));
      if(line.spec.decor)rows.push(...decorRows(line.sku,line.spec.decor,locale));
    }
    if(line.note)rows.push([ar?'ملاحظات القطعة':'Item notes',line.note]);
  }
  return rows;
}
