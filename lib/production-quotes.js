import { shopItems, unitPrice, uvStocks } from './shop-catalogue.js';
import { necklaceChoiceLabels, necklaceChoicesFor, necklaceFees } from './necklace-pricing.js';
import {availableChainCombinations,selectedChainCombination,chainLengthLabels,chainMetals,chainSurfaces} from './necklace-combinations.js';
import { printCostLines } from './print-plan.js';
// Sample QAR rates: one setup per design, materials and finishes per finished piece.
const jobs={
  '3d-printing':{prototype:['Prototype','نموذج أولي',85],display:['Display model','مجسّم عرض',120],custom:['Custom object','قطعة مخصّصة',150]},
  'uv-printing':{panel:['Printed panel','لوحة مطبوعة',60],branded:['Branded object','قطعة تحمل الهوية',80],sign:['Signage','لافتة',95]},
  decor:{desk:['Freestanding piece','قطعة قائمة',90],wall:['Wall piece','قطعة جدارية',140],event:['Event display','قطعة عرض للفعاليات',170],bespoke:['Bespoke piece','قطعة حسب الطلب',200]},
  gifts:{'gift-box':['Gift box','صندوق هدايا',50],keychain:['Keyring','ميدالية مفاتيح',35],acrylic:['Acrylic plaque','لوحة أكريليك',60],'name-necklace':['Name necklace','قلادة باسمك',95],bespoke:['Bespoke gift','هدية حسب الطلب',100]}
};
const stocks={
  pla:['PLA filament','خيط PLA'],petg:['PETG filament','خيط PETG'],resin:['Resin','راتنج'],
  coated:uvStocks.coated,ceramic:uvStocks.ceramic,polymer:uvStocks.polymer,film:uvStocks.film,
  acrylic:['Acrylic','أكريليك'],wood:['Wood','خشب'],metal:['Metal','معدن'],glass:['Glass','زجاج'],
  board:['Wrapped rigid board','كرتون مقوّى مغلّف'],steel:['Stainless steel','فولاذ مقاوم للصدأ'],sterling:['Sterling silver 925','فضة إسترلينية ٩٢٥'],
  other:['Other material','خامة أخرى'],review:['Material to confirm','الخامة بانتظار التأكيد']
};
const surfaces={
  raw:['As printed','كما خرج من الطابعة'],sanded:['Sanded','مصنفر'],painted:['Painted','مطلي'],natural:['Natural','طبيعي'],
  polished:['Polished','لامع مصقول'],satin:['Satin','ساتان مطفأ'],matte:['Matte UV','طباعة UV مطفأة'],gloss:['Gloss UV','طباعة UV لامعة'],
  raised:['Raised clear varnish','ورنيش شفاف بارز'],foil:['Gold foil','رقائق ذهبية'],engraved:['Engraving','حفر'],
  other:['Other finish','تشطيب آخر'],review:['Finish to confirm','التشطيب بانتظار التأكيد']
};
const stockRates={
  '3d-printing':{pla:22,petg:30,resin:48,other:35,review:35},'uv-printing':{acrylic:16,wood:22,metal:28,glass:25,coated:28,ceramic:24,polymer:18,film:12,other:20,review:20},
  decor:{wood:65,acrylic:48,metal:90,other:70,review:70},gifts:{board:18,wood:34,metal:25,acrylic:20,steel:45,sterling:100,other:30,review:50}
};
const finishRates={
  '3d-printing':{raw:0,sanded:8,painted:18,other:12,review:12},'uv-printing':{matte:6,gloss:10,raised:16,other:12,review:12},
  decor:{natural:0,painted:18,polished:25,other:20,review:20},gifts:{matte:5,gloss:8,foil:14,engraved:12,polished:10,satin:14,other:12,review:12}
};
const giftStock={'gift-box':['board','wood'],keychain:['metal','acrylic'],acrylic:['acrylic'],'name-necklace':['steel','sterling'],bespoke:['wood','acrylic','metal','board','other']};
export const giftFinishes=pick(surfaces,['matte','gloss','foil','engraved']);
export const necklaceFinishes=chainSurfaces;
export const metalColours=chainMetals;
export const giftColours={ivory:['Ivory','عاجي'],rose:['Rose','وردي'],sage:['Sage','أخضر مريمي']};
export const giftInks={dark:['Midnight','داكن'],gold:['Gold','ذهبي'],white:['White','أبيض']};
export const letteringSizes={small:['Small','صغير'],medium:['Medium','متوسط'],large:['Large','كبير']};
export const placements={top:['Top','الأعلى'],center:['Centre','الوسط'],bottom:['Bottom','الأسفل']};
const previewColours={terracotta:['Terracotta','طيني'],ivory:['Ivory','عاجي'],graphite:['Graphite','رمادي غرافيتي'],blue:['Cobalt','أزرق كوبالت'],sage:['Sage','أخضر مريمي']};
const measures=(values,en,ar)=>Object.fromEntries(values.map(n=>[String(n),[n+' '+en,n.toLocaleString('ar-QA-u-nu-arab')+' '+ar]]));
export const chainLengths=measures([40,45,50],'cm','سم'), pendantSizes=measures([25,32,40],'mm','مم');

function pick(source,keys) {return Object.fromEntries(keys.map(k=>[k,source[k].slice(0,2)]));}
export function giftMaterials(item) {return pick(stocks,Object.hasOwn(giftStock,item)?giftStock[item]:giftStock.bespoke);}
export const productionDefinitions={
  '3d-printing':{title:['Quote your 3D print','اطلب عرضاً للطباعة ثلاثية الأبعاد'],heading:['3D print specification','مواصفات الطباعة ثلاثية الأبعاد'],intro:['Share your model or describe the part, then choose the material and surface finish.','أرفق النموذج أو صِف القطعة ثم اختر خامتها وتشطيب سطحها.']},
  'uv-printing':{title:['Quote your UV print','اطلب عرضاً لطباعة UV'],heading:['UV print specification','مواصفات طباعة UV'],intro:['Tell us what you want to print, where the artwork goes and how the surface should look.','حدّد القطعة التي تريد الطباعة عليها وموضع التصميم وشكل السطح النهائي.']},
  decor:{title:['Quote your decorative piece','اطلب عرضاً لقطعتك الديكورية'],heading:['Decorative piece specification','مواصفات القطعة الديكورية'],intro:['Describe the space and the piece, then choose the material, finish and number to make.','صِف المكان والقطعة، ثم اختر الخامة والتشطيب وحدّد عدد القطع.']},
  gifts:{title:['Quote your custom design','اطلب عرضاً لتصميمك الخاص'],heading:['Gift and jewellery specification','مواصفات الهدية والمجوهرات'],intro:['Review your personalisation, material and finish before sending your enquiry.','راجع تفاصيل التخصيص والخامة والتشطيب قبل إرسال استفسارك.']}
};
export const isProduction=id=>typeof id==='string' && Object.hasOwn(productionDefinitions,id);
const choice=(label,options,optional=false)=>({type:'select',label,options,optional});
const textField=(label,max=240,optional=true)=>({type:'text',label,max,optional});

export function productionFields(id,values={},customOptions=undefined) {
  const item=values.item,necklace=id==='gifts'&&item==='name-necklace';
  let materials=pick(stocks,Object.keys(stockRates[id])), finishes=pick(surfaces,Object.keys(finishRates[id]));
  if (id==='gifts') {
    materials={...giftMaterials(item),review:stocks.review};
    finishes=necklace?necklaceFinishes:giftFinishes;
  }
  const f={item:choice(id==='gifts'?['Gift or jewellery piece','الهدية أو قطعة المجوهرات']:['Item to produce','القطعة المطلوب إنتاجها'],pick(jobs[id],Object.keys(jobs[id])))};
  if (necklace) f.inscription=textField(['Name on the pendant','الاسم على التعليقة'],60,false);
  if (id==='gifts' && !necklace && item!=='bespoke') f.message=textField(['Printed text','النص المراد طباعته'],160);
  f.designNote=textField(['Design description','وصف التصميم'],1200);
  if (id!=='gifts'||item==='bespoke') {
    f.designNote.hint=['Describe the design or attach a model, drawing or artwork.','صِف التصميم أو أرفق نموذجاً أو رسماً أو ملف التصميم.'];
  }
  f.quantity={type:'count',label:['Quantity','الكمية'],min:1,max:100000};
  f.material=choice(necklace?['Base metal','المعدن الأساسي']:['Material','الخامة'],materials);
  if (values.material==='other') f.materialNote=textField(['Requested material','الخامة المطلوبة'],100,false);
  f.finish=choice(['Finish','التشطيب'],finishes);
  if (values.finish==='other') f.finishNote=textField(['Requested finish','التشطيب المطلوب'],200,false);
  if (necklace) {
    const choices=necklaceChoicesFor(customOptions);
    f.latinFont=choice(necklaceChoiceLabels.latinFont,choices.latinFont,true);
    f.arabicFont=choice(necklaceChoiceLabels.arabicFont,choices.arabicFont,true);
    const rows=availableChainCombinations(customOptions,values.chainStyle);
    const styles=Object.fromEntries(Object.entries(choices.chainStyle).filter(([code])=>availableChainCombinations(customOptions,code)?.length!==0));
    f.chainStyle=choice(necklaceChoiceLabels.chainStyle,styles,true);
    const atLength=rows?.filter(row=>row.length===String(values.chainLength));
    f.metalColour=choice(['Metal colour','لون المعدن'],rows?pick(metalColours,[...new Set(atLength.map(row=>row.metal))]):metalColours);
    f.chainLength=choice(['Necklace length','طول القلادة'],rows?Object.fromEntries(rows.map(row=>[row.length,chainLengthLabels(row.length)])):chainLengths);
    if(rows)f.finish.options=pick(necklaceFinishes,[...new Set(atLength.filter(row=>row.metal===values.metalColour).map(row=>row.finish))]);
    f.pendantSize=choice(['Pendant size','مقاس التعليقة'],pendantSizes);
    f.neckCircumference={type:'measurement',label:['Neck measurement (cm)','محيط الرقبة (سم)'],optional:true};
  } else if (id==='gifts' && item!=='bespoke') {
    f.colour=choice(['Product colour','لون القطعة'],giftColours,true);
    if (values.message && ['matte','gloss'].includes(values.finish)) f.ink=choice(['Ink colour','لون الحبر'],giftInks,true);
    if (values.message) f.textSize=choice(['Text size','حجم النص'],letteringSizes,true);
    if (values.message||values.designFile) f.placement=choice(['Artwork placement','موضع التصميم'],placements,true);
  } else {
    f.dimensions=textField(id==='uv-printing'?['Print area or dimensions','مساحة الطباعة أو أبعادها']:['Requested dimensions (mm)','الأبعاد المطلوبة (مم)'],100);
    if (id==='uv-printing') f.placementNote=textField(['Artwork placement','موضع التصميم'],160);
    if (id==='3d-printing') f.previewColour=choice(['Preview colour','لون المعاينة'],previewColours,true);
  }
  return f;
}

export function attachmentName(value) {
  return typeof value==='string'?value.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,200):'';
}
export function productionOrigin(id,kind,item) {
  return kind==='service' || (id==='uv-printing'&&kind==='uv') || (id==='3d-printing'&&kind==='print') ||
    (id==='gifts' && (kind==='jewellery'&&item==='name-necklace'||kind==='gift'&&['gift-box','keychain','acrylic'].includes(item)));
}
function mapPrintOption(value,options,aliases={}) {
  const input=String(value||'').trim().toLowerCase();
  if (!input) return 'review';
  if (Object.hasOwn(aliases,input)) return aliases[input];
  return Object.keys(options).find(code=>code===input||options[code].some(v=>String(v).toLowerCase()===input))||'other';
}

// Map saved studio choices to stable codes. Free-form print requests keep their original wording.
export function productionSeed(id,d={}) {
  if (!d || !isProduction(id)) return {};
  if(id==='uv-printing'&&d.kind==='uv'&&d.uvPlan){
    const plan=d.uvPlan;return {item:shopItems[plan.sku].item,quantity:d.quantity,material:plan.material,finish:plan.finish,uvPlan:plan};
  }
  if (id==='3d-printing' && d.kind==='print') {
    const fields=productionFields(id);
    const material=mapPrintOption(d.material,fields.material.options), finish=mapPrintOption(d.finish,fields.finish.options,
      {matte:'other','as-printed':'raw','as printed':'raw',sanding:'sanded',paint:'painted'});
    return {quantity:d.quantity,material,finish,materialNote:material==='other'?d.material:'',finishNote:finish==='other'?d.finish:'',
      dimensions:d.dimensions,previewColour:d.colourCode,item:d.itemCode,designNote:d.designNote,...(d.printPlan?{printPlan:d.printPlan}:{})};
  }
  if (id==='gifts' && (d.kind==='gift'||d.kind==='jewellery')) {
    const result={item:d.productCode,quantity:d.quantity,material:d.materialCode||'review',finish:d.finishCode};
    if (d.kind==='jewellery') return {...result,inscription:d.inscription,metalColour:d.metalCode,chainLength:d.chainLengthCode,
      pendantSize:d.pendantSizeCode,neckCircumference:d.neckCircumferenceCode,
      ...(d.latinFontCode?{latinFont:d.latinFontCode}:{}),...(d.arabicFontCode?{arabicFont:d.arabicFontCode}:{}),...(d.chainStyleCode?{chainStyle:d.chainStyleCode}:{})};
    return {...result,message:d.message,colour:d.colourCode,ink:d.inkCode,textSize:d.textSizeCode,placement:d.placementCode};
  }
  if (d.kind==='service'&&d.serviceCode===id) return {quantity:d.quantity,designNote:d.goals,item:d.itemCode,material:d.materialCode,finish:d.finishCode};
  return {};
}

export function productionItems(brief) {
  const {service:id,scope:s}=brief,quantity=s.quantity;
  const [en,ar,setup]=jobs[id][s.item];
  const line=(quantity,price,en,ar)=>({quantity,price,labels:{en,ar}});
  const material=stocks[s.material],finish=surfaces[s.finish];
  if(id==='uv-printing'&&s.uvPlan){
    const p=shopItems[s.uvPlan.sku];
    return [line(1,p.setup,p.name[0]+' · design setup',p.name[1]+' · تجهيز التصميم'),line(quantity,unitPrice(s.uvPlan.sku,s.uvPlan),p.name[0]+' · printed piece',p.name[1]+' · القطعة المطبوعة')];
  }
  if (id==='3d-printing' && s.printPlan) return printCostLines(s,setup,stockRates[id][s.material],finishRates[id][s.finish]);
  const items=[line(1,setup,en+' design setup','تجهيز تصميم '+ar),
    line(quantity,stockRates[id][s.material],['other','review'].includes(s.material)?'Material allowance':'Material · '+material[0],
       ['other','review'].includes(s.material)?'مبلغ تقديري للخامة':'الخامة · '+material[1]),
    line(quantity,finishRates[id][s.finish],['other','review'].includes(s.finish)?'Finishing allowance':'Finish · '+finish[0],
       ['other','review'].includes(s.finish)?'مبلغ تقديري للتشطيب':'التشطيب · '+finish[1])];
  if (id==='gifts' && s.item==='name-necklace') {
    const rows=availableChainCombinations(brief.necklaceProduct?.necklaceOptions,s.chainStyle);
    if(rows){
      if(!selectedChainCombination(s,brief.necklaceProduct.necklaceOptions))return [];
      items.pop(); // The combination already includes its surface finish.
    }else if(!Object.hasOwn(chainLengths,s.chainLength))return [];
    else if (s.chainLength!=='40') items.push(line(quantity,s.chainLength==='50'?8:4,'Chain · '+chainLengths[s.chainLength][0],'السلسلة · '+chainLengths[s.chainLength][1]));
    if (s.pendantSize!=='25') items.push(line(quantity,s.pendantSize==='40'?12:6,'Pendant · '+pendantSizes[s.pendantSize][0],'التعليقة · '+pendantSizes[s.pendantSize][1]));
    const product=brief.necklaceProduct;
    if(product) {
      items[0].price=product.setup;
      const adjustment=Math.round(product.unit*100)-Math.round(shopItems['name-necklace'].unit*100);
      if(adjustment) {
        const base=items.slice(1).reduce((sum,item)=>sum+Math.round(item.price*100),adjustment);
        items.splice(1,items.length-1,line(quantity,Math.max(0,base)/100,'Personalised necklace · base piece','القلادة المخصّصة · سعر القطعة الأساسية'));
      }
      for(const fee of necklaceFees(s,product.necklaceRatesMinor,product.necklaceOptions)) items.push({quantity,price:fee.minor/100,labels:fee.labels});
    }
  }
  return items;
}
