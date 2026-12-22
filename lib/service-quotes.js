export * from './shop-urls.js';
export {artworkPixels as uvImagePixels,artworkMatches as uvImageMatches} from './uv-file.js';
export {uvSourcePath,uvZip,uvUnpack,uvSourceBytes} from './uv-assets.js';
export {qrSymbol as uvQrSymbol} from '../experience/print-qr-art.js';
export * from './shop-catalogue.js';
export * from './catalogue-print.js';
export * from './print-home.js';
export * from './print-media.js';
export * from './shop-availability.js';
export * from './shop-promotions.js';
import {offerLine} from './shop-promotions.js';
import {readGiftBox,giftBoxRows} from './gift-box.js';
export {giftProductDimensions} from './gift-product-dimensions.js';
export {splitBoxCount,splitBoxAt,boxSizeCounts,parcelPlan,readGiftSplit,giftSplitFits,suggestGiftSplit,transferGiftPart,setGiftParcelLayout,updateGiftSplitCard,giftParcelDetails,personaliseGiftParcel,refitPersonalParcels,splitForRecipients} from './gift-box-split.js';
export {fitGiftBox,nextGiftBox,giftBoxSizes,giftBoxDimensionsLabel} from './gift-box-fit.js';
export {giftPackingPlan,giftPackingLayout,remapGiftPacking,moveGiftPiece} from './gift-packing.js';
export {giftBoxPackaging,giftBoxMessageLimit,giftRecipientLimit,giftBoxPrice,packagingBreakdown} from './gift-box.js';
import {readBag,bagRows,shopQuoteItems} from './shop-bag.js';
import {catalogueSnapshot} from './shop-product.js';
export {catalogueSnapshot};
export {shopQuoteItems,giftBoxEstimate,shopBagLimit,shopLineRates,shopListingSample,shopSetupCharges,shopArtworkDigest,shopAttachment,shopService,shopLineBrief,decorDefaults,decorFormats,decorColours,decorRows} from './shop-bag.js';
export const normalizeBag=input=>readBag(input,validateScope);
export const shopRows=(lines,locale)=>bagRows(lines,locale,summaryRows);
import { shopDefinition, shopItems, validUV, uvArea, uvSpecRows } from './shop-catalogue.js';
export { printStages, tracksProduction } from './print-jobs.js';
export { printGaps, planPlate, platePositions, fitScale, compareBases } from './print-layout.js';
export { qrUrl, qrScanKey } from './print-qr.js';
import { qatarDate } from './tide-catalogue.js';
import { normalizePrintPlan, printMetrics, printRows } from './print-plan.js';
export { defaultShape, validShape, restorePrintShape, printShapes, printSurfaces, printUnits, unitMM, printAxes, printSupports, printProfiles, printLimits, printMetrics } from './print-plan.js';
export { printFace } from './print-faces.js';
export { faceLayout, placementFrame, hasEditableLogo } from './print-logo.js';

import { productionDefinitions, isProduction, productionFields, productionOrigin, productionItems, productionSeed, attachmentName } from './production-quotes.js';
import { necklaceFees } from './necklace-pricing.js';
import {availableChainCombinations,selectedChainCombination,chainCombinationLength} from './necklace-combinations.js';
export {chainStockKey,chainStockFor,chainStockLimit,chainCombinationLimit,chainCombinationLength,availableChainCombinations,selectedChainCombination,chainLengthLabels,usesChainCombinations,standardChainLengths} from './necklace-combinations.js';
export { necklaceChoices, necklaceChoiceLabels, necklaceChoicesFor } from './necklace-pricing.js';
export { necklaceFees };
export {chainMovementNames} from './necklace-combinations.js';
export {selectedNecklaceProduct,normalizeNecklaceOptions} from './necklace-custom.js';
export { latinFonts, arabicFonts, chainStyles, necklaceDefaults, necklaceFontFamily, registerNecklaceFonts } from './necklace-options.js';
export { giftMaterials, giftFinishes, necklaceFinishes, metalColours, giftColours, giftInks, letteringSizes, placements } from './production-quotes.js';
export { qatarDate, isProduction, productionSeed, attachmentName };

const languages = {en:['English','الإنجليزية'],ar:['Arabic','العربية'],both:['English and Arabic','العربية والإنجليزية']};
const count = (label,min=1,hint) => ({type:'count',label,min,max:100000,hint});
const select = (label,options,hint) => ({type:'select',label,options,hint});
const multi = (label,options,hint) => ({type:'multi',label,options,hint});
const date = label => ({type:'date',label,optional:true});

export const definitions = {
  ...productionDefinitions, storefront:shopDefinition,
  websites:{
    title:['Plan your website','خطّط لموقعك'],
    heading:['Website brief','تفاصيل الموقع'],
    intro:['Tell us how many pages you need, which languages you’ll publish in and how visitors should book.','حدّد عدد صفحات موقعك ولغاته وكيف تودّ أن يحجز الزوّار من خلاله.'],
    projects:{'courtyard-house':['Courtyard House','بيت الفناء']},
    fields:{
      pageCount:count(['Number of pages','عدد الصفحات'],1,['Count each page once. A page in two languages still counts as one.','احسب كل صفحة مرة واحدة، حتى لو كانت متاحة باللغتين.']),
      siteLanguages:select(['Website languages','لغات الموقع'],languages),
      bookingNeeds:select(['How should visitors book?','كيف تودّ أن يحجز الزوّار؟'],{
        none:['No booking needed','لا أحتاج إلى حجز'],
        request:['Booking request form','نموذج طلب حجز'],
        calendar:['Live booking calendar','تقويم للحجز المباشر']
      },['Your team confirms requests. A live calendar lets visitors book an available time.','يؤكّد فريقك طلبات الحجز. أمّا التقويم فيتيح للزوّار حجز موعد متاح مباشرة.']),
      launchDate:{type:'date',label:['Target website launch date','التاريخ المستهدف لإطلاق الموقع']}
    }
  },
  seo:{
    title:['Plan your SEO work','خطّط لتحسين ظهور موقعك في البحث'],
    heading:['SEO brief','تفاصيل تحسين محركات البحث'],
    intro:['Choose the focus of the audit and how many pages you want us to optimise.','حدّد محور تدقيق الموقع وعدد الصفحات التي ترغب في تحسينها.'],
    projects:{'sidra-bakehouse':['Sidra Bakehouse','مخبز سدرة'],'frame-workshops':['Frame Workshops','ورشة الصورة']},
    fields:{
      seoFocus:select(['Audit focus','محور التدقيق'],{local:['Local search','البحث المحلي'],technical:['Technical SEO','الجوانب التقنية'],content:['Content and search intent','المحتوى وهدف البحث']}),
      pageCount:count(['Pages to optimise','عدد الصفحات المطلوب تحسينها']),
      contentLanguages:select(['Page languages','لغات الصفحات'],languages),
      websiteUrl:{type:'url',label:['Website address','رابط الموقع'],optional:true},
      targetDate:date(['Preferred start date','تاريخ البدء المفضّل'])
    }
  },
  social:{
    title:['Plan your social campaign','خطّط لحملتك على منصات التواصل'],
    heading:['Social media brief','تفاصيل حملة التواصل الاجتماعي'],
    intro:['Choose your channels, posting volume and how long the campaign will run.','اختر المنصات وعدد المنشورات ومدّة الحملة.'],
    projects:{'after-hours-coffee':['After Hours Coffee','قهوة بعد الغروب'],'lantern-market':['Lantern Market','سوق الفوانيس']},
    fields:{
      platforms:multi(['Social channels','منصات التواصل'],{instagram:['Instagram','إنستغرام'],tiktok:['TikTok','تيك توك'],linkedin:['LinkedIn','لينكدإن'],facebook:['Facebook','فيسبوك']}),
      postsPerMonth:count(['Posts per month','عدد المنشورات شهرياً'],1,['Total across the selected channels.','المجموع عبر جميع المنصات المختارة.']),
      campaignMonths:count(['Campaign length in months','مدّة الحملة بالأشهر']),
      contentLanguages:select(['Post languages','لغات المنشورات'],languages),
      targetDate:date(['Preferred first post date','تاريخ أول منشور المفضّل'])
    }
  },
  software:{
    title:['Scope your software project','حدّد نطاق مشروعك البرمجي'],
    heading:['Software brief','تفاصيل المشروع البرمجي'],
    intro:['Describe the application, the workflows it should support and the systems it needs to connect.','حدّد نوع التطبيق ومسارات العمل التي سيدعمها والأنظمة التي سيتصل بها.'],
    projects:{'print-room':['The Print Room','غرفة الطباعة'],'kit-library':['Kit Library','مكتبة المعدّات']},
    fields:{
      appType:select(['Application type','نوع التطبيق'],{portal:['Customer portal','بوابة للعملاء'],dashboard:['Reporting dashboard','لوحة تقارير'],internal:['Internal operations tool','أداة للعمليات الداخلية']}),
      workflowCount:count(['Workflows to build','عدد مسارات العمل'],1,['For example, booking, review or order fulfilment.','مثل الحجز أو المراجعة أو تنفيذ الطلبات.']),
      integrationCount:count(['External system integrations','عدد الأنظمة الخارجية للربط'],0,['Enter zero for a standalone application.','أدخل صفراً إذا كان التطبيق مستقلاً.']),
      targetDate:date(['Target release date','تاريخ إطلاق التطبيق المستهدف'])
    }
  },
  ai:{
    title:['Define your AI solution','حدّد احتياجات حلّ الذكاء الاصطناعي'],
    heading:['AI solution brief','تفاصيل حلّ الذكاء الاصطناعي'],
    intro:['Tell us what the system should do, which information it can use and which tools it should connect to.','حدّد مهمة النظام ومصادر المعلومات التي سيستخدمها والأدوات التي سيتصل بها.'],
    projects:{'bilingual-desk':['The Bilingual Desk','مكتب الاستفسارات'],'catalogue-studio':['Catalogue Studio','استوديو الكتالوج']},
    fields:{
      useCase:select(['Primary use case','الاستخدام الرئيسي'],{assistant:['Enquiry assistant','مساعد للاستفسارات'],documents:['Document search','البحث في المستندات'],automation:['Workflow automation','أتمتة مسار عمل']}),
      sourceCount:count(['Knowledge sources','عدد مصادر المعرفة'],0,['Count each collection, such as a help centre or a document library.','احسب كل مجموعة مرة واحدة، مثل مركز مساعدة أو مكتبة مستندات.']),
      toolCount:count(['Connected tools','عدد الأدوات المتصلة'],0,['For example, a booking system or a CRM.','مثل نظام للحجز أو لإدارة علاقات العملاء.']),
      workingLanguages:select(['Operating languages','لغات التشغيل'],languages),
      targetDate:date(['Target pilot date','تاريخ التشغيل التجريبي المستهدف'])
    }
  },
  video:{
    title:['Plan your video production','خطّط لإنتاج الفيديو'],
    heading:['Video production brief','تفاصيل إنتاج الفيديو'],
    intro:['Choose a production style, the finished runtime and the versions your audience needs.','اختر أسلوب الإنتاج ومدّة الفيديو النهائية ونُسخ العرض المناسبة لجمهورك.'],
    projects:{'first-light':['First Light','مع أول ضوء'],'amber-hour':['Amber Hour','ساعة الكهرمان']},
    fields:{
      productionStyle:select(['Production style','أسلوب الإنتاج'],{live:['On-location filming','تصوير ميداني'],motion:['Motion graphics','رسوم متحركة'],ai:['AI-assisted production','إنتاج بمساعدة الذكاء الاصطناعي']}),
      durationSeconds:count(['Finished runtime in seconds','مدّة الفيديو النهائية بالثواني']),
      formats:multi(['Delivery formats','صيغ التسليم'],{landscape:['Landscape (16:9)','أفقي (16:9)'],portrait:['Portrait (9:16)','عمودي (9:16)'],square:['Square (1:1)','مربّع (1:1)']},['The first format is included in the edit.','يشمل المونتاج صيغة عرض واحدة.']),
      captionLanguages:select(['Caption languages','لغات النصوص المصاحبة'],{none:['No captions','دون نصوص مصاحبة'],...languages}),
      targetDate:date(['Target delivery date','تاريخ التسليم المستهدف'])
    }
  }
};

export function hasService(service) {
  return typeof service==='string' && Object.hasOwn(definitions,service);
}

export function fieldsFor(service,values={},customOptions=undefined) {
  return isProduction(service)?productionFields(service,values||{},customOptions):definitions[service]?.fields||{};
}

function normalizedValue(field,raw,earliest) {
  if (raw==null || raw==='') return field.optional?'':null;
  if (field.type==='text') {
    if (typeof raw!=='string') return null;
    const clean=raw.trim();
    return clean.length<=field.max && (clean || field.optional) ? clean : null;
  }
  if (field.type==='measurement') {
    const digits=String(raw).trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0)).replace(/[٫،,]/g,'.');
    const n=Number(digits);
    return /^\d{1,3}(?:\.\d{1,2})?$/.test(digits) && n>=10 && n<=100 ? n : null;
  }
  if (field.type==='count') {
    if (typeof raw!=='string' && typeof raw!=='number') return null;
    const digits=String(raw).trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0));
    const value=Number(digits);
    return /^\d+$/.test(digits) && Number.isSafeInteger(value) && value>=field.min && value<=field.max ? value : null;
  }
  if (field.type==='select') return typeof raw==='string' && Object.hasOwn(field.options,raw) ? raw : null;
  if (field.type==='multi') {
    if (!Array.isArray(raw) || !raw.length || raw.some(v=>typeof v!=='string' || !Object.hasOwn(field.options,v))) return null;
    return Object.keys(field.options).filter(key=>raw.includes(key));
  }
  if (typeof raw!=='string') return null;
  if (field.type==='date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw<earliest) return null;
    const parsed=new Date(raw+'T00:00:00Z');
    return Number.isFinite(+parsed) && parsed.toISOString().slice(0,10)===raw ? raw : null;
  }
  if (field.type==='url') {
    const value=raw.trim();
    if (!value) return '';
    if (value.length>500 || /\s/.test(value)) return null;
    try {
      const url=new URL(/^[a-z][a-z\d+.-]*:/i.test(value)?value:'https://'+value);
      return ['http:','https:'].includes(url.protocol) && url.hostname.includes('.') && !url.username && !url.password && url.href.length<=500 ? url.href : null;
    } catch { return null; }
  }
  return null;
}

// A stored scope remains quotable after its requested date passes.
export function validateScope(service, input, earliest='',customOptions=undefined) {
  if (!hasService(service)) return {errors:{service:'choice'},scope:{}};
  if(service==='storefront'){
    const lines=normalizeBag(input?.lines);
    if(!lines)return {scope:{},errors:{lines:'configuration'}};
    if(!Object.hasOwn(input,'giftBox'))return {scope:{lines},errors:{}};
    const giftBox=readGiftBox(input.giftBox,lines);
    if(!giftBox||lines.some(l=>l.sku==='name-necklace'&&!l.spec?.inscription))return {scope:{},errors:{giftBox:'configuration'}};
    return {scope:{lines,giftBox},errors:{}};
  }
  const scope={},errors={};
  if (isProduction(service)) {
    const file=attachmentName(input?.designFile);
    if (file) scope.designFile=file;
  }
  const necklace=service==='gifts' && input?.item==='name-necklace';
  if(necklace && input.chainLength!=null)input={...input,chainLength:chainCombinationLength(input.chainLength)??input.chainLength};
  for (const [key,field] of Object.entries(fieldsFor(service,input,customOptions))) {
    const value=normalizedValue(field,input?.[key],earliest);
    if (value===null) errors[key]=field.type;
    else if (value!=='') scope[key]=value;
  }
  if(necklace && availableChainCombinations(customOptions,input.chainStyle)!==null && !selectedChainCombination(scope,customOptions) && !errors.chainLength && !errors.metalColour && !errors.finish)errors.chainLength='select';
  if (isProduction(service) && (service!=='gifts'||scope.item==='bespoke') && !scope.designNote && !scope.designFile && !(service==='uv-printing'&&input?.uvPlan)) errors.designNote='design';
  if(service==='uv-printing'&&input?.uvPlan!=null){
    const plan=validUV(input.uvPlan,scope.designFile||'');
    if(!plan||plan.material!==scope.material||plan.finish!==scope.finish||shopItems[plan.sku].item!==scope.item)errors.uvPlan='configuration';
    else{scope.uvPlan=plan;const area=uvArea(plan);scope.dimensions=area.w+' × '+area.h+' mm';}
  }
  if (service==='3d-printing' && input?.printPlan!=null) {
    const plan=normalizePrintPlan(input.printPlan,scope.material,scope.designFile);
    if (!plan) errors.printPlan='configuration';
    else {
      scope.printPlan=plan;
      scope.dimensions=printMetrics(plan,scope.material).dims.map(n=>Number(n.toFixed(3))).join(' × ');
    }
  }
  if (service==='social' && (scope.postsPerMonth*scope.campaignMonths>100000 || scope.platforms?.length*scope.campaignMonths>100000)) {
    errors.campaignMonths='volume';
  }
  return {errors,scope};
}

// Store only the selected service's fields. Quote amounts are created by the team.
/** @param {import('./necklace-custom.js').NecklaceOptions} [customOptions] */
export function intakeDesign(service, selection, locale, earliest, fileName='',customOptions=undefined) {
  if(service==='storefront'){
    const {scope,errors}=validateScope(service,selection?.quoteScope);
    const field=Object.keys(errors)[0];
    if(selection?.kind!=='shop'||selection.serviceCode!==service||field)return {error:locale==='ar'?'راجع القطع وتفاصيل التغليف.':'Check the items and packaging.',field:field||'lines'};
    return {design:{kind:'shop',serviceCode:service,quoteScope:scope}};
  }
  const production=isProduction(service);
  if (!hasService(service) || selection?.serviceCode!==service || !(production?productionOrigin(service,selection.kind,selection.quoteScope?.item):['portfolio','service'].includes(selection.kind)))
    return {error:'Choose the service for this brief.'};
  const input=production?{...selection.quoteScope,designFile:fileName}:selection.quoteScope;
  const {scope,errors}=validateScope(service,input,earliest,customOptions);
  const field=Object.keys(errors)[0];
  if (field) return {error:'Check the service brief.',field,reason:errors[field]};
  const design={kind:selection.kind,serviceCode:service,quoteScope:scope};
  if (production && selection.kind==='service' && typeof selection.targetDate==='string' && /^\d{4}-\d{2}-\d{2}$/.test(selection.targetDate)) design.targetDate=selection.targetDate;
  if (design.kind==='portfolio') {
    const projects=definitions[service].projects;
    if (typeof selection.referenceCode!=='string' || !Object.hasOwn(projects,selection.referenceCode))
      return {error:'This portfolio reference belongs to a different service.'};
    design.referenceCode=selection.referenceCode;
    design.reference=projects[selection.referenceCode][locale==='ar'?1:0];
  } else {
    const editorKeys=production?['scope','timeline','timelineCode']:['scope','goals','timeline','timelineCode'];
    for (const key of editorKeys) {
      if (typeof selection[key]==='string' && selection[key]) design[key]=selection[key].slice(0,key==='goals'?5000:400);
    }
    if (Array.isArray(selection.scopeCode)) design.scopeCode=[...new Set(selection.scopeCode.filter(n=>Number.isInteger(n)&&n>=0&&n<3))];
  }
  return {design};
}

export function savedBrief(service,storedDesign,fileName='') {
  if (!hasService(service)) return null;
  let design;
  try {design=JSON.parse(storedDesign);} catch {return null;}
  if (!design) return null;
  if(service==='storefront'){
    const {scope,errors}=validateScope(service,design.quoteScope);
    if(design.quoteScope?.setupPricing==='per-design')scope.setupPricing='per-design';
    // Only the saved server-side brief has a promotion. Intake ignores customer-authored pricing.
    if(design.quoteScope?.promotion)scope.promotion=design.quoteScope.promotion;
    return design.kind==='shop'&&!Object.keys(errors).length?{service,scope}:null;
  }
  let input=design.quoteScope;
  if (isProduction(service)) {
    if (design.serviceCode && design.serviceCode!==service) return null;
    if (!input && ['print','gift','jewellery'].includes(design.kind)) input=productionSeed(service,design);
    if (!input || !productionOrigin(service,design.kind,input.item)) return null;
    input={...input,designFile:fileName||input.designFile};
  } else if (!input || design.serviceCode!==service || !['portfolio','service'].includes(design.kind)) return null;
  const necklace=service==='gifts' && input?.item==='name-necklace' && design.necklaceProduct;
  const product=necklace?catalogueSnapshot(necklace,'name-necklace'):null;
  if(necklace && !product)return null;
  const {scope,errors}=validateScope(service,input,'',product?.necklaceOptions);
  if (Object.keys(errors).length) return null;
  const brief={service,scope,...(product?{necklaceProduct:product}:{})};
  if (design.kind==='portfolio') {
    if (!Object.hasOwn(definitions[service].projects,design.referenceCode)) return null;
    brief.project=design.referenceCode;
  }
  return brief;
}

function line(quantity,price,en,ar) {
  return {quantity,price,labels:{en,ar}};
}

export function suggestedQuote(brief) {
  if (!brief) return null;
  if(brief.service==='storefront'){
    const items=shopQuoteItems(brief.scope.lines,brief.scope.giftBox,brief.scope.setupPricing==='per-design');
    if(brief.scope.promotion)items.push(offerLine(brief.scope.promotion));
    return {brief,items};
  }
  if (isProduction(brief.service)) return {brief,items:productionItems(brief)};
  const s=brief.scope,items=[];
  switch (brief.service) {
    case 'websites': {
      items.push(line(1,1200,'Website setup','إعداد الموقع'),line(s.pageCount,300,'Page design and build','تصميم الصفحة وتطويرها'));
      if (s.siteLanguages==='both') items.push(line(s.pageCount,100,'Second-language page adaptation','تهيئة الصفحة باللغة الثانية'));
      if (s.bookingNeeds==='request') items.push(line(1,450,'Booking request form','نموذج طلب حجز'));
      if (s.bookingNeeds==='calendar') items.push(line(1,1200,'Availability calendar and online booking','تقويم المواعيد والحجز عبر الموقع'));
      break;
    }
    case 'seo': {
      const audits={local:line(1,650,'Local search audit','تدقيق الظهور في البحث المحلي'),technical:line(1,950,'Technical website audit','تدقيق الجوانب التقنية للموقع'),content:line(1,750,'Content and search intent audit','تدقيق المحتوى وهدف البحث')};
      items.push(audits[s.seoFocus],line(s.pageCount,90,'On-page optimisation','تحسين الصفحات لمحركات البحث'));
      if (s.contentLanguages==='both') items.push(line(s.pageCount,35,'Second-language page optimisation','تحسين الصفحات باللغة الثانية'));
      break;
    }
    case 'social': {
      const posts=s.postsPerMonth*s.campaignMonths;
      items.push(line(s.platforms.length*s.campaignMonths,300,'Channel management per channel per month','إدارة كل منصة لمدة شهر'),line(posts,110,'Post design and copy','تصميم المنشور وكتابة نصه'));
      if (s.contentLanguages==='both') items.push(line(posts,25,'Second-language post copy','كتابة نص المنشور باللغة الثانية'));
      break;
    }
    case 'software': {
      const apps={portal:line(1,3000,'Customer portal setup','إعداد بوابة العملاء'),dashboard:line(1,2300,'Reporting dashboard setup','إعداد لوحة التقارير'),internal:line(1,2600,'Internal application setup','إعداد تطبيق العمليات الداخلية')};
      items.push(apps[s.appType],line(s.workflowCount,650,'Workflow implementation','تطوير مسار عمل'));
      if (s.integrationCount) items.push(line(s.integrationCount,800,'External system integration','ربط نظام خارجي'));
      break;
    }
    case 'ai': {
      const setups={assistant:line(1,1800,'Enquiry assistant setup','إعداد مساعد الاستفسارات'),documents:line(1,2400,'Document search setup','إعداد البحث في المستندات'),automation:line(1,2100,'AI workflow setup','إعداد مسار العمل بالذكاء الاصطناعي')};
      items.push(setups[s.useCase]);
      if (s.sourceCount) items.push(line(s.sourceCount,180,'Knowledge source preparation','تهيئة مصدر معرفة'));
      if (s.toolCount) items.push(line(s.toolCount,550,'Tool connection','ربط أداة'));
      if (s.workingLanguages==='both') items.push(line(1,450,'Bilingual evaluation','اختبار الأداء باللغتين'));
      break;
    }
    case 'video': {
      const setups={live:line(1,2200,'On-location production setup','تجهيز التصوير الميداني'),motion:line(1,1400,'Motion graphics setup','تجهيز الرسوم المتحركة'),ai:line(1,1100,'AI-assisted production setup','تجهيز الإنتاج بمساعدة الذكاء الاصطناعي')};
      items.push(setups[s.productionStyle],line(s.durationSeconds,20,'Editing per finished second','المونتاج لكل ثانية من الفيديو النهائي'));
      if (s.formats.length>1) items.push(line(s.formats.length-1,180,'Additional format version','إعداد صيغة عرض إضافية'));
      if (['en','both'].includes(s.captionLanguages)) items.push(line(s.durationSeconds,5,'English captions per second','نصوص مصاحبة بالإنجليزية لكل ثانية'));
      if (['ar','both'].includes(s.captionLanguages)) items.push(line(s.durationSeconds,5,'Arabic captions per second','نصوص مصاحبة بالعربية لكل ثانية'));
      break;
    }
  }
  return {brief,items};
}

export function summaryRows(brief,locale) {
  if (!brief || !hasService(brief.service)) return [];
  if(brief.service==='storefront')return [...(brief.scope.giftBox?giftBoxRows(brief.scope.giftBox,locale):[]),...shopRows(brief.scope.lines,locale)];
  const ar=locale==='ar',index=ar?1:0,tag=ar?'ar-QA-u-nu-arab':'en-GB';
  const definition=definitions[brief.service], rows=[];
  if (brief.project && Object.hasOwn(definition.projects,brief.project)) rows.push([ar?'المشروع المرجعي':'Portfolio reference',definition.projects[brief.project][index]]);
  for (const [key,field] of Object.entries(fieldsFor(brief.service,brief.scope,brief.necklaceProduct?.necklaceOptions))) {
    const value=brief.scope[key];
    if (value==null || value==='') continue;
    let label=value;
    if (field.type==='select') {
      if(!Object.hasOwn(field.options,value))continue;
      label=field.options[value][index];
    }
    else if (field.type==='multi') label=value.map(v=>field.options[v][index]).join(ar?'، ':', ');
    else if (field.type==='count'||field.type==='measurement') label=new Intl.NumberFormat(tag).format(value);
    else if (field.type==='date') label=new Intl.DateTimeFormat(tag,{calendar:'gregory',timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(value+'T00:00:00Z'));
    rows.push([field.label[index],label]);
  }
  if(brief.service==='gifts' && brief.scope.item==='name-necklace' && brief.necklaceProduct) {
    const money=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR'});
    for(const fee of necklaceFees(brief.scope,brief.necklaceProduct.necklaceRatesMinor,brief.necklaceProduct.necklaceOptions))
      rows.push([fee.labels[ar?'ar':'en']+(ar?' · لكل قلادة':' · per necklace'),money.format(fee.minor/100)]);
  }
  if(brief.service==='uv-printing'&&brief.scope.uvPlan)rows.push(...uvSpecRows(brief.scope.uvPlan,locale));
  if (brief.service==='3d-printing' && brief.scope.printPlan) rows.push(...printRows(brief.scope.printPlan,brief.scope.material,locale,brief.scope.quantity));
  if (isProduction(brief.service) && brief.scope.designFile) rows.push([ar?'ملف التصميم':'Design file',brief.scope.designFile]);
  return rows;
}
export {directRequestPayload} from './direct-request.js';
