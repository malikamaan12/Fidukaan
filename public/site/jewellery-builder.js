const jewelleryOptions = {
  product: { 'name-necklace': ['Name necklace','قلادة باسمك'] },
  metal: { gold:['Yellow gold','ذهبي أصفر'], silver:['Silver','فضي'], rose:['Rose gold','ذهبي وردي'] },
  finish: { polished:['Polished','لامع مصقول'], satin:['Satin','ساتان مطفأ'] }
};
const jewellerySizes = {
  chainLength:{ values:['40','45','50'], label:['Necklace length','طول القلادة'], unit:['cm','سم'] },
  pendantSize:{ values:['25','32','40'], label:['Pendant size','مقاس التعليقة'], unit:['mm','مم'] }
};
function jewelleryLabel(key,code) {
  const locale=lang==='ar' ? 1 : 0, size=Object.hasOwn(jewellerySizes,key) ? jewellerySizes[key] : null;
  if (size?.values.includes(String(code))) {
    const number=new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA').format(Number(code));
    return number+' '+size.unit[locale];
  }
  return jewelleryOptions[key]?.[code]?.[locale];
}
const jewelleryState = { name:'', metal:'gold', finish:'polished', chainLength:'45', pendantSize:'32', view:'pendant', quantity:1, pose:null };

function studioBuilderLinks(active) {
  const tr=studioText;
  return `<nav class="builder-switch" aria-label="${tr('Design studios','استوديوهات التصميم')}">
    <a href="#/builder" ${active==='gift' ? 'aria-current="page"' : ''}>${tr('Gift studio','استوديو الهدايا')}</a>
    <a href="#/jewellery" ${active==='jewellery' ? 'aria-current="page"' : ''}>${tr('Name necklaces','قلائد الأسماء')}</a>
  </nav>`;
}

function jewelleryPage() {
  const s=jewelleryState, tr=studioText;
  function choices(key,title) {
    return `<fieldset class="gift-choice necklace-choices necklace-${key}"><legend>${title}</legend><div class="gift-options">${
      Object.keys(jewelleryOptions[key]).map(code=>`<label class="gift-option">
        <input type="radio" name="${key}" value="${code}" ${s[key]===code ? 'checked' : ''}>
        <span><i aria-hidden="true" data-metal-sample="${key==='metal' ? code : s.metal}" data-sheen-sample="${key==='finish' ? code : 'polished'}"></i>
        <strong>${jewelleryLabel(key,code)}</strong></span></label>`).join('')}</div></fieldset>`;
  }
  function fitChoice(key,hint) {
    const size=jewellerySizes[key];
    return `<fieldset class="gift-choice necklace-choices necklace-sizing" aria-describedby="hint-${key}">
      <legend>${tr(...size.label)}</legend><div class="gift-options">${size.values.map(value=>`<label class="gift-option">
        <input type="radio" name="${key}" value="${value}" ${s[key]===value?'checked':''}>
        <span><strong>${jewelleryLabel(key,value)}</strong></span></label>`).join('')}</div>
      <p class="necklace-hint" id="hint-${key}">${hint}</p></fieldset>`;
  }
  const sample=tr('Noor','نور');
  return `<main class="gift-studio jewellery-studio" data-jewellery-builder>
    ${studioNavigation()}
    <header class="gift-heading gift-shell"><div class="builder-heading-links"><a href="#/service/gifts" class="jewellery-service-link">${tr('Custom gifts & jewellery','الهدايا والمجوهرات المخصّصة')}</a>${studioBuilderLinks('jewellery')}</div>
      <h1>${tr('Name necklace','قلادة باسمك')}<span aria-hidden="true">.</span></h1>
      <p>${tr('Shape your name in metal. Drag to rotate the pendant or see where it sits on the neck.','صمّم تعليقة معدنية باسمك. اسحب لتدويرها أو شاهد موضعها على الرقبة.')}</p>
    </header>
    <div class="gift-workspace gift-shell">
      <section class="gift-preview-panel necklace-stage" id="necklace-stage" aria-label="${tr('Necklace preview','معاينة القلادة')}">
        <div class="gift-stage-heading"><div class="necklace-view-picker" role="group" aria-label="${tr('Preview framing','إطار المعاينة')}">
          <button type="button" data-necklace-view="pendant" aria-pressed="${s.view==='pendant'}">${tr('Pendant','التعليقة')}</button>
          <button type="button" data-necklace-view="whole" aria-pressed="${s.view==='whole'}">${tr('Full necklace','القلادة كاملة')}</button>
          <button type="button" data-necklace-view="neck" aria-pressed="${s.view==='neck'}">${tr('On neck','على الرقبة')}</button></div>
          <span class="gift-finish-chip" data-necklace-chip></span></div>
        <div class="gift-surface necklace-surface" data-necklace-surface role="group" tabindex="0" aria-label="${tr('Rotate your necklace','دوّر قلادتك')}" aria-describedby="necklace-gesture necklace-keys">
          <div class="necklace-lettering" data-letter-fallback dir="auto"></div></div>
        <div class="gift-stage-foot"><div class="necklace-stage-caption"><small class="necklace-sample" data-necklace-sample>${tr('Sample name','اسم توضيحي')}</small>
          <span class="necklace-reference" data-fit-caption hidden><strong data-fit-readout></strong>
            <span>${tr('34 cm display neck','محيط النموذج ٣٤ سم')}</span></span>
          <span class="gift-gesture" id="necklace-gesture">${tr('Drag to rotate','اسحب للتدوير')}</span></div>
          <div class="gift-camera necklace-camera" data-view-controls>
            <button type="button" data-turn="left" aria-label="${tr('Rotate left','تدوير لليسار')}"><span class="turn-label">${tr('Left','يسار')}</span><span class="turn-short" aria-hidden="true">↶</span></button>
            <button type="button" data-turn="front" aria-label="${tr('Front view','الواجهة الأمامية')}"><span class="turn-label">${tr('Front view','الواجهة الأمامية')}</span><span class="turn-short" aria-hidden="true">${tr('Front','الأمام')}</span></button>
            <button type="button" data-turn="right" aria-label="${tr('Rotate right','تدوير لليمين')}"><span class="turn-label">${tr('Right','يمين')}</span><span class="turn-short" aria-hidden="true">↷</span></button>
          </div></div>
        <span class="gift-sr" id="necklace-keys">${tr('Use the arrow keys to rotate or tilt. Press Home for the front view.','استخدم مفاتيح الأسهم للتدوير والإمالة ومفتاح البداية لعرض الواجهة الأمامية.')}</span>
      </section>
      <form class="gift-editor necklace-editor" id="necklace-editor">
        <section class="gift-block necklace-inscription"><h2><label for="necklace-name">${tr('Name on the pendant','الاسم على التعليقة')}</label></h2>
          <input type="text" id="necklace-name" name="inscription" dir="auto" autocomplete="off" spellcheck="false" maxlength="60" required
            aria-describedby="necklace-name-hint" placeholder="${sample}" value="${esc(s.name)}">
          <p class="necklace-hint" id="necklace-name-hint">${tr('Write the name in English, Arabic, or both.','اكتب الاسم بالعربية أو الإنجليزية أو باللغتين.')}</p>
        </section>
        <section class="gift-block necklace-fit-block">
          ${fitChoice('chainLength',tr('Measured end to end, including the pendant.','يُقاس الطول من طرف إلى آخر ويشمل التعليقة.'))}
          ${fitChoice('pendantSize',tr('The longest side of the lettering, excluding the attachment rings.','طول الضلع الأكبر للاسم، من دون حلقات التثبيت.'))}
          <button class="necklace-fit-link" type="button" data-show-fit aria-controls="necklace-stage">${tr('Preview the fit on a display neck','عاين مقاس القلادة على نموذج رقبة')}</button>
          <p class="necklace-hint">${tr('The display neck measures 34 cm around. Where the pendant sits will vary by wearer.','محيط رقبة النموذج ٣٤ سم. يختلف موضع التعليقة على الرقبة من شخص إلى آخر.')}</p>
        </section>
        <section class="gift-block">${choices('metal',tr('Metal colour','لون المعدن'))}</section>
        <section class="gift-block">${choices('finish',tr('Surface finish','تشطيب السطح'))}
          <p class="necklace-hint" data-sheen-note></p></section>
        <section class="gift-block gift-order"><label>${tr('Quantity','الكمية')}
          <input id="necklace-qty" name="quantity" type="number" required min="1" max="100000" step="1" value="${esc(s.quantity)}"></label>
          <button class="gift-submit" type="submit">${tr('Request a quote','طلب عرض سعر')}</button>
          <p>${tr('This is a design preview. We’ll confirm the material, dimensions and price for your necklace.','هذه معاينة للتصميم. سنؤكد معك خامة القلادة ومقاسها وسعرها.')}</p>
        </section>
      </form>
    </div>${footer()}</main>`;
}

function bindJewelleryBuilder() {
  const host=document.querySelector('#necklace-stage'), form=document.querySelector('#necklace-editor');
  const s=jewelleryState, tr=studioText, sample=tr('Noor','نور'), input=form.elements.inscription;
  let alive=true, viewer;
  const hasName=()=>/\p{Letter}/u.test(s.name);
  function show() {
    const valid=hasName(), label=valid ? s.name.trim() : sample;
    host.querySelector('[data-letter-fallback]').textContent=label;
    host.querySelector('[data-necklace-sample]').hidden=valid;
    host.querySelector('[data-fit-caption]').hidden=s.view!=='neck' || host.dataset.renderer==='lettering';
    host.querySelector('[data-fit-readout]').textContent=jewelleryLabel('chainLength',s.chainLength)+' · '+jewelleryLabel('pendantSize',s.pendantSize);
    host.querySelector('[data-necklace-chip]').textContent=jewelleryLabel('metal',s.metal)+' · '+jewelleryLabel('finish',s.finish);
    host.dataset.metal=s.metal; host.dataset.finish=s.finish; host.dataset.view=s.view;
    host.querySelectorAll('[data-necklace-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.necklaceView===s.view)));
    form.querySelectorAll('.necklace-finish [data-metal-sample]').forEach(swatch=>{swatch.dataset.metalSample=s.metal;});
    form.querySelector('[data-sheen-note]').textContent=s.finish==='satin'
      ? tr('A soft sheen with broad, muted reflections.','لمعة ناعمة بانعكاسات هادئة وواسعة.')
      : tr('A bright finish with crisp reflections as the pendant turns.','سطح لامع بانعكاسات واضحة عند تدوير التعليقة.');
    input.setCustomValidity(valid ? '' : tr('Enter the name you want on the pendant.','أدخل الاسم الذي تريده على التعليقة.'));
    viewer?.update();
  }
  function edit(event) {
    const field=event.target;
    if (field.name==='inscription') s.name=field.value;
    else if (field.name==='quantity') { s.quantity=field.value; return; }
    else if (field.name==='metal' || field.name==='finish' || jewellerySizes[field.name]) {
      if (field.name==='chainLength' && s.chainLength!==field.value && s.view==='pendant' && host.dataset.renderer!=='lettering') s.view='neck';
      s[field.name]=field.value;
    }
    else return;
    show();
  }
  form.addEventListener('input',edit); form.addEventListener('change',edit);
  host.querySelector('.necklace-view-picker').onclick=event=>{
    const button=event.target.closest('[data-necklace-view]');
    if (button) { s.view=button.dataset.necklaceView; show(); }
  };
  form.querySelector('[data-show-fit]').onclick=()=>{
    s.view='neck'; show();
    host.querySelector('[data-necklace-view="neck"]').focus({preventScroll:true});
    if (host.getBoundingClientRect().bottom<100 || host.getBoundingClientRect().top>innerHeight*.65)
      host.scrollIntoView({block:'start'});
  };
  show();
  import('./interactive/jewellery.js').then(module=>{
    if (alive) viewer=module.mountJewelleryStudio(host,s,sample);
  }).catch(()=>{
    if (!alive) return;
    host.dataset.renderer='lettering';
    host.querySelector('#necklace-gesture').textContent=tr('Lettering preview','معاينة الكتابة');
    host.querySelector('[data-view-controls]').hidden=true; host.querySelector('.necklace-view-picker').hidden=true;
    host.querySelector('[data-fit-caption]').hidden=true; form.querySelector('[data-show-fit]').hidden=true;
    const surface=host.querySelector('[data-necklace-surface]');
    surface.removeAttribute('tabindex'); surface.removeAttribute('aria-describedby');
    surface.setAttribute('aria-label',tr('Pendant lettering','كتابة التعليقة'));
  });
  form.onsubmit=event=>{
    event.preventDefault();
    if (!form.reportValidity()) return;
    draft={ kind:'jewellery', product:jewelleryLabel('product','name-necklace'), productCode:'name-necklace',
      inscription:s.name.trim(), metal:jewelleryLabel('metal',s.metal), metalCode:s.metal,
      finish:jewelleryLabel('finish',s.finish), finishCode:s.finish,
      chainLength:jewelleryLabel('chainLength',s.chainLength), chainLengthCode:s.chainLength,
      pendantSize:jewelleryLabel('pendantSize',s.pendantSize), pendantSizeCode:s.pendantSize, quantity:s.quantity };
    pendingFile=null; location.hash='#/contact/gifts';
  };
  return ()=>{alive=false; viewer?.dispose();};
}
