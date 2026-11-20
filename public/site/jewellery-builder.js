const jewelleryOptions = {
  product: { 'name-necklace': ['Name necklace','قلادة باسمك'] },
  metal: { gold:['Yellow gold','ذهبي أصفر'], silver:['Silver','فضي'], rose:['Rose gold','ذهبي وردي'] },
  finish: { polished:['Polished','لامع مصقول'], satin:['Satin','ساتان مطفأ'] }
};
const jewelleryLabel = (key,code) => jewelleryOptions[key]?.[code]?.[lang==='ar' ? 1 : 0];
const jewelleryState = { name:'', metal:'gold', finish:'polished', view:'pendant', quantity:1, pose:null };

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
  const sample=tr('Noor','نور');
  return `<main class="gift-studio jewellery-studio" data-jewellery-builder>
    ${studioNavigation()}
    <header class="gift-heading gift-shell"><div class="builder-heading-links"><a href="#/service/gifts" class="jewellery-service-link">${tr('Custom gifts & jewellery','الهدايا والمجوهرات المخصّصة')}</a>${studioBuilderLinks('jewellery')}</div>
      <h1>${tr('Name necklace','قلادة باسمك')}<span aria-hidden="true">.</span></h1>
      <p>${tr('Turn your name into a pendant. Rotate it to see how the metal catches the light.','حوّل اسمك إلى قلادة ودوّرها لترى انعكاس الضوء على المعدن.')}</p>
    </header>
    <div class="gift-workspace gift-shell">
      <section class="gift-preview-panel necklace-stage" id="necklace-stage" aria-label="${tr('Necklace preview','معاينة القلادة')}">
        <div class="gift-stage-heading"><div class="necklace-view-picker" role="group" aria-label="${tr('Preview framing','إطار المعاينة')}">
          <button type="button" data-necklace-view="pendant" aria-pressed="${s.view==='pendant'}">${tr('Pendant','التعليقة')}</button>
          <button type="button" data-necklace-view="whole" aria-pressed="${s.view==='whole'}">${tr('Full necklace','القلادة كاملة')}</button></div>
          <span class="gift-finish-chip" data-necklace-chip></span></div>
        <div class="gift-surface necklace-surface" data-necklace-surface role="group" tabindex="0" aria-label="${tr('Rotate your necklace','دوّر قلادتك')}" aria-describedby="necklace-gesture necklace-keys">
          <div class="necklace-lettering" data-letter-fallback dir="auto"></div></div>
        <div class="gift-stage-foot"><div><small class="necklace-sample" data-necklace-sample>${tr('Sample name','اسم توضيحي')}</small>
          <span class="gift-gesture" id="necklace-gesture">${tr('Drag to rotate','اسحب للتدوير')}</span></div>
          <div class="gift-camera necklace-camera" data-view-controls>
            <button type="button" data-turn="left" aria-label="${tr('Rotate left','تدوير لليسار')}">${tr('Left','يسار')}</button>
            <button type="button" data-turn="front">${tr('Front view','الواجهة الأمامية')}</button>
            <button type="button" data-turn="right" aria-label="${tr('Rotate right','تدوير لليمين')}">${tr('Right','يمين')}</button>
          </div></div>
        <span class="gift-sr" id="necklace-keys">${tr('Use the arrow keys to rotate or tilt. Press Home for the front view.','استخدم مفاتيح الأسهم للتدوير والإمالة ومفتاح البداية لعرض الواجهة الأمامية.')}</span>
      </section>
      <form class="gift-editor necklace-editor" id="necklace-editor">
        <section class="gift-block necklace-inscription"><h2><label for="necklace-name">${tr('Name on the pendant','الاسم على التعليقة')}</label></h2>
          <input type="text" id="necklace-name" name="inscription" dir="auto" autocomplete="off" spellcheck="false" maxlength="60" required
            aria-describedby="necklace-name-hint" placeholder="${sample}" value="${esc(s.name)}">
          <p class="necklace-hint" id="necklace-name-hint">${tr('Write the name in English, Arabic, or both.','اكتب الاسم بالعربية أو الإنجليزية أو باللغتين.')}</p>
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
    else if (field.name==='metal' || field.name==='finish') s[field.name]=field.value;
    else return;
    show();
  }
  form.addEventListener('input',edit); form.addEventListener('change',edit);
  host.querySelector('.necklace-view-picker').onclick=event=>{
    const button=event.target.closest('[data-necklace-view]');
    if (button) { s.view=button.dataset.necklaceView; show(); }
  };
  show();
  import('./interactive/jewellery.js').then(module=>{
    if (alive) viewer=module.mountJewelleryStudio(host,s,sample);
  }).catch(()=>{
    if (!alive) return;
    host.dataset.renderer='lettering';
    host.querySelector('#necklace-gesture').textContent=tr('Lettering preview','معاينة الكتابة');
    host.querySelector('[data-view-controls]').hidden=true; host.querySelector('.necklace-view-picker').hidden=true;
    const surface=host.querySelector('[data-necklace-surface]');
    surface.removeAttribute('tabindex'); surface.removeAttribute('aria-describedby');
    surface.setAttribute('aria-label',tr('Pendant lettering','كتابة التعليقة'));
  });
  form.onsubmit=event=>{
    event.preventDefault();
    if (!form.reportValidity()) return;
    draft={ kind:'jewellery', product:jewelleryLabel('product','name-necklace'), productCode:'name-necklace',
      inscription:s.name.trim(), metal:jewelleryLabel('metal',s.metal), metalCode:s.metal,
      finish:jewelleryLabel('finish',s.finish), finishCode:s.finish, quantity:s.quantity };
    pendingFile=null; location.hash='#/contact/gifts';
  };
  return ()=>{alive=false; viewer?.dispose();};
}
