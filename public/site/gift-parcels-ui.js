function giftParcelsMarkup(locale, editable) {
  const ar = locale === 'ar';
  const t = (english, arabic) => ar ? arabic : english;
  return `<section class="gift-parcels" data-gift-parcels hidden aria-label="${t('Gift boxes in this quote', 'صناديق الهدايا في عرض السعر')}">
    <div class="parcel-heading">
      <h3 data-parcel-position tabindex="-1" aria-live="polite" aria-atomic="true"></h3>
      <div class="parcel-controls" role="group" aria-label="${t('Choose a box to preview', 'اختر صندوقاً للمعاينة')}">
        <button type="button" data-parcel-prev aria-label="${t('Previous box', 'الصندوق السابق')}"><span aria-hidden="true">${ar ? '→' : '←'}</span></button>
        <button type="button" data-parcel-next aria-label="${t('Next box', 'الصندوق التالي')}"><span aria-hidden="true">${ar ? '←' : '→'}</span></button>
      </div>
    </div>
    <div class="parcel-jump" data-parcel-jump-controls hidden>
      <label>${t('Go to box', 'انتقل إلى الصندوق')} <input type="text" inputmode="numeric" dir="ltr" data-parcel-jump></label>
      <button type="button" data-parcel-go>${t('Go', 'انتقل')}</button>
    </div>
    <p class="parcel-spec"><span data-parcel-size></span><span data-parcel-packaging-name></span><span data-parcel-price></span></p>
    <p class="parcel-to" hidden>${t('For', 'إلى')} <bdi dir="auto" data-parcel-to></bdi></p>
    <ul class="parcel-contents" data-parcel-contents aria-label="${t('Items in this box', 'محتويات هذا الصندوق')}"></ul>
    <p class="parcel-card" data-parcel-card hidden></p>
    ${editable ? `<details class="parcel-personalise" data-parcel-personalise>
      <summary>${t('Personalise this box', 'خصّص هذا الصندوق')}</summary>
      <div class="parcel-fields parcel-personal-fields">
        <label>${t('Packaging · sample price', 'التغليف والسعر التقديري')}<select data-parcel-packaging></select></label>
        <label><span>${t('Recipient (optional)', 'اسم المستلم (اختياري)')} <small data-parcel-recipient-count dir="ltr" aria-hidden="true"></small></span>
          <input type="text" dir="auto" maxlength="80" autocomplete="off" data-parcel-recipient></label>
        <label class="parcel-message-field"><span>${t('Gift card message (optional)', 'رسالة بطاقة الهدية (اختيارية)')} <small data-parcel-message-count dir="ltr" aria-hidden="true"></small></span>
          <textarea rows="2" dir="auto" maxlength="280" data-parcel-message></textarea></label>
      </div>
    </details>
    <p class="parcel-personal-status" data-parcel-personal-status role="status" aria-live="polite" aria-atomic="true"></p>
    <details class="parcel-transfer" data-parcel-transfer>
      <summary>${t('Move items between boxes', 'انقل القطع بين الصناديق')}</summary>
      <div class="parcel-fields">
        <label class="parcel-key-field">${t('Item to move', 'القطعة المراد نقلها')}<select data-parcel-key></select></label>
        <label>${t('Quantity to move', 'الكمية المراد نقلها')}<input type="text" inputmode="numeric" dir="ltr" data-parcel-quantity></label>
        <label>${t('Move to', 'انقل إلى')}<select data-parcel-target>
          <option value="existing">${t('Existing box', 'صندوق موجود')}</option>
          <option value="new">${t('New box', 'صندوق جديد')}</option>
        </select></label>
        <label data-parcel-destination-field>${t('Destination box number', 'رقم الصندوق المطلوب')}<input type="text" inputmode="numeric" dir="ltr" data-parcel-destination></label>
      </div>
      <button class="parcel-move" type="button" data-parcel-move>${t('Move to box', 'انقل إلى الصندوق')}</button>
    </details>` : ''}
    <p class="parcel-status" data-parcel-status role="status" aria-live="polite" aria-atomic="true"></p>
  </section>`;
}

function mountGiftParcels(host, locale, {navigate, transfer, personalise} = {}) {
  const Q = ServiceQuotes, ar = locale === 'ar';
  const t = (english, arabic) => ar ? arabic : english;
  const $ = selector => host.querySelector(selector);
  const number = new Intl.NumberFormat(ar ? 'ar-QA-u-nu-arab' : 'en-GB');
  const plain = new Intl.NumberFormat(ar ? 'ar-QA-u-nu-arab' : 'en-GB', {useGrouping:false});
  const money = new Intl.NumberFormat(ar ? 'ar-QA-u-nu-arab' : 'en-QA', {
    style:'currency', currency:'QAR', minimumFractionDigits:0, maximumFractionDigits:2
  });
  const keyInput = $('[data-parcel-key]'), quantity = $('[data-parcel-quantity]');
  const target = $('[data-parcel-target]'), destination = $('[data-parcel-destination]');
  const move = $('[data-parcel-move]'), jump = $('[data-parcel-jump]'), status = $('[data-parcel-status]');
  const editor = $('[data-parcel-personalise]'), personalStatus = $('[data-parcel-personal-status]');
  const fields = editor ? {
    packaging:$('[data-parcel-packaging]'), recipient:$('[data-parcel-recipient]'), message:$('[data-parcel-message]')
  } : null;
  const changes = new Map();
  let current, contentsKey = '', busy = false;
  let draft, savedIndex, writing = 0;

  function integer(value) {
    const digits = value.trim().replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660)
      .replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0);
    return /^\d+$/.test(digits) && Number.isSafeInteger(Number(digits)) ? Number(digits) : NaN;
  }

  function selectedPart() {
    return current?.group.parts.find(part => part.key === keyInput?.value);
  }

  function showError(code) {
    const limit = number.format(selectedPart()?.count || 1);
    const messages = {
      capacity:t('These items do not fit together in the destination box. Choose another box or move fewer pieces.',
        'لا تتّسع وجهة النقل لهذه القطع معاً. اختر صندوقاً آخر أو انقل عدداً أقل.'),
      quantity:t('Enter a whole quantity between 1 and ' + limit + '.', 'أدخل عدداً صحيحاً من ١ إلى ' + limit + '.'),
      destination:t('Choose another box in this quote or select a new box.', 'اختر صندوقاً آخر في عرض السعر أو حدّد صندوقاً جديداً.'),
      empty:t('Keep an item in this box when creating a new one.', 'اترك قطعة في هذا الصندوق عند إنشاء صندوق جديد.'),
      personalised:t('Keep a gift in a box with a recipient or a message. Clear those details to move its last gift.',
        'اترك هدية في الصندوق الذي يحمل اسم مستلم أو رسالة. لنقل الهدية الأخيرة، امسح الاسم والرسالة أولاً.'),
      jump:t('Enter a box number from 1 to ' + number.format(current?.total || 1) + '.',
        'أدخل رقم صندوق من ١ إلى ' + number.format(current?.total || 1) + '.')
    };
    status.textContent = code ? messages[code] || t('The move could not be saved. Try again.', 'تعذّر حفظ النقل. حاول مجدداً.') : '';
  }

  function renderDetails() {
    if (!current) return;
    const {index, group, details} = current, edits = changes.get(index) || {};
    const values = {...details};
    for (const [key, entry] of Object.entries(edits)) {
      if (!entry.error) values[key] = entry.value;
    }
    // The store trims text. Leave the typing buffer and selection intact until the customer leaves the field.
    if (draft?.index === index && !edits[draft.key]) {
      values[draft.key] = draft.value;
    }
    const packagingName = Q.giftBoxPackaging[values.packaging].name[ar ? 1 : 0];
    $('[data-parcel-packaging-name]').textContent = packagingName;
    $('[data-parcel-price]').textContent = t('Packaging ', 'التغليف ') + money.format(Q.giftBoxPrice(values.packaging, group.size));
    const recipient = $('[data-parcel-to]');
    recipient.textContent = values.recipient.trim();
    recipient.parentElement.hidden = !recipient.textContent;
    if (!fields || !personalise) return;

    if (fields.packaging.dataset.size !== group.size) {
      fields.packaging.dataset.size = group.size;
      fields.packaging.replaceChildren(...Object.entries(Q.giftBoxPackaging).map(([key, pack]) =>
        new Option(money.format(Q.giftBoxPrice(key, group.size)) + ' · ' + pack.name[ar ? 1 : 0], key)));
    }
    for (const [key, control] of Object.entries(fields)) {
      if (control.value !== values[key]) control.value = values[key];
      control.setAttribute('aria-invalid', String(Boolean(edits[key]?.error)));
      if (key !== 'packaging') {
        $('[data-parcel-' + key + '-count]').textContent = number.format(values[key].length) + ' / ' + number.format(control.maxLength);
      }
    }
    const entries = Object.values(edits), failure = entries.find(entry => entry.error);
    let notice = '';
    if (failure) {
      notice = failure.error === 'capacity'
        ? t('There isn’t room for a gift card in this box. Move a gift to another box, then add your message again.',
          'لا يتّسع هذا الصندوق لبطاقة الهدية. انقل هدية إلى صندوق آخر ثم أضف رسالتك مجدداً.')
        : t('This change could not be saved. Try again.', 'تعذّر حفظ هذا التغيير. حاول مجدداً.');
    } else if (entries.length) notice = t('Saving…', 'جارٍ الحفظ…');
    else if (savedIndex === index) notice = t('Saved', 'تم الحفظ');
    personalStatus.dataset.state = failure ? 'error' : entries.length ? 'saving' : notice ? 'saved' : '';
    if (personalStatus.textContent !== notice) personalStatus.textContent = notice;
  }

  async function saveField(key) {
    if (!current || !personalise) return;
    const index = current.index, control = fields[key], edits = changes.get(index) || {};
    let value = control.value;
    if (control.maxLength > 0 && value.length > control.maxLength) {
      value = value.slice(0, control.maxLength).replace(/[\uD800-\uDBFF]$/u, '');
      control.value = value;
    }
    if (key !== 'packaging') draft = {index, key, value};
    if (edits[key]?.value === value || (!edits[key] && current.details[key] === value)) {
      renderDetails();
      return;
    }
    const request = {value};
    edits[key] = request;
    changes.set(index, edits);
    writing++;
    move.disabled = true;
    renderDetails();
    let result;
    try {
      result = await personalise(index, {[key]:value});
    } catch (error) {
      result = {error:error?.code || 'save'};
    }
    writing--;
    move.disabled = busy || writing > 0;
    // An older response can arrive after another keystroke, a parcel switch or a split reset.
    if (changes.get(index)?.[key] !== request) return;
    if (result?.error) {
      edits[key] = {error:result.error};
      if (draft?.index === index && draft.key === key) draft = null;
    } else {
      delete edits[key];
      if (!Object.keys(edits).length) changes.delete(index);
    }
    if (current?.index !== index) return;
    if (result?.details) current.details[key] = result.details[key];
    if (!result?.error) savedIndex = index;
    renderDetails();
  }

  function resetQuantity() {
    const part = selectedPart();
    quantity.value = plain.format(1);
    quantity.readOnly = !part || part.count === 1;
    quantity.setAttribute('aria-invalid', 'false');
  }

  function goTo(value) {
    if (!current) return;
    const next = integer(value) - 1;
    if (!Number.isInteger(next) || next < 0 || next >= current.total) {
      jump.setAttribute('aria-invalid', 'true');
      showError('jump');
      return;
    }
    jump.setAttribute('aria-invalid', 'false');
    showError('');
    if (next !== current.index) navigate?.(next);
  }

  async function moveItem() {
    if (!current || !transfer || busy || writing) return;
    const part = selectedPart(), count = integer(quantity.value);
    if (!part || !Number.isInteger(count) || count < 1 || count > part.count) {
      quantity.setAttribute('aria-invalid', 'true');
      showError('quantity');
      return;
    }
    const to = target.value === 'new' ? 'new' : integer(destination.value) - 1;
    if (to !== 'new' && (!Number.isInteger(to) || to < 0 || to >= current.total || to === current.index)) {
      destination.setAttribute('aria-invalid', 'true');
      showError('destination');
      return;
    }
    busy = true;
    move.disabled = true;
    showError('');
    try {
      const result = await transfer({from:current.index, to, key:part.key, count});
      if (result?.error) showError(result.error);
    } catch {
      showError('save');
    } finally {
      busy = false;
      move.disabled = writing > 0;
    }
  }

  $('[data-parcel-prev]').onclick = () => { if (current?.index > 0) navigate?.(current.index - 1); };
  $('[data-parcel-next]').onclick = () => { if (current && current.index + 1 < current.total) navigate?.(current.index + 1); };
  $('[data-parcel-go]').onclick = () => goTo(jump.value);
  jump.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); goTo(jump.value); } };
  jump.oninput = () => { jump.setAttribute('aria-invalid', 'false'); showError(''); };
  if (editor) {
    editor.hidden = !personalise;
    fields.packaging.onchange = () => saveField('packaging');
    for (const key of ['recipient', 'message']) {
      fields[key].oninput = () => saveField(key);
      fields[key].onblur = () => { draft = null; renderDetails(); };
    }
  }
  if (move) {
    keyInput.onchange = () => { resetQuantity(); showError(''); };
    quantity.oninput = () => { quantity.setAttribute('aria-invalid', 'false'); showError(''); };
    destination.oninput = () => { destination.setAttribute('aria-invalid', 'false'); showError(''); };
    target.onchange = () => { $('[data-parcel-destination-field]').hidden = target.value === 'new'; showError(''); };
    move.onclick = moveItem;
    destination.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); moveItem(); } };
  }

  function update({split, index = 0, lines = [], plan, packaging, message = '', details} = {}) {
    const total = split ? Q.splitBoxCount(split) : 0;
    host.hidden = !total;
    if (!total) {
      current = null; contentsKey = ''; draft = null; savedIndex = null; changes.clear(); showError('');
      if (move) $('[data-parcel-transfer]').open = false;
      if (editor) editor.open = false;
      return;
    }
    index = Number.isSafeInteger(index) ? Math.min(Math.max(index, 0), total - 1) : 0;
    const {group} = Q.splitBoxAt(split, index);
    const hasCard = group.parts.some(part => part.key === 'card'), localCards = split.version === 2;
    const selectionChanged = !current || current.index !== index || current.total !== total;
    if (current && current.total !== total) changes.clear();
    if (selectionChanged) { draft = null; savedIndex = null; }
    current = {index, total, group, details:{packaging:group.packaging || packaging, recipient:group.recipient || '',
      message:group.message ?? (hasCard ? message : ''), ...details}};
    const position = t('Box ' + number.format(index + 1) + ' of ' + number.format(total),
      'الصندوق ' + number.format(index + 1) + ' من ' + number.format(total));
    const heading = $('[data-parcel-position]');
    if (heading.textContent !== position) heading.textContent = position;
    host.dataset.parcelIndex = String(index);
    host.dataset.parcelTotal = String(total);
    $('[data-parcel-prev]').disabled = index === 0;
    $('[data-parcel-next]').disabled = index === total - 1;
    $('[data-parcel-jump-controls]').hidden = total <= 5;
    if (selectionChanged) {
      jump.value = plain.format(index + 1);
      jump.setAttribute('aria-invalid', 'false');
      if (move) {
        destination.value = plain.format(index + 1 === total ? 1 : index + 2);
        destination.setAttribute('aria-invalid', 'false');
        target.value = 'existing';
        $('[data-parcel-destination-field]').hidden = false;
      }
      showError('');
    }
    const size = Q.giftBoxSizes[group.size].name[ar ? 1 : 0];
    $('[data-parcel-size]').textContent = size + ' · ' + Q.giftBoxDimensionsLabel(group.size, locale) + t(' inside', ' من الداخل');
    renderDetails();

    const byKey = new Map(plan.pieces.map(piece => [piece.key, piece]));
    const skuCounts = new Map();
    for (const line of lines) {
      const sku = shopLineSku(line);
      skuCounts.set(sku, (skuCounts.get(sku) || 0) + 1);
    }
    const quantities = new Map();
    const nameFor = lineIndex => {
      const line = lines[lineIndex], sku = shopLineSku(line), name = shopLineProduct(line).name[ar ? 1 : 0];
      return skuCounts.get(sku) > 1 ? name + t(' · design ', ' · التصميم ') + number.format(lineIndex + 1) : name;
    };
    const options = [];
    for (const part of group.parts) {
      if (part.key === 'card' && localCards) continue;
      const piece = byKey.get(part.key);
      if (!piece) continue;
      let name = t('Gift card', 'بطاقة الهدية');
      if (part.key !== 'card') {
        quantities.set(piece.line, (quantities.get(piece.line) || 0) + part.count);
        name = nameFor(piece.line);
        if (lines[piece.line].quantity > 1) {
          name += piece.count > 1 ? t(' · stack', ' · مجموعة') : t(' · piece ', ' · القطعة ') + number.format(piece.copy + 1);
        }
      }
      options.push({key:part.key, count:part.count, label:name + ' × ' + number.format(part.count)});
    }
    const signature = JSON.stringify([index, options]);
    if (contentsKey !== signature) {
      contentsKey = signature;
      const items = Array.from(quantities, ([line, count]) => {
        const li = document.createElement('li');
        li.dataset.parcelLine = String(line);
        li.textContent = nameFor(line) + ' × ' + number.format(count);
        return li;
      });
      $('[data-parcel-contents]').replaceChildren(...items);
      if (keyInput) {
        const previous = selectionChanged ? '' : keyInput.value;
        keyInput.replaceChildren(...options.map(o => new Option(o.label, o.key)));
        if (options.some(o => o.key === previous)) keyInput.value = previous;
        resetQuantity();
      }
    }
    const card = $('[data-parcel-card]');
    card.hidden = localCards ? !hasCard : !message.trim();
    if (localCards || card.hidden) {
      card.textContent = card.hidden ? '' : t('Gift card enclosed', 'بطاقة الهدية مرفقة');
    } else {
      let cardIndex = 0;
      for (const run of split.groups) {
        if (run.parts.some(part => part.key === 'card')) break;
        cardIndex += run.repeat;
      }
      card.textContent = index === cardIndex ? t('Gift card enclosed', 'بطاقة الهدية مرفقة') :
        t('Gift card in box ', 'بطاقة الهدية في الصندوق ') + number.format(cardIndex + 1);
    }
  }

  return {update, showError};
}
