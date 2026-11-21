/* Bilingual product editor. The 3D runtime is loaded when the gift studio opens. */
const giftOptions = {
  product: { 'gift-box': ['Gift box', 'صندوق هدايا'], keychain: ['Keyring', 'ميدالية مفاتيح'], acrylic: ['Acrylic plaque', 'لوحة أكريليك'] },
  colour:ServiceQuotes.giftColours, ink:ServiceQuotes.giftInks, textSize:ServiceQuotes.letteringSizes,
  placement:ServiceQuotes.placements, finish:ServiceQuotes.giftFinishes,
  method: { uv: ['UV printing', 'الطباعة بالأشعة فوق البنفسجية'], foil: ['Foil stamping', 'الكبس بالرقائق'], engrave: ['Engraving', 'الحفر'] }
};
const giftFinishNotes = {
  matte: ['Full-colour ink with a soft, low-sheen surface.', 'حبر بالألوان الكاملة وسطح مطفأ قليل اللمعان.'],
  gloss: ['A clear gloss over the ink catches the light as you turn the gift.', 'طبقة شفافة لامعة فوق الحبر تعكس الضوء عند تدوير الهدية.'],
  foil: ['Your lettering and logo take on a reflective gold finish. Transparent areas stay clear.', 'يظهر النص والشعار باللون الذهبي العاكس وتبقى المساحات الشفافة خالية من الطباعة.'],
  engraved: ['Your lettering and logo appear as a single-tone engraving in the surface.', 'يظهر النص والشعار بلون واحد محفور على سطح الهدية.']
};
const giftDefault = () => ({ product: 'gift-box', material:'board', message: '', colour: 'ivory', finish: 'matte', quantity: 1,
  placement: 'center', ink: 'dark', textSize: 'medium', artFile: null, artUrl: '', artImage: null,
  readingLogo: false, artError: false, pose: null });
const giftLabel = (key, code) => giftOptions[key]?.[code]?.[lang === 'ar' ? 1 : 0];
const giftLogoEvents = new EventTarget();
let giftLogoVersion = 0;
async function setGiftLogo(file) {
  const version = ++giftLogoVersion, notify = () => giftLogoEvents.dispatchEvent(new Event('change'));
  giftState.readingLogo = giftState.artError = false;
  if (!file) {
    if (giftState.artUrl) URL.revokeObjectURL(giftState.artUrl);
    Object.assign(giftState, { artFile: null, artUrl: '', artImage: null });
    notify(); return;
  }
  if (file.size > 10_000_000 || !['image/png','image/jpeg','image/webp'].includes(file.type)) {
    giftState.artError = true; notify(); return;
  }
  const url = URL.createObjectURL(file), image = new Image();
  giftState.readingLogo = true; notify();
  try {
    image.src = url; await image.decode();
    if (version !== giftLogoVersion) { URL.revokeObjectURL(url); return; }
    if (giftState.artUrl) URL.revokeObjectURL(giftState.artUrl);
    Object.assign(giftState, { artFile: file, artUrl: url, artImage: image });
  } catch {
    URL.revokeObjectURL(url);
    if (version === giftLogoVersion) giftState.artError = true;
  } finally {
    if (version === giftLogoVersion) { giftState.readingLogo = false; notify(); }
  }
}
function designDisplayValue(design, key, value) {
  if (design.kind==='portfolio' && key==='reference') {
    const project=digitalProjectFor(design.serviceCode,design.referenceCode);
    return project ? projectText(project.name) : value;
  }
  if (design.kind==='gift' && key==='material') return ServiceQuotes.giftMaterials(design.productCode)[design.materialCode]?.[lang==='ar'?1:0]||value;
  if (design.kind === 'jewellery') return jewelleryLabel(key,design[key+'Code']) ?? value;
  if (design.kind === 'service' && Object.hasOwn(worlds,design.serviceCode)) {
    if (key==='scope' && Array.isArray(design.scopeCode)) {
      const labels=worlds[design.serviceCode][lang==='ar'?9:8];
      const names=design.scopeCode.map(i=>labels[i]).filter(label=>typeof label==='string');
      if (names.length) return names.join(lang==='ar'?'، ':', ');
    }
    if (key==='timeline' && Object.hasOwn(detailTimeline[lang],design.timelineCode)) return detailTimeline[lang][design.timelineCode];
    if (design.serviceCode==='gifts') {
      if (key==='quantity' && Number.isSafeInteger(Number(value))) return jewelleryNumber(Number(value));
      if (key==='targetDate' && /^\d{4}-\d\d-\d\d$/.test(value)) {
        const date=new Date(value+'T00:00:00Z');
        if (Number.isFinite(date.getTime())) return new Intl.DateTimeFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA',
          {calendar:'gregory',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(date);
      }
    }
  }
  return design.kind === 'gift' ? (giftLabel(key, design[key + 'Code']) ?? value) : value;
}
function giftBuilderPage() {
  const s = giftState, tr = studioText, i = lang === 'ar' ? 1 : 0;
  const product=location.hash.split('/')[2];
  if (Object.hasOwn(giftOptions.product,product)) s.product=product;
  const materials=ServiceQuotes.giftMaterials(s.product);
  if (!Object.hasOwn(materials,s.material)) s.material=Object.keys(materials)[0];
  function tiles(key, title, content, extra = '') {
    return `<fieldset class="gift-choice ${extra}"><legend>${title}</legend><div class="gift-options">${
      Object.entries(giftOptions[key]).map(([code, names]) => `<label class="gift-option"><input type="radio" name="${key}" value="${code}" ${s[key] === code ? 'checked' : ''}><span>${content(code, names[i])}</span></label>`).join('')
    }</div></fieldset>`;
  }
  function select(key, id, title) {
    return `<label>${title}<select id="${id}" name="${key}">${Object.entries(giftOptions[key]).map(([code, names]) =>
      `<option value="${code}" ${s[key] === code ? 'selected' : ''}>${names[i]}</option>`).join('')}</select></label>`;
  }
  return `<main class="gift-studio" data-gift-builder>
    ${studioNavigation()}
    <header class="gift-heading gift-shell"><div class="builder-heading-links"><a href="#/service/gifts" class="gift-back">${tr('Custom gifting', 'الهدايا المخصّصة')}</a>${studioBuilderLinks('gift')}</div>
      <h1>${tr('Gift studio', 'استوديو الهدايا')}<span aria-hidden="true">.</span></h1>
      <p>${tr('Personalise a gift and turn it in the light.', 'خصّص هديتك ودوّرها لترى كيف تبدو في الضوء.')}</p>
    </header>
    <div class="gift-workspace gift-shell">
      <section class="gift-preview-panel" aria-label="${tr('Product preview', 'معاينة المنتج')}" id="product-stage">
        <div class="gift-stage-heading"><div><p class="gift-live">${tr('Live preview', 'معاينة مباشرة')}</p><h2 data-model-name>${giftLabel('product', s.product)}</h2>
          <small data-sample-lettering>${tr('Sample lettering', 'نموذج للكتابة')}</small></div>
          <span class="gift-finish-chip" data-finish-name>${giftLabel('finish', s.finish)}</span></div>
        <div class="gift-surface" data-gift-surface tabindex="0" role="group" aria-label="${tr('Rotate the gift', 'تدوير الهدية')}" aria-describedby="gift-gesture gift-keys">
          <div class="gift-photo-fallback"><img data-photo src="products/${s.product}.png" alt=""><div class="gift-photo-art"><img data-photo-logo alt="" hidden><span data-photo-text dir="auto"></span></div></div>
        </div>
        <div class="gift-stage-foot"><div class="gift-gesture" id="gift-gesture">${tr('Drag to rotate', 'اسحب لتدوير الهدية')}</div>
          <div class="gift-camera" data-view-controls><button type="button" data-turn="left" aria-label="${tr('Rotate left', 'تدوير لليسار')}"><b aria-hidden="true">↶</b></button>
            <button type="button" data-turn="front">${tr('Front view', 'الواجهة الأمامية')}</button>
            <button type="button" data-turn="right" aria-label="${tr('Rotate right', 'تدوير لليمين')}"><b aria-hidden="true">↷</b></button></div></div>
        <span class="gift-sr" id="gift-keys">${tr('Use the arrow keys to turn or tilt. Press Home for the front view.', 'استخدم مفاتيح الأسهم للتدوير والإمالة، واضغط مفتاح البداية لعرض الواجهة الأمامية.')}</span>
      </section>
      <form class="gift-editor" id="gift-editor">
        <section class="gift-block">
          ${tiles('product', tr('Choose a gift','اختر الهدية'), (code, name) => `<img src="products/${code}.png" alt=""><strong>${name}</strong>`, 'gift-products')}
          <label>${tr('Production material','خامة التصنيع')}<select id="gift-material" name="material">${Object.entries(materials).map(([code,names])=>`<option value="${code}" ${code===s.material?'selected':''}>${names[i]}</option>`).join('')}</select></label>
          ${tiles('colour', tr('Base colour','لون الهدية'), (code, name) => `<i class="gift-swatch" data-swatch="${code}"></i>${name}`, 'gift-colours')}
        </section>
        <section class="gift-block"><h2>${tr('Your design', 'تصميمك')}</h2>
          <label for="message">${tr('Personalised text', 'النص المخصّص')}</label>
          <input id="message" name="message" dir="auto" maxlength="60" placeholder="${tr('Add a name or message', 'أضف اسماً أو رسالة')}" value="${esc(s.message)}">
          <div class="gift-upload-row"><label class="gift-upload"><strong>${tr('Upload a logo', 'رفع شعار')}</strong>
            <span>PNG, JPG, WebP · ${tr('up to 10 MB', 'حتى ١٠ م.ب.')}</span><input id="art" type="file" accept="image/png,image/jpeg,image/webp"></label>
            <button type="button" class="gift-text-button" id="remove-art" ${s.artFile ? '' : 'hidden'}>${tr('Remove logo','إزالة الشعار')}</button></div>
          <div class="gift-upload-status" id="art-status" role="status" dir="auto">${esc(s.artFile?.name || '')}</div>
          <div class="gift-more"><div class="gift-control-grid">${select('placement','placement',tr('Placement','موضع التصميم'))}
            ${select('textSize','text-size',tr('Text size','حجم النص'))}${select('ink','ink',tr('Text colour','لون النص'))}</div></div>
        </section>
        <section class="gift-block">
          ${tiles('finish', tr('Print finish','تشطيب الطباعة'), (code, name) => `<i class="gift-finish-swatch" data-finish="${code}"></i>${name}`, 'gift-finishes')}
          <p class="gift-finish-note" data-finish-note>${giftFinishNotes[s.finish][i]}</p>
        </section>
        <section class="gift-block gift-order"><label>${tr('Quantity','الكمية')}<input id="qty" name="quantity" type="number" min="1" max="100000" step="1" required value="${esc(s.quantity)}"></label>
          <button type="submit" id="gift-next" class="gift-submit">${tr('Request a quote','طلب عرض سعر')}</button>
          <p>${tr('These are sample products. We’ll confirm the artwork, finish and price before production.', 'هذه منتجات تجريبية. سنؤكد التصميم والتشطيب والسعر معك قبل الإنتاج.')}</p>
          <button type="button" class="gift-text-button" id="gift-reset">${tr('Start a new design','بدء تصميم جديد')}</button></section>
      </form>
    </div>${footer()}</main>`;
}

function bindGiftBuilder() {
  const root = document.querySelector('[data-gift-builder]'), host = root.querySelector('#product-stage');
  const editor = root.querySelector('#gift-editor'), status = editor.querySelector('#art-status');
  const picker = editor.querySelector('#art'), remove = editor.querySelector('#remove-art');
  const next = editor.querySelector('#gift-next'), i = lang === 'ar' ? 1 : 0;
  let alive = true, viewer = null;
  function refresh() {
    const s = giftState, special = s.finish === 'engraved' || s.finish === 'foil';
    host.dataset.product = s.product;
    host.querySelector('[data-model-name]').textContent = giftLabel('product', s.product);
    host.querySelector('[data-finish-name]').textContent = giftLabel('finish', s.finish);
    host.querySelector('[data-sample-lettering]').hidden = Boolean(s.message.trim() || s.artFile);
    root.querySelector('[data-finish-note]').textContent = giftFinishNotes[s.finish][i];
    editor.elements.ink.disabled = special;
    const photo = host.querySelector('[data-photo]'), src = 'products/' + s.product + '.png';
    if (photo.getAttribute('src') !== src) photo.src = src;
    const image = host.querySelector('[data-photo-logo]');
    if (s.artUrl) { if (image.getAttribute('src') !== s.artUrl) image.src = s.artUrl; } else image.removeAttribute('src');
    image.hidden = !s.artUrl;
    host.querySelector('[data-photo-text]').textContent = s.message || (!s.artFile ? studioText('Dukaan', 'دكان') : '');
    const overlay = host.querySelector('.gift-photo-art');
    Object.assign(overlay.dataset, { placement: s.placement, ink: s.ink, size: s.textSize, finish: s.finish });
    remove.hidden = !s.artFile;
    viewer?.update();
  }
  function showLogoStatus() {
    const s = giftState, name = s.artFile?.name || '';
    next.disabled = s.readingLogo;
    if (s.readingLogo) status.textContent = studioText('Reading logo…', 'جارٍ فتح الشعار…');
    else if (s.artError) {
      const invalid = studioText('Choose a PNG, JPG or WebP image up to 10 MB.', 'اختر صورة PNG أو JPG أو WebP بحجم لا يتجاوز ١٠ ميجابايت.');
      status.textContent = invalid + (name ? ' ' + studioText('Current logo', 'الشعار الحالي') + ' · ' + name : '');
    } else status.textContent = name;
    refresh();
  }
  const change = event => {
    const input = event.target;
    if (!Object.hasOwn(giftOptions, input.name) && !['message','quantity','material'].includes(input.name)) return;
    giftState[input.name] = input.value;
    if (input.name==='product') {
      const options=ServiceQuotes.giftMaterials(input.value);
      if (!Object.hasOwn(options,giftState.material)) giftState.material=Object.keys(options)[0];
      const material=editor.elements.material;
      material.replaceChildren(...Object.entries(options).map(([value,label])=>new Option(label[i],value)));
      material.value=giftState.material;
    }
    if (input.name==='product' && location.hash.startsWith('#/builder/')) {
      history.replaceState(history.state,'','#/builder/'+input.value);
    }
    refresh();
  };
  editor.addEventListener('input', change); editor.addEventListener('change', change);
  giftLogoEvents.addEventListener('change', showLogoStatus); showLogoStatus();
  import('./interactive/gift.js').then(module => {
    if (alive) viewer = module.mountGiftStudio(host, giftState, lang);
  }).catch(() => {
    if (!alive) return;
    host.dataset.renderer = 'photo';
    root.querySelector('#gift-gesture').textContent = studioText('Photo preview', 'معاينة بالصورة');
    host.querySelector('[data-view-controls]').hidden = true;
    host.querySelector('[data-gift-surface]').removeAttribute('tabindex');
    host.querySelector('[data-gift-surface]').removeAttribute('aria-describedby');
    host.querySelector('[data-gift-surface]').setAttribute('aria-label', studioText('Gift photo', 'صورة الهدية'));
  });
  remove.onclick = () => { picker.value = ''; setGiftLogo(null); };
  picker.onchange = () => {
    const file = picker.files[0];
    if (file) { picker.value = ''; setGiftLogo(file); }
  };
  editor.querySelector('#gift-reset').onclick = () => {
    if (location.hash.startsWith('#/builder/')) history.replaceState(history.state,'','#/builder');
    setGiftLogo(null); Object.assign(giftState, giftDefault()); draft = null; pendingFile = null; render();
  };
  editor.onsubmit = event => {
    event.preventDefault(); if (next.disabled || !editor.reportValidity()) return;
    const s = giftState, method = s.finish === 'engraved' ? 'engrave' : s.finish === 'foil' ? 'foil' : 'uv';
    draft = { kind:'gift', serviceCode:'gifts', materialCode:s.material, material:ServiceQuotes.giftMaterials(s.product)[s.material][i] };
    const add = (key, code) => { draft[key] = giftLabel(key, code); draft[key + 'Code'] = code; };
    add('product', s.product); add('colour', s.colour); add('method', method); add('finish', s.finish);
    if (s.message) { draft.message = s.message; if (method === 'uv') add('ink', s.ink); add('textSize', s.textSize); }
    if (s.message || s.artFile) add('placement', s.placement);
    if (s.artFile) draft.filename = s.artFile.name;
    s.artError = false; draft.quantity = s.quantity; pendingFile = s.artFile; location.hash = '#/contact/gifts';
  };
  return () => { alive = false; giftLogoEvents.removeEventListener('change', showLogoStatus); viewer?.dispose(); };
}
