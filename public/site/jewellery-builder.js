const jewelleryStyleLabels=ServiceQuotes.necklaceChoiceLabels;
const jewelleryOptions = {
  latinFont:ServiceQuotes.latinFonts, arabicFont:ServiceQuotes.arabicFonts, chainStyle:ServiceQuotes.chainStyles,
  product: { 'name-necklace': ['Name necklace','قلادة باسمك'] },
  metal:ServiceQuotes.metalColours, finish:ServiceQuotes.necklaceFinishes, material:ServiceQuotes.giftMaterials('name-necklace')
};
const jewellerySizes = {
  chainLength:{ values:['40','45','50'], label:['Necklace length','طول القلادة'], unit:['cm','سم'] },
  pendantSize:{ values:['25','32','40'], label:['Pendant size','مقاس التعليقة'], unit:['mm','مم'] },
  neckCircumference:{ label:['Neck circumference','محيط الرقبة'], unit:['cm','سم'] }
};
function jewelleryNeckValue(value) {
  const raw=String(value ?? '').trim();
  if (!raw) return null;
  const normalized=raw.replace(/\s*(?:cm|سم)$/iu,'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660))
    .replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0)).replace(/[٫،,]/g,'.');
  if (!/^\d{1,3}(?:\.\d{0,2})?$/.test(normalized)) return undefined;
  const cm=Number(normalized);
  return cm>=10 && cm<=100 ? cm : undefined;
}
function jewelleryNumber(value) {
  return new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA',{maximumFractionDigits:2}).format(value);
}
function jewelleryLabel(key,code,options) {
  const locale=lang==='ar' ? 1 : 0, size=Object.hasOwn(jewellerySizes,key) ? jewellerySizes[key] : null;
  if (key==='neckCircumference') {
    const cm=jewelleryNeckValue(code);
    return typeof cm==='number' ? jewelleryNumber(cm)+' '+size.unit[locale] : undefined;
  }
  if(key==='chainLength' && ServiceQuotes.chainCombinationLength(code))return studioPair(ServiceQuotes.chainLengthLabels(code));
  if (size?.values?.includes(String(code))) return jewelleryNumber(Number(code))+' '+size.unit[locale];
  return options?.[key]?.[code]?.label?.[locale]??jewelleryOptions[key]?.[code]?.[locale];
}
const jewelleryDefault=()=>({ ...ServiceQuotes.necklaceDefaults, name:'', material:'steel', metal:'gold', finish:'polished', chainLength:'45', pendantSize:'32', neckEntry:'', neckCm:null, view:'pendant', quantity:1, pose:null });
const jewelleryState=jewelleryDefault();

function studioBuilderLinks(active) {
  const tr=studioText;
  return `<nav class="builder-switch" aria-label="${tr('Design studios','استوديوهات التصميم')}">
    <a href="#/builder" ${active==='gift' ? 'aria-current="page"' : ''}>${tr('Gift studio','استوديو الهدايا')}</a>
    <a href="#/jewellery" ${active==='jewellery' ? 'aria-current="page"' : ''}>${tr('Name necklaces','قلائد الأسماء')}</a>
  </nav>`;
}

function necklaceQuantity(raw,limit=100000) {
  const text=String(raw??'').trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
  const n=Number(text);
  return /^\d+$/.test(text) && n>0 && n<=limit?n:null;
}
function necklaceEstimate(spec,product,quantity) {
  if(!product || !quantity || !spec?.material || !spec.finish || !spec.chainLength || !spec.pendantSize || necklaceHasMissingChoice(spec,product.necklaceOptions))return null;
  const {setup,unit}=ServiceQuotes.shopLineRates({sku:'name-necklace',spec,quantity,product});
  return {setup,unit,total:(Math.round(unit*100)*quantity+Math.round(setup*100))/100};
}
function necklaceFeePrice(minor) {
  return new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR',signDisplay:'always',minimumFractionDigits:0,maximumFractionDigits:2}).format(minor/100);
}
function necklaceEstimateDetail(amount,quantity) {
  return shopMoney(amount.unit)+' × '+jewelleryNumber(quantity)+' + '+shopMoney(amount.setup)+' '+studioText('setup','للتجهيز');
}
function setNecklaceCombination(s,rows) {
  if(!rows?.length)return;
  const inStock=rows.filter(row=>row.stock!==0);
  if(inStock.length)rows=inStock;
  const row=rows.find(r=>r.length===s.chainLength && r.metal===s.metal && r.finish===s.finish)
    ||rows.find(r=>r.length===s.chainLength && r.metal===s.metal)||rows.find(r=>r.length===s.chainLength)
    ||rows.find(r=>r.metal===s.metal && r.finish===s.finish)||rows[0];
  Object.assign(s,{chainLength:row.length,metal:row.metal,finish:row.finish});
}
function initialiseNecklaceChain(s,product,editing) {
  if(!product || s.chainChoiceReady)return;
  s.chainChoiceReady=true;
  if(editing)return;
  const offers=code=>ServiceQuotes.availableChainCombinations(product.necklaceOptions,code);
  const orderable=code=>offers(code)?.some(row=>row.stock!==0)??true;
  if(!orderable(s.chainStyle)){
    const next=Object.keys(ServiceQuotes.necklaceChoicesFor(product.necklaceOptions).chainStyle).find(orderable);
    if(next)s.chainStyle=next;
  }
  setNecklaceCombination(s,offers(s.chainStyle));
}
function necklaceCombinationPicker(s,rows) {
  const tr=studioText,lengths=[...new Set(rows.map(r=>r.length))],finishes=rows.filter(r=>r.length===s.chainLength);
  const lengthsHtml=lengths.map(length=>`<label class="gift-option"><input type="radio" name="chainLength" value="${length}" ${length===s.chainLength?'checked':''}><span><strong>${esc(jewelleryLabel('chainLength',length))}</strong></span></label>`).join('');
  const finishesHtml=finishes.map(row=>{
    const count=Number.isSafeInteger(row.stock)?`<small class="chain-inventory" data-chain-finish-stock data-available="${row.stock}">${esc(shopChainStockCount(row.stock))}</small>`:'';
    return `<label class="gift-option"><input type="radio" name="chainCombination" value="${row.metal}|${row.finish}" ${row.metal===s.metal&&row.finish===s.finish?'checked':''}><span><i aria-hidden="true" data-metal-sample="${row.metal}" data-sheen-sample="${row.finish}"></i><strong>${esc(jewelleryLabel('metal',row.metal))} · ${esc(jewelleryLabel('finish',row.finish))}</strong><bdi class="necklace-option-price">${esc(shopMoney(row.priceMinor/100))}</bdi>${count}</span></label>`;
  }).join('');
  if(!rows.length)return `<p class="necklace-hint" role="status">${tr('This chain has no available combinations. Choose another chain style.','لا تتوفر خيارات لهذه السلسلة حالياً. اختر نمط سلسلة آخر.')}</p>`;
  return `<fieldset class="gift-choice necklace-choices necklace-sizing"><legend>${tr('Necklace length','طول القلادة')}</legend><div class="gift-options">${lengthsHtml}</div><p class="necklace-hint">${tr('Measured end to end, including the pendant.','يُقاس الطول من طرف إلى آخر ويشمل التعليقة.')}</p></fieldset>
    ${finishes.length?`<fieldset class="gift-choice necklace-choices necklace-combination-options"><legend>${tr('Chain finish and price','تشطيب السلسلة وسعرها')}</legend><div class="gift-options">${finishesHtml}</div><p class="necklace-hint">${tr('Each price covers one chain in this length and finish.','يشمل كل سعر سلسلة واحدة بهذا الطول والتشطيب.')}</p></fieldset>`:''}`;
}
function necklaceStyleChoices(key,s) {
  const chain=key==='chainStyle',arabic=key==='arabicFont';
  const tiles=Object.entries(ServiceQuotes.necklaceChoicesFor(s.necklaceOptions)[key]).map(([code,names])=>{
    let sample;
    if(chain) {
      const option=s.necklaceOptions?.chainStyle?.[code];
      if(option?.photoKey)sample=`<img src="${DukaanChainPhoto.url('photo',option.photoKey)}" loading="lazy" decoding="async" width="240" height="96" alt="" class="necklace-stock-sample">`;
      else if(option)sample=`<canvas data-custom-chain="${code}" width="240" height="96" aria-hidden="true" class="necklace-chain-sample"></canvas><small class="chain-thumbnail-error" hidden>${studioText('Preview unavailable','المعاينة غير متاحة')}</small>`;
      else sample=`<img src="products/chains/${code}.webp" width="240" height="88" alt="" class="necklace-chain-sample">`;
    } else {
      const family=ServiceQuotes.necklaceFontFamily(arabic?null:code,arabic?code:null,s.necklaceOptions);
      sample=`<bdi class="necklace-font-sample" data-font-script="${key}" lang="${arabic?'ar':'en'}" dir="${arabic?'rtl':'ltr'}" aria-hidden="true" style="font-family:${esc(family)}">${arabic?'نور':'Noor'}</bdi>`;
    }
    const soldOut=chain && ServiceQuotes.availableChainCombinations(s.necklaceOptions,code)?.length===0;
    return `<label class="gift-option"><input type="radio" name="${key}" value="${code}" ${s[key]===code?'checked':''} ${soldOut?'disabled':''}>
      <span>${sample}<strong>${esc(studioPair(names))}</strong><small class="necklace-option-price" data-style-price="${key}" data-price-code="${code}"></small></span></label>`;
  }).join('');
  return `<fieldset data-necklace-choices="${key}" class="gift-choice necklace-choices necklace-design-choices ${chain?'necklace-chain-choices':'necklace-font-choices'}">
    <legend>${studioPair(jewelleryStyleLabels[key])}</legend><div class="gift-options">${tiles}</div></fieldset>`;
}

function jewelleryPage(shop) {
  const s=shop?.state||jewelleryState, tr=studioText;
  s.necklaceOptions=shop?.product.necklaceOptions??shopListing(shop?.product.sku||'name-necklace')?.necklaceOptions;
  initialiseNecklaceChain(s,shop?.product??shopListing('name-necklace'),shop?.editing);
  ServiceQuotes.registerNecklaceFonts(s.necklaceOptions);
  function choices(key,title) {
    return `<fieldset class="gift-choice necklace-choices necklace-${key}"><legend>${title}</legend><div class="gift-options">${
      Object.keys(jewelleryOptions[key]).map(code=>`<label class="gift-option">
        <input type="radio" name="${key}" value="${code}" ${s[key]===code ? 'checked' : ''}>
        <span><i aria-hidden="true" data-metal-sample="${key==='metal' ? code : s.metal}" data-sheen-sample="${key==='finish' ? code : 'polished'}"></i>
        <strong>${jewelleryLabel(key,code)}</strong></span></label>`).join('')}</div></fieldset>`;
  }
  const styleChoices=key=>necklaceStyleChoices(key,s);
  const previewLink=`<button type="button" class="necklace-fit-link necklace-preview-link" data-see-necklace>${tr('View my necklace','شاهد قلادتي')}</button>`;
  function fitChoice(key,hint) {
    const size=jewellerySizes[key];
    return `<fieldset class="gift-choice necklace-choices necklace-sizing" aria-describedby="hint-${key}">
      <legend>${tr(...size.label)}</legend><div class="gift-options">${size.values.map(value=>`<label class="gift-option">
        <input type="radio" name="${key}" value="${value}" ${s[key]===value?'checked':''}>
        <span><strong>${jewelleryLabel(key,value)}</strong></span></label>`).join('')}</div>
      <p class="necklace-hint" id="hint-${key}">${hint}</p></fieldset>`;
  }
  const sample=tr('Noor','نور'), neckValue=jewelleryNeckValue(s.neckEntry);
  return `<main class="gift-studio jewellery-studio" data-jewellery-builder data-edition="jewellery">
    ${shop?shop.navigation():studioNavigation()}
    <header class="gift-heading gift-shell"><div class="builder-heading-links"><a href="#/service/gifts" class="jewellery-service-link">${tr('Custom gifts & jewellery','الهدايا والمجوهرات المخصّصة')}</a>${shop?shop.back():studioBuilderLinks('jewellery')}</div>
      <h1>${shop?esc(shopPair(shop.product.name)):tr('Name necklace','قلادة باسمك')}<span aria-hidden="true">.</span></h1>
      <p>${tr('Pair your lettering with a chain, rotate the necklace in 3D, or try it on with a photo or your camera.','اختر خطّ اسمك والسلسلة التي تناسبه، ثم دوّر القلادة في المعاينة ثلاثية الأبعاد أو جرّبها على صورة أو بالكاميرا.')}</p>
      ${workspaceNavigation([['necklace-stage','Try on','التجربة'],['necklace-editor','Name and lettering','الاسم والخط'],['necklace-fit-options','Chain and fit','السلسلة والمقاس'],['necklace-order','Quantity and quote','الكمية والتسعير']])}
    </header>
    <div class="gift-workspace gift-shell">
      <section class="gift-preview-panel necklace-stage" id="necklace-stage" aria-label="${tr('Necklace preview','معاينة القلادة')}">
        <div class="gift-stage-heading"><div class="necklace-view-picker" role="group" aria-label="${tr('Preview framing','إطار المعاينة')}">
          <button type="button" data-necklace-view="pendant" aria-pressed="${s.view==='pendant'}">${tr('Pendant','التعليقة')}</button>
          <button type="button" data-necklace-view="whole" aria-pressed="${s.view==='whole'}" aria-label="${tr('Full necklace','القلادة كاملة')}"><span class="necklace-tab-long">${tr('Full necklace','القلادة كاملة')}</span><span class="necklace-tab-short">${tr('Full','كاملة')}</span></button>
          <button type="button" data-necklace-view="neck" aria-pressed="${s.view==='neck'}">${tr('On neck','على الرقبة')}</button>
          <button type="button" data-necklace-view="photo" aria-pressed="${s.view==='photo'}">${tr('Photo','صورة')}</button>
          <button type="button" data-necklace-view="camera" aria-pressed="${s.view==='camera'}">${tr('Camera','كاميرا')}</button></div>
          <span class="gift-finish-chip" data-necklace-chip></span></div>
        <div class="necklace-compact-total" aria-hidden="true"><small>${tr('Estimate','السعر التقديري')}</small><bdi data-necklace-compact-price>—</bdi></div>
        ${necklacePhotoSurface(tr)}
        ${necklaceCameraSurface(tr)}
        <div class="gift-surface necklace-surface" data-necklace-surface role="group" tabindex="0" aria-label="${tr('Rotate your necklace','دوّر قلادتك')}" aria-describedby="necklace-gesture necklace-keys">
          <div class="necklace-lettering" data-letter-fallback dir="auto"></div></div>
        <div class="necklace-stock-layer" data-stock-layer tabindex="-1" hidden></div>
        <div class="gift-stage-foot"><div class="necklace-stage-caption"><small data-stock-model-hint hidden></small><strong class="chain-photo-caption" data-stock-caption hidden>${tr('Original chain finish','تشطيب السلسلة الأصلي')}</strong><small class="necklace-sample" data-necklace-sample>${tr('Sample name','اسم توضيحي')}</small>
          <span class="necklace-reference" data-fit-caption hidden><strong data-fit-readout></strong>
            <span data-neck-reference></span><span data-neck-opening hidden>${tr('Open at the back','مفتوحة من الخلف')}</span></span>
          <span class="gift-gesture" id="necklace-gesture">${tr('Drag to rotate','اسحب للتدوير')}</span></div>
          <div class="gift-camera necklace-camera" data-view-controls>
            <button type="button" data-turn="left" aria-label="${tr('Rotate left','تدوير لليسار')}"><span class="turn-label">${tr('Left','يسار')}</span><span class="turn-short" aria-hidden="true">↶</span></button>
            <button type="button" data-turn="front" aria-label="${tr('Front view','الواجهة الأمامية')}"><span class="turn-label">${tr('Front view','الواجهة الأمامية')}</span><span class="turn-short" aria-hidden="true">${tr('Front','الأمام')}</span></button>
            <button type="button" data-turn="right" aria-label="${tr('Rotate right','تدوير لليمين')}"><span class="turn-label">${tr('Right','يمين')}</span><span class="turn-short" aria-hidden="true">↷</span></button>
          </div><button class="chain-return" data-return-chain type="button" hidden>${tr('Back to necklace','العودة إلى القلادة')}</button>${necklacePhotoTools()}${necklaceCameraTools(tr)}</div>
        <span class="gift-sr" id="necklace-keys">${tr('Use the arrow keys to rotate or tilt. Press Home for the front view.','استخدم مفاتيح الأسهم للتدوير والإمالة ومفتاح البداية لعرض الواجهة الأمامية.')}</span>
      </section>
      <form class="gift-editor necklace-editor" id="necklace-editor">
        <div class="necklace-price-bar" aria-live="polite" aria-atomic="true">
          <div><small>${tr('Estimated total','المجموع التقديري')}</small><strong data-necklace-total><bdi>—</bdi></strong></div>
          <span data-necklace-calculation></span>
        </div>
        <section class="gift-block necklace-inscription"><h2><label for="necklace-name">${tr('Name on the pendant','الاسم على التعليقة')}</label></h2>
          <input type="text" id="necklace-name" name="inscription" dir="auto" autocomplete="off" spellcheck="false" maxlength="60" required
            aria-describedby="necklace-name-hint" placeholder="${sample}" value="${esc(s.name)}">
          <p class="necklace-hint" id="necklace-name-hint">${tr('Write in English, Arabic, or both. Choose a lettering style for each language.','اكتب الاسم بالإنجليزية أو العربية أو باللغتين معاً، واختر خطاً لكل لغة.')}</p>
          ${styleChoices('latinFont')}${styleChoices('arabicFont')}<p class="necklace-hint">${tr('Lettering fees apply only to the scripts you use in the name.','تُحتسب رسوم الخطوط المستخدمة في الاسم فقط.')}</p>${previewLink}
        </section>
        <section class="gift-block necklace-fit-block" id="necklace-fit-options">
          ${styleChoices('chainStyle')}<div data-chain-pattern-link>${previewLink}</div>
          <div class="chain-media-actions" data-chain-media-actions hidden>
            <button type="button" data-show-stock-photo hidden>${tr('See my name on the chain photo','شاهد اسمي على صورة السلسلة')}</button>
            <button type="button" data-show-stock-model hidden>${tr('View chain in 3D','اعرض السلسلة ثلاثية الأبعاد')}</button>
            <p data-stock-model-note role="status" hidden></p><button type="button" data-retry-stock-model hidden>${tr('Retry 3D preview','أعد تحميل المعاينة ثلاثية الأبعاد')}</button>
          </div>
          <div class="necklace-measurement">
            <label for="neck-circumference">${tr('Your neck circumference','محيط رقبتك')} <small>${tr('Optional','اختياري')}</small></label>
            <div class="necklace-measure-row"><div class="necklace-amount">
              <input id="neck-circumference" name="neckCircumference" type="text" inputmode="decimal" dir="auto" autocomplete="off"
                spellcheck="false" aria-describedby="neck-unit neck-measure-hint neck-measure-error" placeholder="${tr('e.g. 38.5','مثلاً ٣٨٫٥')}"
                value="${esc(typeof neckValue==='number'?jewelleryNumber(neckValue):s.neckEntry)}"><span id="neck-unit">${tr('cm','سم')}</span></div>
              <button class="necklace-fit-link" type="button" data-reset-neck hidden>${tr('Use sample neck','استخدم النموذج التوضيحي')}</button></div>
            <p class="necklace-hint" id="neck-measure-hint">${tr('Measure around the base of your neck with a soft tape. Leave blank to use the 34 cm sample.','قِس محيط قاعدة رقبتك بشريط قياس مرن. اترك الحقل فارغاً لاستخدام النموذج بمحيط ٣٤ سم.')}</p>
            <p class="necklace-hint necklace-measure-error" id="neck-measure-error" role="status" hidden></p>
          </div>
          <div data-chain-standard-length>${fitChoice('chainLength',tr('Measured end to end, including the pendant.','يُقاس الطول من طرف إلى آخر ويشمل التعليقة.'))}</div>
          <div data-chain-combinations hidden></div>
          <div class="necklace-fit-response" data-fit-response hidden>
            <p role="status" data-fit-status></p>
            <button class="necklace-fit-link" type="button" data-show-opening aria-controls="necklace-stage" hidden>${tr('View the opening from behind','شاهد الفتحة من الخلف')}</button>
          </div>
          ${fitChoice('pendantSize',tr('The longest side of the lettering, excluding the attachment rings.','طول الضلع الأكبر للاسم، من دون حلقات التثبيت.'))}
          <button class="necklace-fit-link" type="button" data-show-fit aria-controls="necklace-stage">${tr('Preview the fit on a display neck','عاين مقاس القلادة على نموذج رقبة')}</button>
          <p class="necklace-hint">${tr('The model estimates where your pendant will sit. Individual fit varies.','يعرض النموذج موضع التعليقة بشكل تقريبي. يختلف المقاس الفعلي من شخص إلى آخر.')}</p>
        </section>
        ${necklacePhotoPanel(tr)}
        <section class="gift-block"><label>${tr('Base metal','المعدن الأساسي')}<select name="material" id="necklace-material">${Object.entries(jewelleryOptions.material).map(([code,label])=>`<option value="${code}" ${code===s.material?'selected':''}>${tr(...label)}</option>`).join('')}</select></label>${choices('metal',tr('Metal colour','لون المعدن'))}</section>
        <section class="gift-block" data-standard-finish>${choices('finish',tr('Surface finish','تشطيب السطح'))}
          <p class="necklace-hint" data-sheen-note></p></section>
        <section class="gift-block gift-order" id="necklace-order"><label>${tr('Quantity','الكمية')}
          <input id="necklace-qty" name="quantity" type="text" inputmode="numeric" maxlength="${shop?5:6}" aria-describedby="necklace-stock" required value="${esc(s.quantity)}"></label>
          <p class="necklace-hint chain-inventory" data-necklace-stock id="necklace-stock" role="status" hidden></p>
          <div class="shop-editor-price"><small>${tr('Total including setup','المجموع شاملاً التجهيز')}</small><strong data-shop-price>—</strong></div><p class="shop-editor-status" data-shop-issue role="status"></p>
          <div class="studio-order-actions">${shop?'':studioBagButton()}<button class="gift-submit${shop?'':' studio-single-quote'}" type="submit">${shop?shop.action():tr('Quote this necklace only','عرض سعر لهذه القلادة فقط')}</button></div>
          <p>${tr('This is a design preview. We’ll confirm the material, dimensions and price for your necklace.','هذه معاينة للتصميم. سنؤكد معك خامة القلادة ومقاسها وسعرها.')}</p>
        </section>
      </form>
    </div>${footer()}</main>`;
}

function bindJewelleryBuilder(shop) {
  const host=document.querySelector('#necklace-stage'), form=document.querySelector('#necklace-editor');
  const s=shop?.state||jewelleryState, tr=studioText, sample=tr('Noor','نور'), input=form.elements.inscription;
  const measurement=form.elements.neckCircumference;
  const add=form.querySelector('[data-studio-bag]');
  let alive=true, viewer, lastFit, photo, camera, drawChain, drawModel, stockPhoto, tileObserver;
  let tileJobs=0,tileQueue=[];
  const stockLayer=host.querySelector('[data-stock-layer]');
  const chainOption=()=>s.necklaceOptions?.chainStyle?.[s.chainStyle];
  const sku=shop?.product.sku||'name-necklace';
  let product=shopListing(sku);
  const standardLength=form.querySelector('[data-chain-standard-length]'),comboHost=form.querySelector('[data-chain-combinations]');
  const legacyLengthHtml=standardLength.innerHTML;
  let pickerKey;
  function syncCombinations(){
    const rows=ServiceQuotes.availableChainCombinations(s.necklaceOptions,s.chainStyle);
    const key=JSON.stringify([s.chainStyle,s.chainLength,s.metal,s.finish,rows]);
    if(key===pickerKey)return;
    pickerKey=key;
    const configured=rows!==null,focused=comboHost.contains(document.activeElement)?document.activeElement:null;
    if(configured && standardLength.firstElementChild)standardLength.replaceChildren();
    if(!configured && !standardLength.firstElementChild)standardLength.innerHTML=legacyLengthHtml;
    standardLength.hidden=configured;comboHost.hidden=!configured;
    form.querySelector('.necklace-metal').hidden=configured;form.querySelector('[data-standard-finish]').hidden=configured;
    for(const field of form.querySelectorAll('.necklace-metal input,[data-standard-finish] input')){
      field.disabled=configured;field.checked=field.value===s[field.name];
    }
    for(const field of standardLength.querySelectorAll('input'))field.checked=field.value===s.chainLength;
    comboHost.innerHTML=configured?necklaceCombinationPicker(s,rows):'';
    if(focused?.name)[...comboHost.querySelectorAll('input')].find(el=>el.name===focused.name && el.value===focused.value)?.focus({preventScroll:true});
  }
  function loadTiles(){
    while(alive && tileJobs<2 && tileQueue.length){
      const el=tileQueue.shift(),option=s.necklaceOptions?.chainStyle?.[el.dataset.customChain];
      if(!el.isConnected || !option?.modelKey)continue;
      tileJobs++;
      Promise.resolve().then(()=>drawModel(el,option,'gold')).then(ok=>{
        if(ok===false && el.isConnected)el.nextElementSibling.hidden=false;
      }).catch(()=>{if(el.isConnected)el.nextElementSibling.hidden=false;})
        .finally(()=>{tileJobs--;loadTiles();});
    }
  }
  function paintChains(){
    if(!drawChain || !alive)return;
    tileObserver?.disconnect();tileQueue=[];
    if('IntersectionObserver' in window)tileObserver=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        tileObserver.unobserve(entry.target);tileQueue.push(entry.target);
      }
      loadTiles();
    },{rootMargin:'120px'});
    for(const el of form.querySelectorAll('[data-custom-chain]')){
      const option=s.necklaceOptions.chainStyle[el.dataset.customChain];
      if(!option.modelKey)drawChain(el,option.profile,'gold');
      else if(tileObserver)tileObserver.observe(el);
      else tileQueue.push(el);
    }
    loadTiles();
  }

  function modelStatus() {
    const option=chainOption(),status=host.dataset.chainModel,unavailable=host.dataset.renderer==='lettering';
    const note=form.querySelector('[data-stock-model-note]'),retry=form.querySelector('[data-retry-stock-model]');
    const text=!option?.modelKey?'':unavailable?tr('3D viewing is unavailable on this device.','العرض ثلاثي الأبعاد غير متاح على هذا الجهاز.'):
      status==='error'?tr('The uploaded chain model could not be displayed.','تعذّر عرض نموذج السلسلة المرفوع.'):
      status==='loading'?tr('Loading the chain model…','جارٍ تحميل نموذج السلسلة…'):'';
    if(text!==note.textContent)note.textContent=text;
    const hint=host.querySelector('[data-stock-model-hint]');
    const withoutMesh=option?.modelKey && status==='error';
    const showHint=!s.chainPhotoView && !unavailable && (option?.photoKey&&!option.modelKey || withoutMesh);
    hint.hidden=!showHint;
    if(showHint)hint.textContent=withoutMesh?tr('Pendant preview','معاينة التعليقة'):tr('Link-pattern preview','معاينة نمط الحلقات');
    note.hidden=!text;retry.hidden=!option?.modelKey || unavailable || status!=='error';
  }
  const modelObserver=new MutationObserver(modelStatus);
  modelObserver.observe(host,{attributes:true,attributeFilter:['data-chain-model','data-renderer']});

  function syncStockPreview(){
    const option=chainOption(),hasPhoto=!!option?.photoKey,hasModel=!!option?.modelKey;
    const version=[s.chainStyle,option?.photoKey,option?.modelKey].join('/');
    if(s.referenceStyle!==version){
      s.referenceStyle=version;
      s.chainPhotoView=hasPhoto && !hasModel && s.view==='pendant';
    }
    if(s.view!=='pendant' || !hasPhoto)s.chainPhotoView=false;
    const onPhoto=!!s.chainPhotoView;
    host.dataset.stockPhoto=String(onPhoto);stockLayer.hidden=!onPhoto;
    host.querySelector('[data-necklace-surface]').inert=onPhoto;
    host.querySelector('[data-stock-caption]').hidden=!onPhoto;
    host.querySelector('[data-return-chain]').hidden=!onPhoto;
    form.querySelector('[data-chain-pattern-link]').hidden=hasPhoto||hasModel;
    form.querySelector('[data-chain-media-actions]').hidden=!hasPhoto&&!hasModel;
    form.querySelector('[data-show-stock-photo]').hidden=!hasPhoto;
    form.querySelector('[data-show-stock-model]').hidden=!hasModel;
    form.querySelector('[data-show-stock-model]').disabled=host.dataset.renderer==='lettering';
    if(onPhoto){
      host.querySelector('[data-necklace-chip]').textContent=tr('Pendant','التعليقة')+' · '+jewelleryLabel('metal',s.metal);
      const opts={photoKey:option.photoKey,photoFit:option.photoFit,name:s.name,sampleName:sample,metal:s.metal,finish:s.finish,
        latinFont:s.latinFont,arabicFont:s.arabicFont,necklaceOptions:s.necklaceOptions,pendantSize:s.pendantSize,locale:lang,
        alt:tr('Chain photograph','صورة السلسلة')+' · '+studioPair(option.label)};
      if(stockPhoto)stockPhoto.update(opts);else stockPhoto=DukaanChainPhoto.create(stockLayer,opts);
      host.querySelectorAll('[data-necklace-view]').forEach(btn=>btn.setAttribute('aria-pressed','false'));
    }else if(stockPhoto){stockPhoto.dispose();stockPhoto=null;}
    modelStatus();
  }
  const priceWatch=watchNecklaceCatalogue(async()=>{
    await shop?.refreshChainLines();
    if(!alive)return;
    const current=shopListing(sku);
    if(current?.revision===product?.revision && current?.template===product?.template){
      product=current;
      s.necklaceOptions=current?.necklaceOptions;
      syncCombinations();
      updatePrice();
      return;
    }
    product=current?.template==='name-necklace'?current:null;
    if(JSON.stringify(s.necklaceOptions)!==JSON.stringify(product?.necklaceOptions)){
      s.necklaceOptions=product?.necklaceOptions;
      initialiseNecklaceChain(s,product,shop?.editing);
      ServiceQuotes.registerNecklaceFonts(s.necklaceOptions);
      const focused=document.activeElement;
      const restore=focused?.closest('[data-necklace-choices]') && [focused.name,focused.value];
      for(const field of form.querySelectorAll('[data-necklace-choices]'))field.outerHTML=necklaceStyleChoices(field.dataset.necklaceChoices,s);
      if(restore)Array.from(form.elements[restore[0]]??[]).find(el=>el.value===restore[1])?.focus({preventScroll:true});
      paintChains();
    }
    initialiseNecklaceChain(s,product,shop?.editing);
    form.querySelector('[data-shop-issue]').textContent=product?tr('The studio updated this necklace. Review the new estimate.','حدّث الاستوديو هذه القلادة. راجع السعر التقديري الجديد.'):tr('This necklace is currently unavailable.','هذه القلادة غير متوفرة حالياً.');
    show();
  });
  function updatePrice() {
    shop?.saveDraft();
    const qty=necklaceQuantity(s.quantity,shop?10000:100000),spec=shopNecklaceSpec(s);
    const amount=necklaceEstimate(spec,product,qty),value=amount?shopMoney(amount.total):'—';
    const total=form.querySelector('[data-necklace-total] bdi'),detail=form.querySelector('[data-necklace-calculation]');
    if(total.textContent!==value)total.textContent=value;
    const math=amount?necklaceEstimateDetail(amount,qty):product?'':tr('This necklace is currently unavailable.','هذه القلادة غير متوفرة حالياً.');
    if(detail.textContent!==math)detail.textContent=math;
    form.querySelector('[data-shop-price]').textContent=value;
    host.querySelector('[data-necklace-compact-price]').textContent=value;
    const missing=product && necklaceSelectionIssue(spec,product.necklaceOptions);
    const candidate={id:'draft-necklace',sku:'name-necklace',product:{sku},spec,quantity:qty||0};
    const stock=shopChainStockRows([...(shop?.otherChainLines||[]),candidate]).get(candidate.id);
    let stockText=shopChainStockMessage(stock);
    const over=stock && (stock.available===0||shopChainStockExceeded(stock));
    if(stock?.available===0)stockText=shopChainStockCount(0)+tr('. Choose another chain length or finish.','. اختر طولاً أو تشطيباً آخر للسلسلة.');
    else if(stock?.designs>1){
      const other=stock.requested-(qty||0),room=Math.max(0,stock.available-other);
      stockText=shopChainStockCount(stock.available)+tr('. Other designs use '+shopNumber(other)+'. You can add up to '+shopNumber(room)+' to this design.','. تستخدم التصاميم الأخرى '+shopNumber(other)+' من هذه السلسلة. الكمية المتاحة لهذا التصميم '+shopNumber(room)+'.');
    }
    showShopChainStock(form.querySelector('[data-necklace-stock]'),stock,stockText);
    const qtyError=!qty?tr('Enter a valid quantity.','أدخل كمية صحيحة.'):over?stockText:'';
    form.elements.quantity.setCustomValidity(qtyError);
    form.elements.quantity.setAttribute('aria-invalid',String(Boolean(qtyError)));
    const status=form.querySelector('[data-shop-issue]');
    if(missing)status.textContent=shopCatalogueNotice(missing);
    else if(['option_removed','combination_unavailable'].some(code=>status.textContent===shopCatalogueNotice(code)))status.textContent='';
    form.querySelector('button[type=submit]').disabled=!product || !!missing || !!over;
    if(add)add.disabled=!product||!!missing||!!over;
    for(const node of form.querySelectorAll('[data-style-price]')) {
      const minor=product?.necklaceRatesMinor?.[node.dataset.stylePrice]?.[node.dataset.priceCode]??0;
      const rows=node.dataset.stylePrice==='chainStyle'?ServiceQuotes.availableChainCombinations(product?.necklaceOptions,node.dataset.priceCode):null;
      let label=minor?necklaceFeePrice(minor):tr('Included','مشمول');
      if(rows){
        const orderable=rows.filter(row=>row.stock!==0);
        label=orderable.length?tr('From ','ابتداءً من ')+shopMoney(Math.min(...orderable.map(r=>r.priceMinor))/100):
          rows.length?tr('Sold out','نفد المخزون'):tr('Unavailable','غير متاحة');
      }
      if(!product)label='—';
      if(node.textContent!==label)node.textContent=label;
    }
  }
  const hasName=()=>/\p{Letter}/u.test(s.name);
  function describeFit() {
    const value=jewelleryNeckValue(s.neckEntry), personal=typeof value==='number';
    const current=personal && lastFit?.neckCm===value && lastFit.length===Number(s.chainLength) &&
      lastFit.size===Number(s.pendantSize) && lastFit.latinFont===s.latinFont && lastFit.arabicFont===s.arabicFont && lastFit.name===(hasName()?s.name.trim():sample);
    const open=current && lastFit.open;
    host.querySelector('[data-neck-reference]').textContent=value===undefined ? tr('Check neck measurement','تحقّق من محيط الرقبة')
      : personal ? tr('Your neck · ','محيط رقبتك ')+jewelleryLabel('neckCircumference',value)
      : ['photo','camera'].includes(s.view) ? tr('Estimated using 34 cm','تقدير بمحيط ٣٤ سم') : tr('34 cm display neck','محيط النموذج ٣٤ سم');
    host.querySelector('[data-neck-opening]').hidden=!open;
    form.querySelector('[data-fit-response]').hidden=!personal;
    form.querySelector('[data-show-opening]').hidden=!open;
    form.querySelector('[data-show-fit]').textContent=personal ? tr('Preview on my neck model','عاين القلادة على نموذج بمقاسي')
      : tr('Preview the fit on a display neck','عاين مقاس القلادة على نموذج رقبة');
    if (!personal) return;
    const difference=Math.round((Number(s.chainLength)-value)*100)/100;
    const amount=jewelleryNumber(Math.abs(difference))+' '+tr('cm','سم');
    const text=difference>0 ? tr(amount+' longer than your neck measurement.','طول القلادة أكبر من محيط رقبتك بمقدار '+amount+'.')
      : difference<0 ? tr(amount+' shorter than your neck measurement.','طول القلادة أقل من محيط رقبتك بمقدار '+amount+'.')
      : tr('The necklace and your neck have the same measurement.','طول القلادة يساوي محيط رقبتك.');
    form.querySelector('[data-fit-status]').textContent=text+(open?tr(' The ends stay open on this model.',' يبقى طرفا القلادة مفتوحين على هذا النموذج.'):'');
  }
  function show() {
    syncCombinations();
    const valid=hasName(), label=valid ? s.name.trim() : sample;
    const lettering=host.querySelector('[data-letter-fallback]');
    lettering.textContent=label;
    lettering.style.fontFamily=ServiceQuotes.necklaceFontFamily(s.latinFont,s.arabicFont,s.necklaceOptions);
    const latinSample=(s.name.match(/\p{Script=Latin}[\p{Script=Latin}\p{M}]*/gu)||[]).join(' ')||'Noor';
    const arabicSample=(s.name.match(/\p{Script=Arabic}[\p{Script=Arabic}\p{M}\u200c\u200d]*/gu)||[]).join(' ')||'نور';
    form.querySelectorAll('[data-font-script]').forEach(el=>{el.textContent=el.dataset.fontScript==='arabicFont'?arabicSample:latinSample;});
    form.dataset.chainMetal=s.metal;
    host.querySelector('[data-necklace-sample]').hidden=valid;
    host.querySelector('[data-fit-caption]').hidden=!['neck','photo','camera'].includes(s.view) || host.dataset.renderer==='lettering';
    host.querySelector('[data-fit-readout]').textContent=jewelleryLabel('chainLength',s.chainLength)+' · '+jewelleryLabel('pendantSize',s.pendantSize);
    const invalid=jewelleryNeckValue(s.neckEntry)===undefined;
    const error=invalid ? tr('Enter 10–100 cm with up to two decimal places, or clear the field to use the sample.','أدخل قيمة بين ١٠ و١٠٠ سم بما يصل إلى منزلتين عشريتين، أو امسح الحقل لاستخدام النموذج التوضيحي.') : '';
    measurement.setCustomValidity(error); measurement.setAttribute('aria-invalid',String(invalid));
    const errorNote=form.querySelector('#neck-measure-error'); errorNote.hidden=!invalid; errorNote.textContent=error;
    form.querySelector('[data-reset-neck]').hidden=!s.neckEntry.trim();
    describeFit();
    host.querySelector('[data-necklace-chip]').textContent=[jewelleryLabel('metal',s.metal),jewelleryLabel('finish',s.finish),jewelleryLabel('chainStyle',s.chainStyle,s.necklaceOptions)].filter(Boolean).join(' · ');
    host.dataset.metal=s.metal; host.dataset.finish=s.finish; host.dataset.view=s.view;
    host.querySelectorAll('[data-necklace-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.necklaceView===s.view)));
    form.querySelectorAll('.necklace-finish [data-metal-sample]').forEach(swatch=>{swatch.dataset.metalSample=s.metal;});
    form.querySelector('[data-sheen-note]').textContent=s.finish==='satin'
      ? tr('A soft sheen with broad, muted reflections.','لمعة ناعمة بانعكاسات هادئة وواسعة.')
      : tr('A bright finish with crisp reflections as the pendant turns.','سطح لامع بانعكاسات واضحة عند تدوير التعليقة.');
    input.setCustomValidity(valid ? '' : tr('Enter the name you want on the pendant.','أدخل الاسم الذي تريده على التعليقة.'));
    const route=['photo','camera'].includes(s.view)?'#/jewellery/'+s.view:'#/jewellery';
    if (location.hash!==route && ['#/jewellery','#/jewellery/photo','#/jewellery/camera'].includes(location.hash))
      history.replaceState(history.state,'',route);
    updatePrice();
    syncStockPreview();
    photo?.sync(); camera?.sync();
    viewer?.update();
  }
  function edit(event) {
    const field=event.target;
    if (field.name==='inscription') {
      s.name=field.value;
      field.setCustomValidity(s.name.trim()?'':tr('Enter the name for your pendant.','أدخل الاسم المطلوب على التعليقة.'));
    }
    else if (field.name==='material') { s.material=field.value; updatePrice();return; }
    else if (field.name==='quantity') { s.quantity=field.value;updatePrice(); return; }
    else if (field===measurement) {
      s.neckEntry=field.value;
      const next=jewelleryNeckValue(s.neckEntry);
      if (next!==undefined) {
        if (next!==s.neckCm && !['photo','camera'].includes(s.view) && host.dataset.renderer!=='lettering') s.view='neck';
        s.neckCm=next;
      }
    }
    else if(field.name==='chainCombination'){
      const rows=ServiceQuotes.availableChainCombinations(s.necklaceOptions,s.chainStyle);
      const row=rows?.find(r=>r.length===s.chainLength && r.metal+'|'+r.finish===field.value);
      if(!row)return;
      s.metal=row.metal;s.finish=row.finish;s.chainChoiceReady=true;
    }
    else if (Object.hasOwn(jewelleryOptions,field.name) || Object.hasOwn(jewellerySizes,field.name)) {
      if (field.name==='chainLength' && s.chainLength!==field.value && s.view==='pendant' && host.dataset.renderer!=='lettering') s.view='neck';
      s[field.name]=field.value;
      if(field.name==='chainStyle' || field.name==='chainLength'){
        s.chainChoiceReady=true;
        const rows=ServiceQuotes.availableChainCombinations(s.necklaceOptions,s.chainStyle);
        if(rows)setNecklaceCombination(s,field.name==='chainLength'?rows.filter(r=>r.length===s.chainLength):rows);
        else if(!ServiceQuotes.standardChainLengths.includes(s.chainLength))s.chainLength='45';
      }
    }
    else return;
    show();
  }
  form.addEventListener('input',edit); form.addEventListener('change',edit);
  measurement.addEventListener('blur',()=>{
    const value=jewelleryNeckValue(measurement.value);
    if (value!==undefined) {
      measurement.value=value===null ? '' : jewelleryNumber(value);
      s.neckEntry=measurement.value;
    }
  });
  host.querySelector('.necklace-view-picker').onclick=event=>{
    const button=event.target.closest('[data-necklace-view]');
    if (button){s.chainPhotoView=false;photo.select(button.dataset.necklaceView);}
  };
  function stockView(onPhoto) {
    s.chainPhotoView=onPhoto;
    photo.select(onPhoto?'pendant':'whole');
    host.scrollIntoView({block:'start'});
    (onPhoto?stockLayer:host.querySelector('[data-necklace-surface]')).focus({preventScroll:true});
  }
  form.querySelector('[data-show-stock-photo]').onclick=()=>stockView(true);
  form.querySelector('[data-show-stock-model]').onclick=()=>stockView(false);
  host.querySelector('[data-return-chain]').onclick=()=>stockView(false);
  form.querySelector('[data-retry-stock-model]').onclick=()=>viewer?.retryChainModel();
  function showOnNeck() {
    photo.select('neck');
    host.querySelector('[data-necklace-surface]').focus({preventScroll:true});
    if (host.getBoundingClientRect().bottom<100 || host.getBoundingClientRect().top>innerHeight*.65)
      host.scrollIntoView({block:'start'});
  }
  form.querySelectorAll('[data-see-necklace]').forEach(button=>button.onclick=()=>{
    host.scrollIntoView({block:'start'});
    host.querySelector('[data-necklace-surface]').focus({preventScroll:true});
  });
  form.querySelector('[data-show-fit]').onclick=showOnNeck;
  form.querySelector('[data-show-opening]').onclick=()=>{ showOnNeck(); viewer?.showBack(); };
  form.querySelector('[data-reset-neck]').onclick=()=>{
    measurement.value=''; s.neckEntry=''; s.neckCm=null; show(); measurement.focus({preventScroll:true});
  };
  photo=bindNecklacePhoto(host,form,s,tr,show);
  camera=bindNecklaceCamera(host,form,s,tr,photo.select,()=>viewer?.update());
  show();
  priceWatch.refresh().catch(()=>{});
  import('./interactive/jewellery.js').then(module=>{
    if (!alive)return;
    drawChain=module.renderNecklaceChainSwatch;drawModel=module.renderUploadedChainSwatch;
    paintChains();
    viewer=module.mountJewelleryStudio(host,s,sample,fit=>{ lastFit=fit; describeFit(); });
  }).catch(()=>{
    if (!alive) return;
    host.dataset.renderer='lettering';
    camera.fail();
    photo.fail();
    host.querySelector('#necklace-gesture').textContent=tr('Lettering preview','معاينة الكتابة');
    host.querySelector('[data-view-controls]').hidden=true; host.querySelector('.necklace-view-picker').hidden=true;
    host.querySelector('[data-fit-caption]').hidden=true; form.querySelector('[data-show-fit]').hidden=true;
    const surface=host.querySelector('[data-necklace-surface]');
    surface.removeAttribute('tabindex'); surface.removeAttribute('aria-describedby');
    surface.setAttribute('aria-label',tr('Pendant lettering','كتابة التعليقة'));
    if(chainOption()?.photoKey){s.view='pendant';s.chainPhotoView=true;}
    syncStockPreview();
  });
  let checking=false;
  async function submitDesign(toBag){
    if(checking||!form.reportValidity()||!product)return;
    checking=true;
    const revision=product.revision;
    form.inert=true;form.setAttribute('aria-busy','true');
    try{
      await priceWatch.refresh().catch(()=>{throw Error('catalogue');});
      if(!alive||!product||product.revision!==revision)return;
      form.inert=false;
      const spec=shopNecklaceSpec(s);
      if(!form.reportValidity()||necklaceHasMissingChoice(spec,product.necklaceOptions))return;
      if(shop){await shop.save(spec,s.quantity,null,product);return;}
      if(toBag){
        form.inert=true;
        await addStudioDesign(product,spec,s.quantity);
        if(alive)location.hash='#/shop/bag';
      }else requestNecklaceQuote();
    }catch(err){if(alive)form.querySelector('[data-shop-issue]').textContent=shopFailure(err);}
    finally{checking=false;form.inert=false;form.removeAttribute('aria-busy');}
  }
  form.onsubmit=event=>{event.preventDefault();submitDesign(false);};
  if(add)add.onclick=()=>submitDesign(true);
  function requestNecklaceQuote(){
    draft={ kind:'jewellery', serviceCode:'gifts', materialCode:s.material, material:jewelleryLabel('material',s.material), product:jewelleryLabel('product','name-necklace'), productCode:'name-necklace',
      inscription:s.name.trim(), metal:jewelleryLabel('metal',s.metal), metalCode:s.metal,
      finish:jewelleryLabel('finish',s.finish), finishCode:s.finish,
      latinFont:jewelleryLabel('latinFont',s.latinFont,s.necklaceOptions),latinFontCode:s.latinFont,
      arabicFont:jewelleryLabel('arabicFont',s.arabicFont,s.necklaceOptions),arabicFontCode:s.arabicFont,
      chainStyle:jewelleryLabel('chainStyle',s.chainStyle,s.necklaceOptions),chainStyleCode:s.chainStyle,
      chainLength:jewelleryLabel('chainLength',s.chainLength), chainLengthCode:s.chainLength,
      pendantSize:jewelleryLabel('pendantSize',s.pendantSize), pendantSizeCode:s.pendantSize, quantity:s.quantity };
    if (s.neckCm!==null) {
      draft.neckCircumference=jewelleryLabel('neckCircumference',s.neckCm);
      draft.neckCircumferenceCode=s.neckCm;
    }
    pendingFile=null; location.hash='#/contact/gifts';
  }
  return ()=>{alive=false;tileQueue=[];tileObserver?.disconnect();modelObserver.disconnect();stockPhoto?.dispose();priceWatch.dispose();camera.dispose();photo.dispose();viewer?.dispose();};
}
