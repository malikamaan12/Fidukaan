export * from './uv-layout.js';
import {shopProductCopy} from './shop-product-copy.js';
import {bundledCatalogueImage} from './catalogue-print.js';
import {uvOriginals,uvAttachmentName,uvRasterName,uvPixels,uvPercent,uvCustomInk,uvLayers,uvLayerBox,uvFitBox,uvLayerTypes,uvFonts} from './uv-layout.js';
export const shopGroups={qatar:['Qatar collection','مجموعة قطر'],corporate:['Corporate gifts','هدايا الشركات'],office:['Office supplies','مستلزمات المكتب'],packaging:['Custom packaging','تغليف مخصّص'],signage:['Signage & display','اللافتات والعرض'],awards:['Awards & trophies','الجوائز والكؤوس'],uv:['UV prints','طباعة UV'],fabric:['Fabric prints','طباعة الأقمشة'],gifts:['Custom gifts','هدايا مخصّصة'],jewellery:['Jewellery','مجوهرات'],print:['3D prints','مطبوعات ثلاثية الأبعاد'],decor:['Decor','ديكور']};
export const uvStocks={acrylic:['Clear acrylic','أكريليك شفاف'],glass:['Clear glass','زجاج شفاف'],wood:['Maple wood','خشب القيقب'],metal:['Brushed aluminium','ألمنيوم مصقول'],coated:['Coated metal','معدن مطلي'],ceramic:['Glazed ceramic','سيراميك مزجّج'],polymer:['Rigid polymer','بوليمر صلب'],film:['Clear transfer film','فيلم نقل شفاف']};
export const uvFinishes={matte:['Matte colour','ألوان مطفأة'],gloss:['Spot gloss','لمعان موضعي'],raised:['Raised texture','ملمس بارز']};
export const uvArt={tide:['Tidal lines','خطوط المدّ'],arches:['Courtyard arches','أقواس الفناء'],sun:['Desert sun','شمس الصحراء'],none:['Text only','نص فقط'],upload:['Uploaded artwork','التصميم المرفوع']};
export const uvWhite={under:['White underbase','طبقة بيضاء تحت الألوان'],art:['Under artwork only','تحت الرسم فقط'],text:['Under lettering only','تحت النص فقط'],off:['Let substrate show','إظهار الخامة من تحت الحبر']};
export const uvTargets={both:['All printed areas','كل المساحات المطبوعة'],art:['Artwork only','الرسم فقط'],text:['Lettering only','النص فقط']};
export const uvRelief={fine:['Fine','خفيف'],medium:['Medium','متوسط'],bold:['Pronounced','واضح']};
export const uvInks={ink:['Midnight','كحلي داكن'],white:['White','أبيض'],blue:['Cobalt','أزرق كوبالت'],coral:['Coral','مرجاني'],custom:['Custom colour','لون مخصّص']};
export const uvSides={front:['Front surface','السطح الأمامي'],reverse:['Behind clear surface','خلف السطح الشفاف']};
export const uvMethods={flat:['Direct flat print','طباعة مباشرة على سطح مستوٍ'],round:['Rotary wrap','طباعة دورانية محيطية'],transfer:['Transfer print','طباعة بالنقل']};
function uv(name,description,shape,size,materials,unit,setup,item='branded',art='tide'){
  return {group:'uv',name,description,shape,size,materials,unit,setup,item,art,method:shape==='cylinder'?'round':shape==='decal'?'transfer':'flat'};
}
function product(group,name,description,unit,setup,image,editor,code){return {group,name,description,unit,setup,image,editor,code};}
export const shopItems={
  'catalogue-print':{...product('print',['Custom catalogue item','قطعة كتالوج مخصّصة'],['Choose a design from the studio collection.','اختر تصميماً من مجموعة الاستوديو.'],50,0,'shop-media/desk-organiser.webp','#/shop/collection/print','catalogue-print'),listing:false},
  'acrylic-plaque':uv(['Studio plaque','لوحة الاستوديو'],['A freestanding plaque with a polished clear edge.','لوحة قائمة بحافة شفافة مصقولة.'],'plaque',[140,100],['acrylic','glass','wood'],26,60,'panel','arches'),
  'maple-coaster':uv(['Round coaster','قاعدة كوب دائرية'],['A circular print framed by the natural grain of the base.','طباعة دائرية يحيط بها عرق الخامة الطبيعي.'],'disc',[90,90],['wood','ceramic'],20,60),
  'metal-card':uv(['Metal calling card','بطاقة تعريف معدنية'],['A pocket-size card for a monogram, illustration or contact details.','بطاقة بحجم الجيب لحروف الاسم أو رسم أو بيانات التواصل.'],'card',[85,54],['metal','coated'],18,60,'branded','arches'),
  'travel-tumbler':uv(['Travel tumbler','كوب سفر'],['A straight-sided metal tumbler with a continuous wrap design.','كوب معدني مستقيم الجوانب لتصميم يلتف حوله.'],'cylinder',[70,150],['coated'],54,80),
  'glass-panel':uv(['Glass photo panel','لوحة صور زجاجية'],['A polished glass panel for photographs and illustrations.','لوحة زجاجية مصقولة للصور والرسوم.'],'glass',[150,100],['glass','acrylic'],36,60,'panel','sun'),
  'desk-sign':uv(['Desk sign','لافتة مكتب'],['A long-format name or wayfinding sign for a counter or reception.','لافتة مستطيلة للأسماء أو التوجيه على الطاولة أو في الاستقبال.'],'sign',[180,65],['wood','metal','acrylic'],38,95,'sign','arches'),
  'phone-case':uv(['Phone case','غطاء هاتف'],['A rigid sample case with a clear space around the camera opening.','غطاء صلب نموذجي مع مساحة خالية حول فتحة الكاميرا.'],'case',[76,150],['polymer'],28,60,'branded','sun'),
  'ceramic-tile':uv(['Ceramic art tile','بلاطة فنية خزفية'],['A square glazed tile for a small artwork or display.','بلاطة مزجّجة مربّعة لعرض رسم أو عمل فني صغير.'],'tile',[100,100],['ceramic'],27,60,'panel','arches'),
  'transfer-decal':uv(['Transfer decal','ملصق نقل'],['Personalised artwork on a carrier for a suitable hard surface.','تصميم مخصّص على فيلم ناقل لتطبيقه على سطح صلب مناسب.'],'decal',[90,65],['film'],12,65,'branded','sun'),
  'gift-box':product('gifts',['Gift box','صندوق هدايا'],['A rigid presentation box with a personalised lid.','صندوق صلب بغطاء قابل للتخصيص.'],23,50,'products/catalogue-gift-box.webp','#/builder/gift-box','gift-box'),
  'gift-keyring':product('gifts',['Personalised keyring','ميدالية مفاتيح مخصّصة'],['Add initials or a logo to the face of a round keyring.','أضف حرفاً أو شعاراً إلى وجه ميدالية دائرية.'],30,35,'products/catalogue-keychain.webp','#/builder/keychain','keychain'),
  'gift-award':product('gifts',['Acrylic award','درع أكريليك'],['A desk award with a message or a dedication.','درع مكتبي برسالة أو إهداء.'],25,60,'products/catalogue-acrylic.webp','#/builder/acrylic','acrylic'),
  'name-necklace':product('jewellery',['Name necklace','قلادة باسمك'],['Choose English or Arabic lettering and try different chain lengths.','اختر كتابة عربية أو إنجليزية وجرّب أطوال السلسلة.'],55,95,'products/name-necklace.webp','#/jewellery','name-necklace'),
  'desk-organiser':product('print',['Desk organiser','حامل أقلام'],['A fluted pen cup with an adjustable profile and wall thickness.','حامل أقلام مخدّد بأبعاد وسماكة جدار قابلة للتعديل.'],38,85,'shop-media/desk-organiser.webp','#/service/3d-printing/model/organiser','organiser'),
  'printed-nameplate':product('print',['Printed nameplate','لوحة اسم مطبوعة'],['A desk nameplate with raised or engraved lettering.','لوحة اسم مكتبية بحروف بارزة أو غائرة.'],29,85,'shop-media/printed-nameplate.webp','#/service/3d-printing/model/nameplate','nameplate'),
  'two-sided-tag':product('print',['Two-sided key tag','ميدالية بوجهين'],['Design each side with a name, logo or scannable QR code.','صمّم كل وجه باسم أو شعار أو رمز QR قابل للمسح.'],22,85,'shop-media/two-sided-tag.webp','#/service/3d-printing/model/keytag','keytag'),
  'desk-object':product('decor',['Sculptural desk piece','قطعة مكتبية منحوتة'],['A freestanding accent sized for a shelf or a desk.','قطعة ديكور قائمة تناسب الرف أو المكتب.'],65,90,'objects/decor.webp','#/contact/decor','desk'),
  'wall-piece':product('decor',['Wall piece','قطعة جدارية'],['A decorative wall piece sized to suit your space.','قطعة جدارية تُكيّف مع أبعاد المكان.'],90,140,'shop-media/wall-piece.webp','#/contact/decor','wall'),
  'event-display':product('decor',['Event display','قطعة عرض للفعاليات'],['A tabletop display for a launch or a celebration.','قطعة عرض للطاولة لحفل إطلاق أو مناسبة.'],75,170,'shop-media/event-display.webp','#/contact/decor','event')
};
// Keep the original designer templates for saved quotes, but stop seeding demo listings.
export const retiredStarterSkus=['acrylic-plaque','maple-coaster','metal-card','travel-tumbler','glass-panel','desk-sign','phone-case','ceramic-tile','transfer-decal','gift-keyring','gift-award','desk-organiser','printed-nameplate','two-sided-tag','desk-object','wall-piece','event-display'];
for(const sku of retiredStarterSkus)shopItems[sku].listing=false;
// Old catalogue revisions can contain the original template text after a price-only edit.
const originalDescriptions = new Map();
for (const [sku, item] of Object.entries(shopItems)) {
  originalDescriptions.set(sku, item.description);
  if(shopProductCopy[sku])item.description = shopProductCopy[sku].description;
}
export function currentShopDescription(sku, template, saved) {
  if (sku.toLowerCase() !== template) return saved;
  const original = originalDescriptions.get(template);
  return saved.map((value, index) => value === original[index] ? shopItems[template].description[index] : value);
}
export const isShopItem=k=>typeof k==='string'&&Object.hasOwn(shopItems,k);
export const isUV=k=>isShopItem(k)&&shopItems[k].group==='uv';
export const shopImage=k=>shopItems[k].image||'shop-media/'+k+'.webp';
export function shopCardDescription(product, language) {
  const i = language === 'ar' ? 1 : 0;
  const text = product.description[i];
  if(product.printDetails){
    if(product.sku==='falcon-wall-projection-lamp')return i?'مصباح جداري بطباعة ثلاثية الأبعاد يرسم ظلال أجنحة أو أفق الدوحة أو سعف النخيل أو هلال ونجوم.':'A 3D-printed lamp that projects wings, the Doha skyline, palm fronds or a crescent and stars.';
    const line=text.match(/^.*?[.!?؟。](?:\s|$)/u)?.[0].trim()||text;
    if(line.length<=145)return line;
    const phrase=line.split(/[,،;؛] /)[0];
    return phrase.length>=36&&phrase.length<145?phrase+'.':line.slice(0,135).replace(/\s+\S*$/,'')+'…';
  }
  const copy = shopProductCopy[product.template];
  return copy && product.sku.toLowerCase() === product.template && text === copy.description[i] ? copy.intro[i] : text;
}

// A named pairing takes priority, then use the same subcategory and price band.
export function suggestedPieces(product,pool,limit=3){
  const pairings={
    'falcon-wall-projection-lamp':['orbit-lattice-led-shell','alpine-glow-led-shell','doha-skyline-relief-frame'],
    'spiral-vase':['joyful-planter','orbit-lattice-led-shell','palm-catchall-tray'],
    'name-pencil-topper':['hoodie-name-pen-cup','cactus-pen-cup','chapter-desk-cup'],
    'cheese-phone-rest':['cookie-coaster','pebble-cable-organiser','cat-phone-stand'],
    'cookie-coaster':['cheese-phone-rest','palm-catchall-tray','modular-desk-trays'],
    'pebble-cable-organiser':['cheese-phone-rest','hoodie-name-pen-cup','modular-desk-trays'],
    'tyre-initial-keyring':['brake-disc-clock','turbo-card-holder','motorsport-shadow-frame']
  };
  const pair=Object.hasOwn(pairings,product.sku)?pairings[product.sku]:[];
  return pool.filter(p=>p.sku!==product.sku&&!p.comingSoon&&p.active!==false).map(p=>{
    const at=pair.indexOf(p.sku);
    const score=(at>=0?1000-at*100:0)+(p.subcategoryId&&p.subcategoryId===product.subcategoryId?80:0)+
      (p.categoryId===product.categoryId?30:0)+(p.featured?5:0)-Math.min(24,Math.abs((p.unit||0)-(product.unit||0))/8);
    return {p,score};
  }).sort((a,b)=>b.score-a.score||a.p.sku.localeCompare(b.p.sku)).slice(0,limit).map(r=>r.p);
}
const fourThreePhotos = new Set(['acrylic-plaque', 'maple-coaster', 'ceramic-tile']);
export function shopSamplePhoto(template, source, language = 'en') {
  if(bundledCatalogueImage(source))return {full:source,width:1000,height:1000,srcset:source.replace('.webp','-480.webp')+' 480w, '+source+' 1000w',alt:language==='ar'?'تصوّر توضيحي لمنتج مخصّص في بيئة منسّقة':'Illustrative custom product concept in a styled setting'};
  if(template==='catalogue-print')return null;
  if (!isShopItem(template) || source !== shopImage(template)) return null;
  const stem = 'shop-media/edition-01/' + template;
  const full = source + '?v=studio-01';
  return {
    full,
    width: 1440,
    height: fourThreePhotos.has(template) ? 1080 : 960,
    srcset: stem + '-480.webp 480w, ' + stem + '-880.webp 880w, ' + full + ' 1440w',
    alt: shopProductCopy[template].alt[language === 'ar' ? 1 : 0]
  };
}
export const uvDefaults=sku=>({version:1,sku,material:shopItems[sku].materials[0],finish:'matte',white:'under',target:'both',relief:'fine',side:'front',art:shopItems[sku].art,text:'',ink:'ink',scale:83,x:50,y:50,angle:0,textRow:'lower',textSize:12});
const own=(s,v)=>typeof v==='string'&&Object.hasOwn(s,v);
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
/** @typedef {{version:number,sku:string,material:string,finish:string,white:string,target:string,relief:string,side:string,art:string,text:string,ink:string,scale:number,x:number,y:number,angle:number,textRow:string,textSize:number,fileName?:string,pixels?:number[],inkHex?:string,window?:{w:number,h:number},layers?:any[],letterPose?:{x:number,y:number,angle:number,font:string}}} UVPlan */
/** @returns {UVPlan|null} */
export function validUV(plan,fileName=''){
  if(!plan||plan.version!==1||!isUV(plan.sku))return null;
  const p=shopItems[plan.sku],s={version:1,sku:plan.sku};
  if(!p.materials.includes(plan.material)||!own(uvFinishes,plan.finish)||!own(uvWhite,plan.white)||!own(uvSides,plan.side)||
     (plan.side==='reverse'&&!['acrylic','glass'].includes(plan.material))||!own(uvArt,plan.art)||!own(uvTargets,plan.target)||!own(uvRelief,plan.relief)||
     !own(uvInks,plan.ink)||!['upper','centre','lower'].includes(plan.textRow)||typeof plan.text!=='string'||plan.text.length>80||
     !integer(plan.scale,15,100)||!uvPercent(plan.x)||!uvPercent(plan.y)||!integer(plan.angle,-180,180)||!integer(plan.textSize,6,24))return null;
  const text=plan.text.trim();
  const layers=uvLayers(plan.layers===undefined?[]:plan.layers,uvInks);if(!layers)return null;
  const hasType=!!text||layers.some(l=>l.type==='text'),hasArt=plan.art!=='none'||layers.some(l=>l.type!=='text');
  if(!hasType&&!hasArt)return null;
  const extraPaint=layers.some(l=>l.coat&&(plan.target==='both'||(l.type==='text')===(plan.target==='text')));
  if(plan.finish!=='matte'&&!extraPaint&&!((text&&plan.target!=='art')||(plan.art!=='none'&&plan.target!=='text')))return null;
  if(plan.white==='text'&&!hasType||plan.white==='art'&&!hasArt)return null;
  if(layers.length)s.layers=layers;
  if(plan.letterPose!==undefined){
    const v=plan.letterPose;if(!v||!uvPercent(v.x)||!uvPercent(v.y)||!integer(v.angle,-180,180)||!own(uvFonts,v.font))return null;
    s.letterPose={x:v.x,y:v.y,angle:v.angle,font:v.font};
  }
  for(const k of ['material','finish','white','target','relief','side','art','ink','scale','x','y','angle','textRow','textSize'])s[k]=plan[k];
  s.text=text;
  if(s.ink==='custom'){if(!uvCustomInk(plan.inkHex))return null;s.inkHex=plan.inkHex.toUpperCase();}
  if(plan.window!==undefined){
    const max=uvArea(s.sku),win=plan.window;
    if(!win||!['w','h'].every(k=>Number.isFinite(win[k])&&win[k]>=1&&win[k]<=max[k]&&Math.abs(win[k]*10-Math.round(win[k]*10))<1e-7))return null;
    if(win.w!==max.w||win.h!==max.h)s.window={w:win.w,h:win.h};
  }
  if(s.art==='upload'){
    if(!uvRasterName(plan.fileName)||!uvPixels(plan.pixels))return null;
    s.fileName=plan.fileName;s.pixels=[...plan.pixels];
  }
  if(fileName!==uvAttachmentName(s)||uvOriginals(s).reduce((n,f)=>n+f.pixels[0]*f.pixels[1],0)>40000000)return null;
  return s;
}
export function uvArea(input){
  const sku=typeof input==='string'?input:input.sku;
  if(typeof input==='object'&&input.window)return {w:input.window.w,h:input.window.h};
  const p=shopItems[sku],[w,h]=p.size;
  if(p.shape==='cylinder')return {w:Math.round(Math.PI*w-10),h:105};
  if(p.shape==='disc')return {w:Math.floor(w*.675),h:Math.floor(h*.675)};
  return {w:w-8,h:p.shape==='case'?h-49:h-8};
}
export function uvWindowOrigin(plan){
  const p=shopItems[plan.sku],[w,h]=p.size,maximum=uvArea(plan.sku),area=uvArea(plan);
  const fullWidth=p.method==='round'?Math.PI*w:w;
  return {x:(fullWidth-area.w)/2,y:p.shape==='case'?h-4-maximum.h+(maximum.h-area.h)/2:(h-area.h)/2};
}
export function uvPlacement(plan){
  const {w,h}=uvArea(plan),ratio=plan.art==='upload'&&plan.pixels?plan.pixels[0]/plan.pixels[1]:1.4;
  const box=uvFitBox(w,h,ratio,plan.scale,plan.x,plan.y,plan.angle);
  return {...box,ppi:plan.art==='upload'&&plan.pixels?Math.round(plan.pixels[0]*25.4/box.width):null};
}
export function unitPrice(sku,plan){
  const p=shopItems[sku];if(!plan)return p.unit;
  const extra=plan.material===p.materials[0]?0:({glass:7,wood:4,ceramic:5,metal:6,acrylic:3,coated:3}[plan.material]||0);
  return p.unit+extra+({matte:0,gloss:4,raised:7}[plan.finish])+(plan.finish==='raised'?{fine:0,medium:3,bold:6}[plan.relief]:0)+(plan.side==='reverse'?3:0)-(plan.white==='off'?1:0);
}
export function uvSpecRows(plan,lang){
  const ar=lang==='ar',i=ar?1:0,n=v=>new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-GB',{maximumFractionDigits:1}).format(v),pick=(en,arabic)=>ar?arabic:en,rows=[];
  const row=(en,arabic,value)=>rows.push([pick(en,arabic),value]),p=shopItems[plan.sku],a=uvPlacement(plan),mm=ar?' مم':' mm';
  row('Product','المنتج',p.name[i]);row('Print method','طريقة الطباعة',uvMethods[p.method][i]);row('Print area','مساحة الطباعة',n(a.w)+' × '+n(a.h)+mm);
  if(plan.window){const o=uvWindowOrigin(plan);row('Print window origin (left, top)','بداية نافذة الطباعة (يسار، أعلى)',n(o.x)+' / '+n(o.y)+mm);}
  row('Printed surface','السطح المطبوع',uvSides[plan.side][i]);row('White ink','الحبر الأبيض',uvWhite[plan.white][i]);row('Artwork','الرسم',plan.fileName||uvArt[plan.art][i]);
  if(plan.art!=='none')row('Artwork size and placement','مقاس الرسم وموضعه',n(a.width)+' × '+n(a.height)+mm+' · '+pick('centre ','المركز ')+n(a.cx)+' / '+n(a.cy)+mm+' · '+n(plan.angle)+'°');
  if(a.ppi)row('Placed image resolution','دقّة الصورة عند الطباعة',n(a.ppi)+' PPI');
  if(plan.text)row('Lettering','النص',plan.text+' · '+(plan.inkHex||uvInks[plan.ink][i])+' · '+({upper:['Top','أعلى'],centre:['Centre','وسط'],lower:['Bottom','أسفل']}[plan.textRow][i])+' · '+n(plan.textSize)+'%');
  if(plan.text&&plan.letterPose){const v=plan.letterPose;row('Lettering position','موضع النص',n(v.x)+'% / '+n(v.y)+'% · '+n(v.angle)+'° · '+uvFonts[v.font][i]);}
  for(const [index,l] of (plan.layers||[]).entries()){
    const b=uvLayerBox(a,l),main=l.type==='image'?l.fileName:l.type==='text'?l.text:l.url;
    row(pick('Layer ','الطبقة ')+n(index+1),pick('Layer ','الطبقة ')+n(index+1),uvLayerTypes[l.type][i]+' · '+main);
    row('Size and centre','المقاس والمركز',n(b.width)+' × '+n(b.height)+mm+' · '+n(b.cx)+' / '+n(b.cy)+mm+' · '+n(l.angle)+'°');
    if(l.type==='text')row('Lettering style','تنسيق النص',uvFonts[l.font][i]+' · '+(l.inkHex||uvInks[l.ink][i]));
    if(l.type==='image')row('Placed resolution','دقّة الطباعة',n(b.ppi)+' PPI');
    if(plan.finish!=='matte')row('Layer finish','تشطيب الطبقة',l.coat&&(plan.target==='both'||(l.type==='text')===(plan.target==='text'))?uvFinishes[plan.finish][i]:uvFinishes.matte[i]);
  }
  if(plan.finish!=='matte')row('Finish coverage','تغطية التشطيب',uvTargets[plan.target][i]+(plan.finish==='raised'?' · '+uvRelief[plan.relief][i]:''));
  return rows;
}
export const shopDefinition={title:['Shop quotation','عرض سعر المتجر'],heading:['Products in this request','منتجات هذا الطلب'],intro:['Review the products and quantities in your bag.','راجع المنتجات والكميات في سلّتك.'],fields:{}};
