// Shared validation and pricing for database-managed custom product listings.
import {qrUrl} from './print-qr.js';
const pair = (value, max = 160) => Array.isArray(value) && value.length === 2 && value.every(s => typeof s === 'string' && s.trim() && s.length <= max);
const amount = value => Number.isFinite(value) && value >= 0 && value <= 1000000 && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
export const bundledCatalogueImage = value => typeof value === 'string' && /^\/site\/shop-media\/edition-(?:0[23456789]|1[01234])\/[a-z0-9-]+\.webp$/.test(value);
export const printChoiceGroups = {colours:['Colour','اللون'],materials:['Material','الخامة'],finishes:['Finish','التشطيب'],sizes:['Size','المقاس']};
export const printChoiceLabels = details => ({...printChoiceGroups,...details?.labels});
export const catalogueCollections = product => product.printDetails?.collections || [product.group || 'print'];
export function normalizePrintDetails(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.size) || input.size.length !== 3 || !input.size.every(v => Number.isInteger(v) && v >= 5 && v <= 2000) ||
      typeof input.personalisation !== 'boolean' || !pair(input.care,600) || !pair(input.leadTime,160)) return null;
  if(input.quoteOnly!==undefined && typeof input.quoteOnly!=='boolean')return null;
  const output = {version:1,...(input.quoteOnly?{quoteOnly:true}:{}),size:[...input.size],personalisation:input.personalisation,care:input.care.map(v=>v.trim()),leadTime:input.leadTime.map(v=>v.trim())};
  if(input.collections!==undefined){
    if(!Array.isArray(input.collections)||!input.collections.length||input.collections.length>12||new Set(input.collections).size!==input.collections.length||!input.collections.every(v=>['qatar','jewellery','print','uv','fabric','decor','gifts','corporate','office','packaging','signage','awards'].includes(v)))return null;
    output.collections=[...input.collections];
  }
  if(input.process!==undefined){if(!pair(input.process,160))return null;output.process=input.process.map(v=>v.trim());}
  if(input.artwork!==undefined){if(typeof input.artwork!=='boolean')return null;output.artwork=input.artwork;}
  if(input.qr!==undefined){if(typeof input.qr!=='boolean')return null;output.qr=input.qr;}
  if(input.dimensionLabel!==undefined){if(!pair(input.dimensionLabel,80))return null;output.dimensionLabel=input.dimensionLabel.map(v=>v.trim());}
  if(input.labels!==undefined){
    if(!input.labels||typeof input.labels!=='object'||Array.isArray(input.labels)||Object.keys(input.labels).some(key=>!Object.hasOwn(printChoiceGroups,key)))return null;
    output.labels={};
    for(const [key,label] of Object.entries(input.labels)){if(!pair(label,80))return null;output.labels[key]=label.map(v=>v.trim());}
  }
  for (const key of Object.keys(printChoiceGroups)) {
    const choices = input[key];
    if (!Array.isArray(choices) || !choices.length || choices.length > 16 || choices[0]?.extra !== 0) return null;
    const seen = new Set();
    output[key] = [];
    for (const choice of choices) {
      if (!choice || !/^[a-z0-9-]{1,40}$/.test(choice.id) || seen.has(choice.id) || !pair(choice.label,80) || !amount(choice.extra)) return null;
      seen.add(choice.id);
      const next = {id:choice.id,label:choice.label.map(v=>v.trim()),extra:choice.extra};
      if (key === 'colours') {
        if (!/^#[a-f0-9]{6}$/i.test(choice.hex)) return null;
        next.hex = choice.hex.toUpperCase();
      }
      if (key === 'sizes') {
        if (!Number.isInteger(choice.scale) || choice.scale < 50 || choice.scale > 200 || input.size.some(v=>v*choice.scale/100>2000)) return null;
        next.scale = choice.scale;
      }
      output[key].push(next);
    }
  }
  if (output.sizes[0].scale !== 100) return null;
  return output;
}
export function defaultPrintDetails() {
  return {version:1,size:[100,100,120],personalisation:true,
    care:['Wipe with a soft dry cloth. Keep indoors, away from heat and direct sunlight.','تُنظّف بقطعة قماش ناعمة وجافة. تُحفظ داخل المنزل بعيداً عن الحرارة وأشعة الشمس المباشرة.'],
    leadTime:['Production timing confirmed with your quote.','يُحدّد موعد الإنتاج مع عرض السعر.'],
    colours:[{id:'ivory',label:['Ivory','عاجي'],hex:'#EEE8DA',extra:0},{id:'sage',label:['Sage','أخضر مريمي'],hex:'#90A08A',extra:0},{id:'graphite',label:['Graphite','جرافيت'],hex:'#35383A',extra:0}],
    materials:[{id:'pla',label:['PLA','بلاستيك PLA'],extra:0},{id:'petg',label:['PETG','بلاستيك PETG'],extra:10}],
    finishes:[{id:'layered',label:['Printed texture','ملمس الطباعة'],extra:0},{id:'sanded',label:['Sanded finish','تشطيب مصنفر'],extra:15},{id:'painted',label:['Hand-painted accents','تفاصيل ملوّنة يدوياً'],extra:30}],
    sizes:[{id:'standard',label:['Standard','قياسي'],scale:100,extra:0},{id:'large',label:['Large','كبير'],scale:125,extra:20}]};
}
export function printSelection(details, input) {
  if (!details) return null;
  const selected = input ?? Object.fromEntries(Object.keys(printChoiceGroups).map(key=>[key,details[key][0].id]));
  const result = {};
  for (const key of Object.keys(printChoiceGroups)) {
    if (!details[key].some(choice=>choice.id===selected[key])) return null;
    result[key] = selected[key];
  }
  const text = selected.text ?? '';
  if (typeof text !== 'string' || text.length > 40 || !details.personalisation && text.trim()) return null;
  result.text = text.trim();
  if(details.qr){
    const destination=selected.qrUrl??'';
    if(typeof destination!=='string'||destination.length>512)return null;
    const url=destination.trim()?qrUrl(destination):'';
    if(url===null)return null;
    result.qrUrl=url;
  }else if(selected.qrUrl!==undefined&&selected.qrUrl!=='')return null;
  return result;
}
export function printDimensions(product, selected) {
  const details=product.printDetails;
  const size=details.sizes.find(v=>v.id===(selected?.sizes??details.sizes[0].id));
  return details.size.map(v=>Math.ceil(v*(size?.scale??100)/100));
}
export function printListingRates(product, selected) {
  const details=product.printDetails, selection=printSelection(details,selected);
  if (!selection) return {unit:product.unit,setup:product.setup,review:true};
  const extra=Object.keys(printChoiceGroups).reduce((sum,key)=>sum+Math.round(details[key].find(v=>v.id===selection[key]).extra*100),0);
  return {unit:(Math.round(product.unit*100)+extra)/100,setup:product.setup,review:false};
}
export function printOptionText(option){
  return option.id==='layered'&&option.label[0]==='Printed texture'?['Smooth print finish','تشطيب ناعم للطباعة']:option.label;
}
export function printSelectionRows(product, input, locale) {
  const i=locale==='ar'?1:0, selection=printSelection(product.printDetails,input);
  if(!selection)return [];
  const rows=Object.entries(printChoiceLabels(product.printDetails)).map(([key,label])=>[label[i],printOptionText(product.printDetails[key].find(v=>v.id===selection[key]))[i]]);
  rows.push([(product.printDetails.dimensionLabel||['Dimensions (W × D × H)','الأبعاد (العرض × العمق × الارتفاع)'])[i],printDimensions(product,selection).join(' × ')+[' mm',' مم'][i]]);
  if(selection.text)rows.push([(product.printDetails.collections?.includes('awards')?['Recipient name','اسم المكرَّم']:product.printDetails.collections?.includes('signage')?['Company name or sign text','اسم الشركة أو نص اللافتة']:product.printDetails.collections?.includes('packaging')?['Company name or short message','اسم الشركة أو رسالة قصيرة']:product.printDetails.collections?.includes('office')?['Name, company or title','الاسم أو الشركة أو المسمّى']:product.printDetails.collections?.includes('corporate')?['Company name or slogan','اسم الشركة أو شعارها النصي']:['Personalisation','التخصيص'])[i],selection.text]);
  if(selection.qrUrl)rows.push([['QR destination link','الرابط المستهدف لرمز QR'][i],selection.qrUrl]);
  return rows;
}
export function normalizeMerchandising(value) {
  if(value==null)return {newUntil:'',trendingUntil:''};
  const output={};
  for(const key of ['newUntil','trendingUntil']){
    const text=value[key]??'';
    if(typeof text!=='string'||text && (!/^\d{4}-\d{2}-\d{2}$/.test(text)||!Number.isFinite(Date.parse(text))||new Date(text).toISOString().slice(0,10)!==text))return null;
    output[key]=text;
  }
  return output;
}
export function productPromotion(product, key, now=Date.now()) {
  const date=product.merchandising?.[key];
  return !!date && now<Date.parse(date+'T23:59:59+03:00')+1000;
}
