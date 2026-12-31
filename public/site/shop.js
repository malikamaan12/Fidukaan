const shopContact={name:'',email:'',details:''};
let shopSending=false,shopSearch='',shopSort='featured';
function shopReceiptMarkup(receipt,latest=false){
  const t=studioText;
  const heading=latest?t('Last quote request','آخر طلب عرض سعر'):t('Quote requested','تم طلب عرض السعر');
  return `<div class="shop-receipt" data-bag-receipt><h2 tabindex="-1" data-bag-receipt-heading>${heading}</h2>
    <p>${t('Your enquiry reference','الرقم المرجعي لطلبك')} <bdi dir="ltr" data-bag-reference>${esc(receipt.id)}</bdi></p>
    ${receipt.promotion?`<p>${esc(shopPair(receipt.promotion.name))} · ${t('You saved','وفّرت')} ${shopMoney(receipt.promotion.saving/100)}${receipt.promotion.giftSku?' · '+DukaanOffers.feeNote():receipt.promotion.delivery?' · '+t('Delivery included','يشمل التوصيل'):''}</p>`:''}
    <p>${t('Quantity','الكمية')} ${shopNumber(receipt.pieces)} · ${t('Sample total','الإجمالي التقديري')} <span>${shopMoney(receipt.totalMinor/100)}</span></p></div>`;
}
let shopFeaturedOnly=false,shopSaleOnly=false,shopClearanceOnly=false,shopMaxPrice='',shopDiscovery='';
let shopCategory=null,shopSubcategory=null,shopFilterCollection;
function shopDesignSummary(line){
  if(line.sku==='catalogue-print'&&line.product?.printDetails)return ServiceQuotes.printSelectionRows(line.product,line.spec?.cataloguePrint,lang).map(([,value])=>value).join(' · ');
  const Q=ServiceQuotes,brief=Q.shopLineBrief(line);if(!brief)return '';
  const s=brief.scope,f=Q.fieldsFor(brief.service,s,line.product?.necklaceOptions);
  const fees=s.item==='name-necklace'?Q.necklaceFees(s,line.product?.necklaceRatesMinor,line.product?.necklaceOptions):[];
  const options=k=>{
    const name=f[k]?.options?.[s[k]],fee=fees.find(row=>row.group===k);
    return name?shopPair(name)+(fee?' ('+necklaceFeePrice(fee.minor)+')':''):'';
  };
  const size=s.decor?s.decor.size.map(shopNumber).join(' × ')+studioText(' mm',' مم'):s.printPlan?s.dimensions+studioText(' mm',' مم'):'';
  return [s.inscription||s.message||s.decor?.text||s.printPlan?.shape?.text,options('material'),options('finish'),options('metalColour'),options('latinFont'),options('arabicFont'),options('chainStyle'),options('chainLength'),options('pendantSize'),size,s.designFile].filter(Boolean).join(' · ');
}
function shopChoices(sku){
  if(sku==='catalogue-print')return [];
  const Q=ServiceQuotes,p=Q.shopItems[sku],service=Q.shopService(sku);
  if(Q.isUV(sku))return [['Materials','الخامات',p.materials.map(m=>Q.uvStocks[m])],['Finishes','التشطيبات',Object.values(Q.uvFinishes)]];
  const f=Q.fieldsFor(service,{item:p.code}),vals=(k,keys)=>keys.map(code=>f[k].options[code]).filter(Boolean);
  const stocks=p.group==='print'?vals('material',['pla','petg','resin']):p.group==='decor'?vals('material',['wood','metal','acrylic']):Object.values(Q.giftMaterials(p.code));
  const finishes=p.group==='print'?vals('finish',['raw','sanded','painted']):p.group==='decor'?vals('finish',['natural','painted','polished']):Object.values(p.group==='jewellery'?Q.necklaceFinishes:Q.giftFinishes);
  return [['Materials','الخامات',stocks],['Finishes','التشطيبات',finishes]];
}
const shopGroupOrder=['qatar','corporate','office','packaging','signage','awards','uv','fabric','print','gifts','jewellery','decor'];
function resetShopFilters(){
  shopSearch='';shopSort='featured';shopDiscovery='';shopMaxPrice='';
  shopFeaturedOnly=false;shopSaleOnly=false;shopClearanceOnly=false;shopCategory=null;shopSubcategory=null;
}
function prepareShopCollection(group){
  const key=group||'';
  if(shopFilterCollection!==undefined&&shopFilterCollection!==key)resetShopFilters();
  shopFilterCollection=key;
}
function shopDisplayPriceMinor(product){
  const sample=ServiceQuotes.shopListingSample(product,lang);
  return sample?shopLineTotalMinor(sample,1):Infinity;
}
function shopSearchText(value){
  return String(value).normalize('NFKD').replace(/[\u064b-\u065f\u0670\u0640\u0300-\u036f]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').toLocaleLowerCase().trim();
}
function shopPriceCeiling(value){
  let amount=shopDigits(value).replace(/٫/g,'.').replace(/٬/g,',');
  if(!amount)return null;
  if(/^\d{1,3}(?:,\d{3})+(?:\.\d{0,2})?$/.test(amount))amount=amount.replace(/,/g,'');
  else if(/^\d*,\d{1,2}$/.test(amount))amount=amount.replace(',','.');
  if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(amount))return NaN;
  const cents=Math.round(Number(amount)*100);
  return Number.isSafeInteger(cents)?cents:NaN;
}
function shopFeatured(){
  const listings=shopListings(),list=[];
  for(const featured of [true,false]){
    const groups=shopGroupOrder.map(group=>listings.filter(p=>ServiceQuotes.catalogueCollections(p)[0]===group&&p.featured===featured));
    for(let i=0;groups.some(g=>i<g.length);i++)for(const group of groups)if(group[i])list.push(group[i].sku);
  }
  return list.sort(listingsOpenFirst);
}

function shopCategoryOptions(select, definitions, products, field, selected, allLabel){
  const options=[['',products?`${allLabel} (${shopNumber(products.length)})`:allLabel]];
  if(products){
    const counts=new Map();
    for(const product of products){
      const id=product[field];
      if(id)counts.set(id,(counts.get(id)||0)+1);
    }
    const visible=Array.from(definitions.values()).filter(node=>counts.has(node.id)||node.id===selected?.id);
    // The public response drops empty branches. Keep the shopper's own last-seen label at zero.
    if(selected&&!definitions.has(selected.id))visible.push(selected);
    for(const node of visible)options.push([node.id,`${shopPair(node.name)} (${shopNumber(counts.get(node.id)||0)})`]);
  }
  if(select.length!==options.length||options.some(([id,label],i)=>select.options[i].value!==id||select.options[i].text!==label)){
    select.replaceChildren(...options.map(([id,label])=>{
      const option=new Option(label,id);
      option.dir='auto';
      return option;
    }));
  }
  const value=selected?.id||'';
  if(select.value!==value)select.value=value;
}

function shopOnSale(listing){
  return Number.isFinite(listing?.salePrice)&&Number.isFinite(listing.regularUnit)&&listing.regularUnit>listing.unit;
}
function shopOfferLabel(listing){
  const sale=shopOnSale(listing),clearance=listing?.clearance===true,t=studioText;
  if(!sale&&!clearance)return '';
  const label=clearance?(sale?t('Clearance sale','تصفية بسعر مخفّض'):t('Clearance','تصفية')):t('Sale','تخفيض');
  return `<span class="shop-offer-label" data-shop-offer="${clearance?'clearance':'sale'}">${label}</span>`;
}
function shopUnitPrices(unit,original){
  const reduced=Number.isFinite(original)&&original>unit,t=studioText;
  return `<span class="shop-unit-prices"><strong class="shop-unit-now">${reduced?`<span class="shop-offer-sr">${t('Sale price','السعر المخفّض')} </span>`:''}<bdi>${shopMoney(unit)}</bdi></strong>${reduced?` <span class="shop-price-was">${t('Was','سابقاً')} <del><bdi>${shopMoney(original)}</bdi></del></span>`:''}</span>`;
}
function shopListingPrices(listing){
  const t=studioText,r=ServiceQuotes.shopListingSample(listing,lang);
  if(listing.printDetails?.quoteOnly)return '<span class="shop-single-price">'+t('Price on request','السعر عند الطلب')+'</span>';
  if(!r)return '<span>'+t('Currently unavailable','غير متوفر حالياً')+'</span>';
  const total=shopLineTotalMinor(r,1)/100;
  const previous=shopOnSale(listing)?ServiceQuotes.shopListingSample({...listing,unit:listing.regularUnit},lang):null;
  return `<span class="shop-single-price" data-shop-one-piece><bdi>${shopMoney(total)}</bdi> ${t('for one, incl. setup','للقطعة الواحدة شاملة التجهيز')}</span>
    <small class="shop-price-breakdown">${shopUnitPrices(r.unit,previous?.unit)} ${t('per piece','للقطعة')} + <bdi>${shopMoney(r.setup)}</bdi> ${t('setup per design','لتجهيز كل تصميم')}</small>`;
}
function shopPublicProductUrl(listing){
  return new URL(ServiceQuotes.productPath(lang,listing.sku),location.origin).href;
}
function shopShareControls(listing){
  const t=studioText,url=shopPublicProductUrl(listing),whatsapp=new URL('https://wa.me/'),facebook=new URL('https://www.facebook.com/sharer/sharer.php');
  whatsapp.searchParams.set('text',shopPair(listing.name)+'\n'+url);
  facebook.searchParams.set('u',url);
  return `<details class="shop-product-share" data-shop-share><summary>${t('Share this product','مشاركة هذا المنتج')}</summary>
    <div class="shop-share-options"><a data-shop-share-whatsapp href="${esc(whatsapp.href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${t('WhatsApp','واتساب')}</a>
    <a data-shop-share-facebook href="${esc(facebook.href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${t('Facebook','فيسبوك')}</a>
    <button type="button" data-shop-share-native hidden>${t('More apps','تطبيقات أخرى')}</button><button type="button" data-shop-share-copy>${t('Copy link','نسخ الرابط')}</button></div>
    <label data-shop-share-fallback hidden>${t('Select and copy the product link','حدّد رابط المنتج وانسخه')}<input type="text" readonly dir="ltr" value="${esc(url)}"></label>
    <p data-shop-share-status role="status"></p></details>`;
}
function mountShopShare(root,listing){
  const t=studioText,url=shopPublicProductUrl(listing),name=shopPair(listing.name),payload={title:name,text:name,url};
  const native=root.querySelector('[data-shop-share-native]'),copy=root.querySelector('[data-shop-share-copy]');
  const fallback=root.querySelector('[data-shop-share-fallback]'),status=root.querySelector('[data-shop-share-status]');
  try{native.hidden=typeof navigator.share!=='function'||(typeof navigator.canShare==='function'&&!navigator.canShare(payload));}catch{native.hidden=true;}
  native.onclick=async()=>{
    status.textContent='';
    try{await navigator.share(payload);}
    catch(error){
      if(root.isConnected&&error?.name!=='AbortError')status.textContent=t('Choose a sharing app above or copy the product link.','اختر تطبيق مشاركة من الخيارات أعلاه أو انسخ رابط المنتج.');
    }
  };
  copy.onclick=async()=>{
    status.textContent='';
    try{
      await navigator.clipboard.writeText(url);
      if(root.isConnected){fallback.hidden=true;status.textContent=t('Product link copied.','تم نسخ رابط المنتج.');}
    }catch{
      if(!root.isConnected)return;
      fallback.hidden=false;
      const input=fallback.querySelector('input');input.focus();input.select();input.setSelectionRange(0,input.value.length);
    }
  };
}
function shopCard(sku, mode='standard'){
  const Q=ServiceQuotes,p=shopListing(sku),t=studioText;
  if(!p)return '';
  const browse=mode==='browse', name=shopPair(p.name), image=shopListingImage(p);
  if(p.comingSoon)return `<article class="shop-card shop-paused" data-shop-sku="${esc(p.sku)}">
    <div class="shop-card-face"><a href="${ServiceQuotes.productPath(lang,p.sku)}">
      <span class="shop-card-picture"><img ${shopPhotoAttrs(p,image,'(max-width: 680px) 46vw, 320px')} alt="" loading="lazy" width="620" height="454"></span>
      <div><small class="shop-card-meta">${esc(shopPair(p.printDetails?.process||Q.shopGroups[p.group]))}</small>
        <h3>${esc(name)}</h3>${availabilityBadge()}</div>
    </a></div></article>`;
  const quick=browse?`<button type="button" class="market-quick" data-market-quick="${esc(p.sku)}" aria-haspopup="dialog" aria-label="${esc(t('Quick view','معاينة سريعة')+' · '+name)}"><i class="market-eye" aria-hidden="true"></i></button>`:'';
  const sizes=browse?'(max-width: 680px) 46vw, (max-width: 1050px) 31vw, (max-width: 1430px) 26vw, 320px':'(max-width: 850px) 48vw, 31vw';
  return `<article class="shop-card${p.printDetails?' shop-sculptural':''}" ${browse?'data-market-tilt ':''}data-shop-sku="${esc(p.sku)}" data-shop-featured="${p.featured}" data-shop-sale="${shopOnSale(p)}" data-shop-clearance="${p.clearance===true}"><div class="shop-card-face">
    <a href="${ServiceQuotes.productPath(lang,p.sku)}">
      <span class="shop-card-picture"><img ${shopPhotoAttrs(p,image,sizes)} alt="" loading="lazy" width="620" height="454">${browse?'':'<i aria-hidden="true">↗</i>'}</span>
      <div><small class="shop-card-meta">${esc(shopPair(p.printDetails?.process||Q.shopGroups[p.group]))}${Q.productPromotion(p,'newUntil')?`<span class="shop-card-pick" data-product-new>${t('New','جديد')}</span>`:''}${Q.productPromotion(p,'trendingUntil')?`<span class="shop-card-pick" data-product-trending>${t('Trending pick','اختيار رائج')}</span>`:p.featured?`<span class="shop-card-pick">${t('Featured','مختارات دكان')}</span>`:''}${shopOfferLabel(p)}</small>
        <h3>${esc(name)}</h3><p class="shop-card-description">${esc(Q.shopCardDescription(p,lang))}</p>${shopListingPrices(p)}</div>
    </a>${quick}</div></article>`;
}
function shopClassificationDetails(listing){
  const t=studioText;
  const classification=shopClassification(listing);
  return classification.length?`<dl class="shop-classification" data-shop-classification>${classification.map((node,i)=>`<div><dt>${i?t('Subcategory','الفئة الفرعية'):t('Category','الفئة')}</dt><dd><bdi>${esc(shopPair(node.name))}</bdi></dd></div>`).join('')}</dl>`:'';
}
function shopProduct(sku){
  const Q=ServiceQuotes,listing=shopListing(sku),p=Q.shopItems[listing.template],uv=Q.isUV(listing.template),t=studioText;
  const classification=shopClassificationDetails(listing),collection=shopActiveGroup(listing);
  const info=`<small>${t('SKU','رمز المنتج')} <bdi>${esc(listing.sku)}</bdi></small><div data-shop-classification-slot ${classification?'':'hidden'}>${classification}</div>`;
  const isPrint=listing.printDetails&&collection==='print';
  return `${shopBreadcrumbs([['#/shop',t('Shop','المتجر')],['#/shop/collection/'+collection,shopPair(Q.shopGroups[collection])]])}<section class="shop-detail" data-edition="${collection}">${shopProductGallery(listing)}<div class="piece-information"><h1>${esc(shopPair(listing.name))}</h1>${isPrint?'':info}
    <p>${esc(Q.shopCardDescription(listing,lang))}</p>
    ${shadowOptions(listing)}
    <div class="shop-price">${shopOfferLabel(listing)}${shopListingPrices(listing)}</div>
    <div data-deal-sku="${esc(listing.sku)}">${DukaanOffers.hint(listing)}</div>
    <a class="shop-btn" href="${shopDesignPath(listing.sku)}" data-customise>${listing.printDetails?.quoteOnly?t('Request a quote','اطلب عرض سعر'):uv?t('Design this print','صمّم هذه المطبوعة'):listing.template==='gift-box'?t('Personalise the lid','خصّص الغطاء'):t('Personalise this item','خصّص هذه القطعة')}</a>
    ${collectionOpen('gifts')&&listing.template==='gift-box'?`<a class="shop-inline" href="${boxPath}">${t('Build a box filled with gifts','كوّن صندوقاً واجمع فيه هداياك')}</a>`:''}
    ${listing.printDetails?cataloguePrintFacts(listing):uv?`<dl class="uv-facts"><div><dt>${t('Size','المقاس')}</dt><dd>${p.method==='round'?'Ø ':''}${p.size.map(shopNumber).join(' × ')} ${t('mm','مم')}</dd></div><div><dt>${t('Materials','الخامات')}</dt><dd>${p.materials.map(m=>shopPair(Q.uvStocks[m])).join(' / ')}</dd></div><div><dt>${t('Print method','طريقة الطباعة')}</dt><dd>${shopPair(Q.uvMethods[p.method])}</dd></div></dl>`:`<dl class="uv-facts">${shopChoices(listing.template).map(([en,ar,v])=>`<div><dt>${t(en,ar)}</dt><dd>${v.map(shopPair).join(' / ')}</dd></div>`).join('')}</dl>`}
    ${isPrint?`<details class="print-notes"><summary>${t('Design details','تفاصيل التصميم')}</summary>${listing.sku!==Q.shadowSku&&shopPair(listing.description)!==Q.shopCardDescription(listing,lang)?`<p>${esc(shopPair(listing.description))}</p>`:''}${info}</details>`:''}
    ${shopShareControls(listing)}
    ${p.group==='jewellery'||listing.printDetails?.quoteOnly?'':`<form class="shop-buy"><h2>${t('Request the catalogue version','اطلب نسخة الكتالوج')}</h2><label>${t('Quantity','الكمية')}<input name="quantity" inputmode="numeric" value="1" maxlength="5" required></label><label>${t('Delivery or packing notes (optional)','ملاحظات التوصيل أو التغليف (اختياري)')}<input name="note" dir="auto" maxlength="240"></label><button class="shop-btn light" type="submit">${t('Add to quote bag','أضف إلى سلّة عرض السعر')}</button><p class="shop-status" role="status"></p></form>`}</div></section>${relatedPieces(listing)}`;
}
function shopCatalogue(group){
  const t=studioText;
  const studios=[
    ['print','#/service/3d-printing/model',t('Upload a 3D model','ارفع نموذجاً ثلاثي الأبعاد')],
    ['uv','#/contact/uv-printing',t('Request a custom UV format','اطلب مقاساً خاصاً لطباعة UV')],
    ['gifts','#/service/gifts',t('Explore bespoke gifts','استكشف الهدايا المخصّصة')],
    ['decor','#/service/decor',t('Custom decor','ديكور مخصّص')]
  ].filter(([key])=>collectionOpen(key));
  const title=group?t('Products in this collection','منتجات المجموعة'):t('All products','كل المنتجات');
  return `<nav class="shop-filter market-categories" aria-label="${t('Product collections','مجموعات المنتجات')}">${marketCategoryLinks(group)}</nav>
    ${!group?`<a class="vs-entry" href="#/shop/dukaan/collection">${t('DUKAAN collection · My orders','تشكيلة دكان · طلباتي')}</a>`:''}
    ${collectionOpening(group)}
    <section id="shop-collections" class="shop-collection market-catalogue" tabindex="-1" aria-labelledby="market-results-title">
      <div class="market-toolbar">
        <div class="market-heading"><h2 class="market-results-title" id="market-results-title" tabindex="-1">${title}</h2><p class="shop-count" role="status" aria-atomic="true"></p></div>
        <div class="market-result-controls">
          <button type="button" class="shop-filter-toggle" aria-expanded="false" aria-controls="catalogue-tools">${t('Filters','التصفية')}</button>
          <label class="market-sort">${t('Sort by','الترتيب حسب')}<select id="shop-sort">${shopOption({featured:['Featured','مختارات'],price:['Price, low to high','السعر تصاعدياً'],high:['Price, high to low','السعر تنازلياً'],name:['Product name','اسم المنتج']},shopSort)}</select></label>
        </div>
      </div>
      <div class="market-results-layout">
        <aside id="catalogue-tools" class="shop-tools market-facets" aria-label="${t('Product filters','تصفية المنتجات')}">
          <h3>${t('Filters','التصفية')}</h3>
          <label>${t('Discover','اكتشف')}<select id="shop-discovery">${shopOption({'':['All products','كل المنتجات'],newUntil:['New arrivals','وصل حديثاً'],trendingUntil:['Trending picks','مختارات رائجة']},shopDiscovery)}</select></label>
          <template data-shop-category-controls><div class="shop-category-filters">
            <label for="shop-category">${t('Category','الفئة')}<select id="shop-category" data-shop-category></select></label>
            <label for="shop-subcategory">${t('Subcategory','الفئة الفرعية')}<select id="shop-subcategory" data-shop-subcategory disabled></select></label>
          </div></template>
          <div class="shop-price-filter"><label for="shop-max-price">${t('Max. price for one (QAR)','أقصى سعر للقطعة الواحدة (ر.ق)')}</label><div class="shop-price-control"><input id="shop-max-price" type="text" inputmode="decimal" autocomplete="off" maxlength="24" dir="auto" value="${esc(shopMaxPrice)}" placeholder="${t('Any price','أي سعر')}"><button type="button" data-shop-price-clear aria-label="${t('Clear maximum price','مسح الحد الأقصى للسعر')}" hidden>×</button></div><small>${t('Includes setup, as shown on the product card.','شامل التجهيز كما يظهر على بطاقة المنتج.')}</small></div>
          <div class="shop-offer-filters" role="group" aria-label="${t('Filter products','تصفية المنتجات')}">
            <label class="shop-picks-filter"><input type="checkbox" id="shop-featured-only" ${shopFeaturedOnly?'checked':''}>${t('Featured only','مختارات دكان فقط')}</label>
            <label class="shop-picks-filter"><input type="checkbox" id="shop-sale-only" ${shopSaleOnly?'checked':''}>${t('Sale','التخفيضات')}</label>
            <label class="shop-picks-filter"><input type="checkbox" id="shop-clearance-only" ${shopClearanceOnly?'checked':''}>${t('Clearance','التصفية')}</label>
          </div>
        </aside>
        <div class="market-products"><div class="shop-active-filters" data-shop-active-filters aria-label="${t('Active filters','عوامل التصفية المحدّدة')}"></div><button type="button" class="shop-results-reset" data-shop-results-reset hidden></button><div class="shop-grid"></div></div>
      </div>
      <dialog class="market-preview" aria-labelledby="market-preview-title"></dialog>
    </section>
    ${studios.length?`<div class="shop-bespoke"><h2>${t('Have your own design?','لديك تصميم خاص؟')}</h2>${studios.map(([,href,label])=>`<a href="${href}">${label}</a>`).join('')}</div>`:''}`;
}
function shopPage(parts){
  const Q=ServiceQuotes,t=studioText,slug=parts[0],group=parts[1];
  const browse=!slug||slug==='collection'&&Object.hasOwn(Q.shopGroups,group);
  if(browse)prepareShopCollection(group);
  let main;
  if(slug==='build-a-box'){
    if(parts[1]==='design'&&shopListing(parts[2])&&!shopListing(parts[2]).printDetails?.quoteOnly){
      if(shopListing(parts[2]).group==='uv')return uvStudioPage('box');
      return `<div data-shop data-box-designer>${studioNavigation(boxPath,shopDestinationLabel('box'))}<p class="shop-wrap" role="status">${t('Opening your design…','جارٍ فتح تصميمك…')}</p></div>`;
    }
    if(parts[1]!=='design')return giftBoxPage();
  }
  const listing=shopListing(slug);
  if(listing&&!listing.printDetails?.quoteOnly&&parts[1]==='customise'&&listing.group!=='uv')return `<div data-shop data-shop-designer>${studioNavigation('#/shop/bag',t('Quote bag','سلّة عرض السعر'))}<p class="shop-wrap" role="status">${t('Opening your design…','جارٍ فتح تصميمك…')}</p></div>`;
  if(slug==='bag')main=`${shopBreadcrumbs([['#/shop',t('Continue shopping','متابعة التسوّق')]])}<header class="shop-collection-head bag-heading"><h1>${t('Your quote bag','سلّة عرض السعر')}</h1></header><div data-bag-body aria-live="polite"></div>`;
  else if((slug==='dukaan'&&['collection','orders'].includes(group)||slug==='market'&&group==='sellers'))main=VendorSales.page('shop');
  else if(browse)main=shopCatalogue(group);
  else if(listing)main=shopProduct(slug);
  else main=`<h1>${t('Product unavailable','المنتج غير متاح')}</h1><a class="shop-btn" href="#/shop">${t('Browse the shop','تصفّح المتجر')}</a>`;
  return `<main class="shop-shell storefront-pages${browse?' marketplace':''}" data-shop>${studioNavigation('#/shop/bag',t('Quote bag','سلّة عرض السعر'),browse?marketSearch(group):'')}<div class="shop-wrap">${main}</div>${footer()}</main>`;
}
function mountShop(host,parts){
  const Q=ServiceQuotes,t=studioText,[slug,group]=parts;
  if((slug==='dukaan'&&['collection','orders'].includes(group)||slug==='market'&&group==='sellers'))return VendorSales.mount(host.querySelector('[data-sales]'));
  if(host.hasAttribute('data-box-designer'))return mountShopDesigner(host,parts[2],parts[3],'box');
  if(slug==='build-a-box'&&parts[1]!=='design')return mountGiftBox(host);
  if(host.hasAttribute('data-shop-designer'))return mountShopDesigner(host,slug,parts[2]);
  let dead=false,bag,releaseBrowse,releaseOffers;
  const $=s=>host.querySelector(s);
  const photo=$('[data-collection-photo]');
  const releasePhoto=photo?bindCollectionPhoto(photo):null;
  const gallery=$('[data-shop-gallery]');
  const releaseGallery=gallery?mountShopGallery(gallery,shopListing(slug)):null;
  const share=$('[data-shop-share]');if(share)mountShopShare(share,shopListing(slug));
  const grid=$('#shop-collections .shop-grid'),cards=new Map();
  const titleslot=$('.market-results-title'), browseTitle=titleslot?.textContent;
  const preview=grid?mountMarketPreview(host):null;
  const releaseDepth=grid?mountMarketDepth(host):null;
  function updateCards(shown){
    const wanted=new Set(shown);
    for(const [sku,card] of cards){
      if(!wanted.has(sku)){card.node.remove();cards.delete(sku);}
    }
    let previous=null;
    for(const sku of shown){
      const html=shopCard(sku,'browse');
      let card=cards.get(sku);
      if(!card||card.html!==html){
        const template=document.createElement('template');
        template.innerHTML=html;
        const node=template.content.firstElementChild;
        if(card)card.node.replaceWith(node);
        card={html,node};cards.set(sku,card);
      }
      const position=previous?previous.nextElementSibling:grid.firstElementChild;
      if(card.node!==position)grid.insertBefore(card.node,position);
      previous=card.node;
    }
  }
  function catalogue(){
    const ceiling=shopPriceCeiling(shopMaxPrice),invalidPrice=Number.isNaN(ceiling);
    const query=shopSearchText(shopSearch).split(/\s+/).filter(Boolean);
    const searching=query.length>0;
    $('.market-display,.market-collection-cover,.shop-collection-head').hidden=searching;
    titleslot.setAttribute('aria-level',searching?'1':'2');
    const title=searching?t('Search results','نتائج البحث'):browseTitle;
    if(titleslot.textContent!==title)titleslot.textContent=title;
    const collection=shopFeatured().map(shopListing).filter(p=>!group||Q.catalogueCollections(p).includes(group));
    $('#shop-featured-only').parentElement.hidden=!shopFeaturedOnly&&!collection.some(p=>p.featured);
    if(shopCategory)shopCategory=publicShopCategories.get(shopCategory.id)||shopCategory;
    if(shopSubcategory)shopSubcategory=shopCategory?.subcategories.get(shopSubcategory.id)||shopSubcategory;
    const shopCategoryId=shopCategory?.id,shopSubcategoryId=shopSubcategory?.id;
    const matches=invalidPrice?[]:collection.filter(p=>{
      if(p.comingSoon&&(shopDiscovery||shopFeaturedOnly||shopSaleOnly||shopClearanceOnly||ceiling!==null))return false;
      if(shopDiscovery&&!Q.productPromotion(p,shopDiscovery))return false;
      if(shopFeaturedOnly&&!p.featured)return false;
      if(shopSaleOnly&&!shopOnSale(p)||shopClearanceOnly&&!p.clearance)return false;
      if(ceiling!==null&&shopDisplayPriceMinor(p)>ceiling)return false;
      if(!query.length)return true;
      const labels=p.printDetails?Object.keys(Q.printChoiceGroups).flatMap(key=>p.printDetails[key].flatMap(v=>v.label)):shopChoices(p.template).flatMap(([, ,v])=>v.flat());
      const taxonomy=shopClassification(p).flatMap(node=>node.name);
      const collectionNames=Q.catalogueCollections(p).flatMap(key=>Q.shopGroups[key]||[]);
      const words=shopSearchText([p.sku,...p.name,...p.description,...collectionNames,...(p.printDetails?.process||[]),...labels,...taxonomy].join(' '));
      return query.every(word=>words.includes(word));
    });
    const inCategory=shopCategoryId?matches.filter(p=>p.categoryId===shopCategoryId):matches;
    const controls=$('template[data-shop-category-controls]'),fields=$('.shop-category-filters');
    if(shopCategory||collection.some(p=>p.categoryId)){
      if(!fields)controls.after(controls.content.cloneNode(true));
      const categorySelect=$('[data-shop-category]'),subcategorySelect=$('[data-shop-subcategory]');
      shopCategoryOptions(categorySelect,publicShopCategories,matches,'categoryId',shopCategory,t('All categories','كل الفئات'));
      shopCategoryOptions(subcategorySelect,shopCategory?.subcategories,shopCategory?inCategory:null,'subcategoryId',shopSubcategory,
        shopCategory?t('All subcategories','كل الفئات الفرعية'):t('Choose a category first','اختر فئة أولاً'));
      if(subcategorySelect.length<2&&document.activeElement===subcategorySelect)categorySelect.focus({preventScroll:true});
      subcategorySelect.disabled=subcategorySelect.length<2;
    }else if(fields){
      if(fields.contains(document.activeElement))$('#shop-search').focus({preventScroll:true});
      fields.remove();
    }
    const shown=inCategory.filter(p=>!shopSubcategoryId||p.subcategoryId===shopSubcategoryId).map(p=>p.sku);
    if(shopSort==='featured'&&group)shown.sort((a,b)=>Number(shopListing(b).featured)-Number(shopListing(a).featured)||Number(Q.catalogueCollections(shopListing(b))[0]===group)-Number(Q.catalogueCollections(shopListing(a))[0]===group));
    if(shopSort==='price'||shopSort==='high')shown.sort((a,b)=>(shopDisplayPriceMinor(shopListing(a))-shopDisplayPriceMinor(shopListing(b)))*(shopSort==='high'?-1:1));
    if(shopSort==='name')shown.sort((a,b)=>shopPair(shopListing(a).name).localeCompare(shopPair(shopListing(b).name),lang));
    if(!group&&shopSort==='featured'){
      const primary=sku=>collectionOpen(Q.catalogueCollections(shopListing(sku))[0]);
      shown.sort((a,b)=>Number(primary(b))-Number(primary(a)));
    }
    shown.sort(listingsOpenFirst);
    const count=$('.shop-count'),reset=$('[data-shop-results-reset]');
    const focused=grid.contains(document.activeElement)?document.activeElement.closest('[data-shop-sku]'):null;
    const position=focused?Array.prototype.indexOf.call(grid.children,focused):-1;
    updateCards(shown);
    const filters=Number(!!shopDiscovery)+Number(!!query.length)+Number(shopFeaturedOnly)+Number(shopSaleOnly)+Number(shopClearanceOnly)+Number(ceiling!==null)+Number(!!shopCategoryId)+Number(!!shopSubcategoryId);
    const active=[
      ['search',query.length?shopSearch:''],['discovery',shopDiscovery?shopPair({newUntil:['New arrivals','وصل حديثاً'],trendingUntil:['Trending picks','مختارات رائجة']}[shopDiscovery]):''],
      ['category',shopCategory?shopPair(shopCategory.name):''],['subcategory',shopSubcategory?shopPair(shopSubcategory.name):''],
      ['price',shopMaxPrice?t('Up to ','حتى ')+shopMaxPrice+' '+t('QAR','ر.ق'):''],
      ['featured',shopFeaturedOnly?t('Featured','مختارات'):''],['sale',shopSaleOnly?t('Sale','التخفيضات'):''],['clearance',shopClearanceOnly?t('Clearance','التصفية'):'']
    ].filter(([,label])=>label);
    $('[data-shop-active-filters]').innerHTML=active.map(([key,label])=>`<button type="button" data-shop-clear="${key}" aria-label="${esc(t('Remove filter: ','إلغاء التصفية: ')+label)}">${esc(label)} <span aria-hidden="true">×</span></button>`).join('');
    const hideReset=!filters;
    if(hideReset&&document.activeElement===reset)$('#shop-search').focus({preventScroll:true});
    reset.hidden=hideReset;
    const limit=$('#shop-max-price'),priceError=t('Enter a price of zero or more with up to two decimal places.','أدخل سعراً يساوي صفراً أو أكثر وبمنزلتين عشريتين كحد أقصى.');
    limit.setAttribute('aria-invalid',String(invalidPrice));limit.setCustomValidity(invalidPrice?priceError:'');
    $('[data-shop-price-clear]').hidden=!shopMaxPrice;
    let countMessage;
    if(shown.length){
      const n=shopNumber(shown.length),last=shown.length%100;
      const arabic=shown.length===1?'منتج واحد':shown.length===2?'منتجان':n+(last>=3&&last<=10?' منتجات':last>=11?' منتجاً':' منتج');
      const soon=shown.filter(sku=>shopListing(sku).comingSoon).length;
      const available=shopNumber(shown.length-soon);
      countMessage=soon?t(available+' available · '+shopNumber(soon)+' coming soon',
        available+' متاح الآن · '+shopNumber(soon)+' قريبًا'):t(n+(shown.length===1?' product':' products'),arabic);
    }
    else if(invalidPrice)countMessage=priceError;
    else if(shopCategoryId)countMessage=t('No products in this category match your filters.','لا توجد منتجات في هذه الفئة تطابق عوامل التصفية.');
    else if((shopSaleOnly||shopClearanceOnly)&&filters>1)countMessage=group?t('No products in this collection match these filters.','لا توجد منتجات في هذه المجموعة تطابق عوامل التصفية هذه.'):t('No products match these filters.','لا توجد منتجات تطابق عوامل التصفية هذه.');
    else if(shopSaleOnly)countMessage=group?t('No sale items in this collection.','لا توجد منتجات مخفّضة في هذه المجموعة.'):t('No products are on sale right now.','لا توجد تخفيضات حالياً.');
    else if(shopClearanceOnly)countMessage=group?t('No clearance items in this collection.','لا توجد منتجات تصفية في هذه المجموعة.'):t('No products are on clearance right now.','لا توجد منتجات تصفية حالياً.');
    else if(ceiling!==null){
      const amount=shopMoney(ceiling/100);
      countMessage=filters>1?t('No products match these filters.','لا توجد منتجات تطابق عوامل التصفية هذه.'):
        t('No products at '+amount+' or less, including setup.','لا توجد منتجات بسعر '+amount+' أو أقل شاملاً التجهيز.');
    }
    else if(shopFeaturedOnly&&query.length)countMessage=t('No featured products match this search.','لا توجد منتجات من مختارات دكان تطابق هذا البحث.');
    else if(query.length)countMessage=t('No products match this search.','لا توجد منتجات تطابق هذا البحث.');
    else if(shopFeaturedOnly)countMessage=group?t('This collection has no featured products.','لا توجد منتجات مختارة في هذه المجموعة.'):t('There are no featured products right now.','لا توجد منتجات مختارة حالياً.');
    else countMessage=group?t('No products are available in this collection yet.','لا توجد منتجات متاحة في هذه المجموعة بعد.'):t('There are no products in the shop yet.','لا توجد منتجات في المتجر بعد.');
    if(count.textContent!==countMessage)count.textContent=countMessage;
    if(!reset.hidden){
      if(filters>1)reset.textContent=t('Clear filters','إلغاء عوامل التصفية');
      else if(shopCategoryId)reset.textContent=t('Clear category filter','إلغاء تصفية الفئة');
      else if(ceiling!==null)reset.textContent=t('Clear price limit','إلغاء حد السعر');
      else if(shopFeaturedOnly||shopSaleOnly||shopClearanceOnly)reset.textContent=group?t('Show all in this collection','عرض جميع منتجات المجموعة'):t('Show all products','عرض كل المنتجات');
      else reset.textContent=shopDiscovery?t('Clear discovery filter','إلغاء تصفية الاكتشاف'):t('Clear search','مسح البحث');
    }
    if(focused&&!grid.contains(document.activeElement)){
      const card=cards.get(focused.dataset.shopSku)?.node||grid.children[Math.min(position,grid.children.length-1)];
      (card?.querySelector('a')||(hideReset?$('#shop-search'):reset)).focus({preventScroll:true});
    }
  }
  if($('#shop-search')){
    const filterToggle=$('.shop-filter-toggle');
    const section=$('#shop-collections');
    function showFilters(open){
      filterToggle.setAttribute('aria-expanded',String(open));
      section.toggleAttribute('data-filters-open',open);
    }
    filterToggle.onclick=()=>showFilters(filterToggle.getAttribute('aria-expanded')!=='true');
    showFilters(!!(shopMaxPrice||shopCategory||shopSaleOnly||shopClearanceOnly||shopFeaturedOnly||shopDiscovery));
    $('.market-search').onsubmit=event=>{event.preventDefault();jumpToWorkspace('shop-collections');};
    $('#shop-search').oninput=e=>{shopSearch=e.target.value;catalogue();};
    const limit=$('#shop-max-price');
    limit.oninput=()=>{shopMaxPrice=limit.value;catalogue();};
    $('[data-shop-price-clear]').onclick=()=>{shopMaxPrice='';limit.value='';catalogue();limit.focus({preventScroll:true});};
    $('#shop-sort').onchange=e=>{shopSort=e.target.value;catalogue();};
    $('#shop-discovery').onchange=e=>{shopDiscovery=e.target.value;catalogue();};
    $('.shop-tools').addEventListener('change',({target})=>{
      if(target.matches('[data-shop-category]')){
        shopCategory=publicShopCategories.get(target.value)||null;shopSubcategory=null;
      }else if(target.matches('[data-shop-subcategory]')){
        shopSubcategory=shopCategory?.subcategories.get(target.value)||null;
      }else return;
      catalogue();
    });
    const picks=$('#shop-featured-only'),sale=$('#shop-sale-only'),clearance=$('#shop-clearance-only');
    if(picks)picks.onchange=()=>{shopFeaturedOnly=picks.checked;catalogue();};
    sale.onchange=()=>{shopSaleOnly=sale.checked;catalogue();};
    clearance.onchange=()=>{shopClearanceOnly=clearance.checked;catalogue();};
    function syncFilterInputs(){
      $('#shop-discovery').value=shopDiscovery;$('#shop-search').value=shopSearch;limit.value=shopMaxPrice;
      picks.checked=shopFeaturedOnly;sale.checked=shopSaleOnly;clearance.checked=shopClearanceOnly;$('#shop-sort').value=shopSort;
    }
    $('[data-shop-active-filters]').onclick=event=>{
      const chip=event.target.closest('[data-shop-clear]');if(!chip)return;
      const key=chip.dataset.shopClear;
      if(key==='search')shopSearch='';else if(key==='discovery')shopDiscovery='';else if(key==='price')shopMaxPrice='';
      else if(key==='category'){shopCategory=null;shopSubcategory=null;}else if(key==='subcategory')shopSubcategory=null;
      else if(key==='featured')shopFeaturedOnly=false;else if(key==='sale')shopSaleOnly=false;else if(key==='clearance')shopClearanceOnly=false;
      syncFilterInputs();catalogue();titleslot.focus({preventScroll:true});
    };
    $('[data-shop-results-reset]').onclick=()=>{
      resetShopFilters();syncFilterInputs();
      catalogue();$('#shop-search').focus({preventScroll:true});
    };
    catalogue();
    const rail=$('.market-categories');
    function revealCollection(){
      const track=rail.querySelector('.market-active'),active=track?.querySelector('[aria-current]');
      if(!active||track.scrollWidth<=track.clientWidth)return;
      const outer=track.getBoundingClientRect(),rect=active.getBoundingClientRect();
      const delta=rect.left<outer.left?rect.left-outer.left:Math.max(0,rect.right-outer.right);
      if(delta)track.scrollBy({left:delta,behavior:'instant'});
    }
    revealCollection();
    releaseBrowse=watchShopBrowseCatalogue(()=>{
      const focused=document.activeElement, link=focused?.closest('.market-categories a,.market-features a');
      const expanded=rail.querySelector('.market-soon')?.open;
      rail.innerHTML=marketCategoryLinks(group);
      if(expanded)rail.querySelector('.market-soon')?.setAttribute('open','');
      const features=$('[data-market-features]');
      if(features)features.innerHTML=marketFeatureCards();
      if(link){const replacement=Array.from((link.matches('.market-feature')?features:rail)?.querySelectorAll('a')||[]).find(a=>a.hash===link.hash);
        (replacement||$('#shop-search')).focus({preventScroll:true});}
      revealCollection();catalogue();preview.refresh();
    });
  }
  const detailClass=$('[data-shop-classification-slot]');
  if(detailClass){
    let last=shopClassificationDetails(shopListing(slug));
    releaseBrowse=watchShopBrowseCatalogue(()=>{
      const product=shopListing(slug);
      if(!product||product.comingSoon){render();return;}
      const next=shopClassificationDetails(product);
      if(next!==last){detailClass.innerHTML=next;detailClass.hidden=!next;last=next;}
    });
  }
  const browse=$('[data-shop-browse]');if(browse)browse.onclick=()=>jumpToWorkspace('shop-collections');
  const buy=$('.shop-buy');
  if(buy){
    const displayedProduct=shopListing(slug);
    const total=document.createElement('div');total.className='deal-estimate';
    buy.querySelector('button').before(total);
    const calculate=()=>{
      const quantity=shopCount(buy.quantity.value);
      if(!quantity){total.replaceChildren();return;}
      const rows=Q.offerRows([shopListingLine(displayedProduct,{quantity})]);
      const result=DukaanOffers.preview(rows),p=result.promotion;
      total.innerHTML=(p?`<strong>${shopMoney(p.total/100)} · ${t('Save ','وفّر ')}${shopMoney(p.saving/100)}</strong>${DukaanOffers.unitPrice(result,rows)}`:'')+DukaanOffers.goalMarkup(result,rows);
    };
    buy.quantity.addEventListener('input',calculate);window.addEventListener('dukaan-offers',calculate);
    releaseOffers=()=>window.removeEventListener('dukaan-offers',calculate);
    calculate();
    buy.onsubmit=async e=>{e.preventDefault();const quantity=shopCount(buy.quantity.value),status=buy.querySelector('[role=status]'),button=buy.querySelector('button');button.disabled=true;
      try{if(!quantity)throw Error('quantity');await saveShopLine(shopListingLine(displayedProduct,{quantity,note:buy.note.value}));if(!dead){status.innerHTML=`${t('Added to your bag.','أضيفت إلى سلّتك.')} <a href="#/shop/bag">${t('View quote bag','اعرض سلّة عرض السعر')}</a>`;}}
      catch(err){if(!dead)status.textContent=shopFailure(err);}finally{if(!dead)button.disabled=false;}
    };
  }
  const holder=$('[data-bag-body]');
  let bagPricesChanged=()=>{};
  const bagPrices=holder?watchNecklaceCatalogue(()=>bagPricesChanged(),()=>!!bag?.lines.some(l=>l.sku==='name-necklace')):null;
  function drawBag(message=''){
    if(dead||!holder)return;
    if(!bag.lines.length){holder.innerHTML=`<section class="shop-empty"><div>${bag.receipt?shopReceiptMarkup(bag.receipt):`<h2>${t('Your bag is empty','سلّتك فارغة')}</h2><p>${t('Choose products to collect them in one quote.','اختر منتجات واجمعها في عرض سعر واحد.')}</p>`}<a class="shop-btn" href="#/shop">${t('Explore products','تصفّح المنتجات')}</a></div><img src="shop-media/box-cobalt.webp" alt="" width="540" height="360"></section>`;return;}
    let totalMinor=0;
    const states=bag.lines.map(shopLineListingState),needsReview=states.some(s=>s!=='current');
    const noPrice=s=>s==='coming_soon' || s==='combination_unavailable' || s==='option_removed';
    const pricedLines=bag.lines.map(shopPricedNecklace),charges=Q.shopSetupCharges(pricedLines);
    const rows=pricedLines.map((l,i)=>{const p=shopLineProduct(l),rates=charges[i],price=rates.unit,subtotalMinor=shopLineTotalMinor(rates,l.quantity);totalMinor+=subtotalMinor;
      const available=states[i]!=='unavailable'&&states[i]!=='coming_soon',editable=available&&states[i]!=='replaced',name=esc(shopPair(p.name)),href=shopDesignPath(p.sku,l.id);
      const offer=states[i]==='current'?shopListing(p.sku):null;
      const regular=l.product?.regularUnit??(shopOnSale(offer)?offer.regularUnit:null);
      const previousUnit=Number.isFinite(regular)&&regular>p.unit?Q.shopLineRates({...l,product:{...p,unit:regular}}).unit:null;
      const edit=l.uvPlan?t('Edit print design','عدّل تصميم الطباعة'):l.spec?t('Edit design','عدّل التصميم'):t('Customise this item','خصّص هذه القطعة');
      const setup=rates.sharedWith==null?t('per piece + setup','للقطعة + التجهيز')+' <bdi>'+shopMoney(rates.setup)+'</bdi>':t('per piece · setup included in item ','للقطعة · التجهيز محسوب في البند ')+shopNumber(rates.sharedWith+1);
      return `<article class="bag-line" data-line="${esc(l.id)}"><img ${shopPhotoAttrs(p, shopListingImage(p), '96px')} alt=""><div>${available?`<a class="bag-title" href="${ServiceQuotes.productPath(lang,p.sku)}">${name}</a>`:`<strong class="bag-title">${name}</strong>`}
        ${l.uvPlan?`<p>${shopPair(Q.uvStocks[l.uvPlan.material])} · ${shopPair(Q.uvFinishes[l.uvPlan.finish])} ${l.uvPlan.text?' · '+esc(l.uvPlan.text):''}${l.uvPlan.fileName?' · '+esc(l.uvPlan.fileName):''}</p>`:l.spec?`<p class="bag-spec" dir="auto">${esc(shopDesignSummary(l))}</p>`:''}
        ${editable?`<a class="shop-inline" href="${href}">${edit}</a>`:states[i]==='replaced'?`<a class="shop-inline" href="${ServiceQuotes.productPath(lang,p.sku)}">${t('View updated product','اعرض المنتج المحدّث')}</a>`:''}${states[i]==='current'?'':`<p class="shop-status">${shopCatalogueNotice(states[i])}</p>`}
        <small class="bag-unit-price" ${noPrice(states[i])?'hidden':''}>${shopOfferLabel(offer)} ${shopUnitPrices(price,previousUnit)} ${setup}${rates.review?' · '+t('Studio estimate','تقدير الاستوديو'):''}</small>${l.sku==='name-necklace'?`<small id="chain-stock-${esc(l.id)}" class="chain-inventory" data-bag-chain-stock role="status" hidden></small>`:''}<div class="bag-edit"><label>${t('Quantity','الكمية')}<input data-qty ${l.sku==='name-necklace'?`aria-describedby="chain-stock-${esc(l.id)}"`:''} inputmode="numeric" maxlength="5" value="${l.quantity}" required></label><label>${t('Delivery or packing notes','ملاحظات التوصيل أو التغليف')}<input data-note dir="auto" maxlength="240" value="${esc(l.note)}"></label></div>${states[i]==='current'&&collectionOpen('gifts')?`<div class="bag-box-actions"><button type="button" data-send-to-box="move">${t('Move to gift box','انقل إلى صندوق الهدايا')}</button><button type="button" data-send-to-box="copy">${t('Copy to gift box','انسخ إلى صندوق الهدايا')}</button></div>`:''}<button type="button" data-remove>${t('Remove item','حذف القطعة')}</button></div><strong data-line-total>${noPrice(states[i])?'—':shopMoney(subtotalMinor/100)}</strong></article>`;}).join('');
    holder.innerHTML=`<form class="bag-layout"><section class="bag-products">${rows}<a class="shop-inline" href="#/shop">${t('Add more products','أضف منتجات أخرى')}</a></section><section class="bag-checkout"><h2>${t('Request your quote','اطلب عرض السعر')}</h2><small>${t('Sample total incl. setup','تقدير شامل التجهيز')}</small><strong data-bag-total>${states.some(noPrice)?'—':shopMoney(totalMinor/100)}</strong><p>${t('The team will confirm availability, artwork and delivery in your quote.','يؤكّد الفريق التوافر والتصميم والتوصيل في عرض السعر.')}</p>
      <small>${studioAccess.privacy()}</small><p class="chain-inventory" data-bag-stock-issue role="status" hidden></p>
      ${states.includes('changed')?`<button type="button" class="shop-btn light" data-shop-catalogue-review>${t('Update item details and prices','حدّث تفاصيل القطع وأسعارها')}</button>`:''}
      <label>${L().name}<input name="name" autocomplete="name" maxlength="150" dir="auto" value="${esc(shopContact.name)}" required></label><label>${L().email}<input name="email" type="email" autocomplete="email" dir="ltr" maxlength="254" value="${esc(shopContact.email)}" required></label>${shopPartnerField()}<label>${t('Order notes (optional)','ملاحظات الطلب (اختياري)')}<textarea name="details" maxlength="5000" dir="auto">${esc(shopContact.details)}</textarea></label><button type="submit" class="shop-btn" ${shopSending||needsReview?'disabled':''}>${t('Request quote','اطلب عرض سعر')}</button><p class="shop-status" role="status">${esc(message|| (needsReview?shopFailure(Error('catalogue_changed')):''))}</p></section></form>`;
    if(bag.receipt)holder.insertAdjacentHTML('beforeend',shopReceiptMarkup(bag.receipt,true));
    const form=holder.querySelector('form'),rowsEls=[...form.querySelectorAll('[data-line]')];
    const deals=document.createElement('div');deals.className='deal-summary';
    const final=form.querySelector('[data-bag-total]'),label=final.previousElementSibling;
    label.before(deals);
    deals.onclick=e=>{
      const more=e.target.closest('[data-deal-index]');if(!more||shopSending)return;
      const field=rowsEls[Number(more.dataset.dealIndex)]?.querySelector('[data-qty]');
      if(!field||!shopCount(field.value))return;
      field.value=String(shopCount(field.value)+Number(more.dataset.add));
      field.dispatchEvent(new Event('input',{bubbles:true}));field.focus({preventScroll:true});
    };
    let offerStamp='';
    const status=form.querySelector('.bag-checkout .shop-status');let writes=Promise.resolve(),problem=null;
    function snapshot(){return rowsEls.map(row=>({id:row.dataset.line,quantity:shopCount(row.querySelector('[data-qty]').value),note:row.querySelector('[data-note]').value.trim()}));}
    function updateTotals(){
      const inputs=snapshot();let subtotal=0,valid=true;
      const stocks=shopChainStockRows(inputs.map((input,i)=>({...bag.lines[i],quantity:input.quantity||0})));
      inputs.forEach((l,i)=>{const old=bag.lines.find(x=>x.id===l.id),el=rowsEls[i];if(!old)return;
        const stock=stocks.get(l.id),qty=el.querySelector('[data-qty]');
        const trouble=!l.quantity?shopFailure(Error('quantity')):shopChainStockExceeded(stock)?shopChainStockMessage(stock):'';
        qty.setCustomValidity(trouble);qty.setAttribute('aria-invalid',String(Boolean(trouble)));
        showShopChainStock(el.querySelector('[data-bag-chain-stock]'),stock);
        const r=charges[i],line=l.quantity==null||noPrice(states[i])?null:shopLineTotalMinor(r,l.quantity);
        el.querySelector('[data-line-total]').textContent=line==null?'—':shopMoney(line/100);if(line===null)valid=false;else subtotal+=line;
      });
      const rows=Q.offerRows(pricedLines.map((line,i)=>({...line,quantity:inputs[i].quantity||0})),charges);
      const email=form.elements.email.value;
      const result=valid&&!needsReview?DukaanOffers.preview(rows,0,email):null;
      offerStamp=Q.promotionStamp(result?.promotion);
      final.textContent=valid?shopMoney((result?.total??subtotal)/100):'—';
      const firstGift=result?.promotion?.giftSku;
      label.textContent=firstGift?t('Subtotal before delivery','المجموع قبل التوصيل'):result?.promotion?.delivery?t('Total including delivery','الإجمالي مع التوصيل'):t('Sample total incl. setup','تقدير شامل التجهيز');
      form.elements.details.placeholder=firstGift?t('Add your delivery area so we can confirm the fee.','أضف منطقتك لنحدد رسوم التوصيل.'):'';
      const markup=result?DukaanOffers.summary(result,rows,true,email):'';
      if(markup!==deals._markup){deals.innerHTML=markup;deals._markup=markup;}
      const shortage=[...stocks.values()].find(shopChainStockExceeded);
      showShopChainStock(form.querySelector('[data-bag-stock-issue]'),shortage);
      form.querySelector('[type=submit]').disabled=shopSending||needsReview||!valid||!!shortage;
    }
    onRewards=()=>{
      if(!form.isConnected||shopSending)return;
      const email=form.elements.email,member=DukaanOffers.customer();
      const name=form.elements.name;
      if(member?.name&&!name.value&&!name.dataset.edited){name.value=shopContact.name=name.dataset.auto=member.name;}
      if(!member&&name.dataset.auto===name.value){shopContact.name=name.value='';delete name.dataset.auto;}
      if(member&&!email.value&&!email.dataset.edited){email.value=member.email;shopContact.email=email.value;email.dataset.auto=member.email;}
      if(!member&&email.dataset.auto===email.value){shopContact.email=email.value='';delete email.dataset.auto;}
      updateTotals();
    };
    onRewards();
    updateTotals();
    function reportEditError(err){
      status.textContent=shopFailure(err);
      if(err?.message==='stale'){
        const reload=document.createElement('button');
        reload.type='button';reload.className='shop-inline';reload.textContent=t('Reload bag','أعد تحميل السلّة');
        reload.onclick=async()=>{try{bag=await getShopBag();drawBag();}catch(e){status.textContent=shopFailure(e);}};
        status.append(' ',reload);
      }
    }
    function saveEdits(){
      const inputs=snapshot();writes=writes.then(async()=>{
        if(problem)throw problem;
        const edits=inputs.filter(l=>l.quantity&&bag.lines.some(x=>x.id===l.id&&(x.quantity!==l.quantity||x.note!==l.note)));
        if(!edits.length)return;
        bag=await changeShopBag(lines=>{for(const l of edits){const row=lines.find(x=>x.id===l.id),old=bag.lines.find(x=>x.id===l.id);
          if(!row||row.stamp!==old.stamp)throw Error('stale');Object.assign(row,l,{stamp:crypto.randomUUID()});}},bag.revision);
      }).catch(err=>{problem=err;reportEditError(err);});return writes;
    }
    const revisions=()=>bag.lines.filter(l=>l.sku==='name-necklace').map(l=>shopListing(shopLineSku(l))?.revision??'hidden').join('|');
    const displayed=revisions();
    bagPricesChanged=async()=>{
      if(dead||shopSending||!form.isConnected)return;
      if(revisions()===displayed){updateTotals();return;}
      await writes;if(dead||problem||!form.isConnected)return;
      const focused=document.activeElement,qty=focused?.matches('[data-qty]'),note=focused?.matches('[data-note]');
      if(qty&&!shopCount(focused.value)){focused.addEventListener('blur',()=>bagPricesChanged(),{once:true});return;}
      const id=focused?.closest('[data-line]')?.dataset.line,field=focused?.name;
      drawBag();
      if(!form.contains(focused))return;
      const next=id?holder.querySelector(`[data-line="${CSS.escape(id)}"] ${qty?'[data-qty]':note?'[data-note]':'.shop-inline'}`):holder.querySelector('form').elements.namedItem(field||'');
      next?.focus?.({preventScroll:true});
    };
    for(const row of rowsEls){for(const input of row.querySelectorAll('input')){input.oninput=()=>{updateTotals();saveEdits();};}
      for(const button of row.querySelectorAll('[data-send-to-box]'))button.onclick=async()=>{
        if(shopSending||form.inert)return;
        const qty=row.querySelector('[data-qty]');if(!qty.reportValidity())return;
        form.inert=true;
        try{
          await saveEdits();if(problem)return;
          const box=await getShopBag('box');
          await sendBagLineToBox(row.dataset.line,bag.revision,box.revision,button.dataset.sendToBox);
          if(!dead){boxReviewOnReturn=true;location.hash=boxPath;}
        }catch(err){if(!dead)reportEditError(err);}
        finally{form.inert=false;}
      };
      row.querySelector('[data-remove]').onclick=async()=>{try{await writes;const id=row.dataset.line,stamp=bag.lines.find(x=>x.id===id)?.stamp;
        bag=await changeShopBag(lines=>{const pos=lines.findIndex(x=>x.id===id);if(pos<0||lines[pos].stamp!==stamp)throw Error('stale');lines.splice(pos,1);},bag.revision);drawBag();}
        catch(err){reportEditError(err);}};
    }
    form.elements.partnerCode.oninput=e=>{updateShopPartnerCode(e.target.value);DukaanOffers.partnerChanged();updateTotals();};
    for(const key of ['name','email','details'])form.elements[key].oninput=e=>{
      if(key==='name')e.target.dataset.edited='yes';
      shopContact[key]=e.target.value;
      if(key==='email'){e.target.dataset.edited='yes';updateTotals();}
    };
    const review=form.querySelector('[data-shop-catalogue-review]');
    if(review)review.onclick=async()=>{
      review.disabled=true;
      try{await saveEdits();if(problem)return;bag=await reviewShopCatalogueChanges(bag);drawBag(t('Review your updated items and total.','راجع القطع وإجماليها بعد التحديث.'));}
      catch(err){reportEditError(err);}finally{review.disabled=false;}
    };
    form.onsubmit=async e=>{
      e.preventDefault();if(shopSending||needsReview||!form.reportValidity())return;await saveEdits();if(problem||shopSending||shopChainStockBlocked(bag.lines))return;
      const order=bag,language=lang,requestedAt=Date.now();shopSending=true;form.querySelector('[type=submit]').disabled=true;
      let submitted='';
      try{
        const current=await getShopBag(),shown=rowsEls.map(row=>row.dataset.line);
        if(current.revision!==order.revision||current.lines.length!==shown.length||current.lines.some((l,i)=>l.id!==shown[i])){
          bag=current;drawBag(t('Your bag changed on this device. Review the items and submit again.','تغيّرت سلّتك على هذا الجهاز. راجع القطع ثم أرسل الطلب مجدداً.'));return;
        }
        const confirmation=await postShopOrder(order,{...shopContact,email:form.elements.email.value,partnerCode:form.elements.partnerCode.value,offerStamp},language);
        submitted=confirmation.id;
        window.dukaanJourney?.('quote');
        bag=await finishShopBag(order,submitted,requestedAt,confirmation.promotion);
        DukaanOffers.refresh().catch(()=>{});
        Object.assign(shopContact,{name:'',email:'',details:''});
        if(!dead){
          drawBag(bag.receipt?.id===submitted?'':t('Quote requested','تم طلب عرض السعر')+' · '+submitted);
          holder.querySelector('[data-bag-receipt-heading]')?.focus({preventScroll:true});
        }
      }catch(err){if(!dead){
        if(err.message==='chain_stock')drawBag(shopChainStockBlocked(bag.lines)?'':shopFailure(err));
        else if(['catalogue_changed','coming_soon','availability_changed','offer_changed'].includes(err.message))drawBag(shopFailure(err));
        else status.textContent=submitted?t('Enquiry received. Reference ','تم استلام الطلب. الرقم المرجعي ')+submitted:['catalogue','partner_code','partner_changed','partner_locked'].includes(err.message)?shopFailure(err):t('Your bag is saved. We could not submit the request. Please try again.','سلّتك محفوظة. تعذّر إرسال الطلب، حاول مجدداً.');
      }}
      finally{
        shopSending=false;
        if(dead&&location.hash==='#/shop/bag')render();
        else if(form.isConnected)updateTotals();
        else{const live=holder.querySelector('.bag-checkout [type=submit]');if(live)live.disabled=bag.lines.some(l=>shopLineListingState(l)!=='current')||shopChainStockBlocked(bag.lines);}
      }
    };
  }
  let onRewards=()=>{};
  if(holder){
    const refresh=()=>onRewards();
    window.addEventListener('dukaan-offers',refresh);
    releaseOffers=()=>window.removeEventListener('dukaan-offers',refresh);
    getShopBag().then(v=>{bag=v;drawBag();bagPrices.refresh().catch(()=>{});}).catch(e=>{if(!dead)holder.textContent=shopFailure(e);});
  }
  return ()=>{dead=true;releaseOffers?.();releaseBrowse?.();bagPrices?.dispose();releasePhoto?.();releaseGallery?.();releaseDepth?.();preview?.dispose();};
}
