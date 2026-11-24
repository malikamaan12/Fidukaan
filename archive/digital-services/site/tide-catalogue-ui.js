const tideCopy = {
  en: {
    title:'Plan your product catalogue', intro:'Tell us about your collection so we can prepare a quote for your website.',
    brief:'Catalogue brief', count:'Number of products', languages:'Catalogue languages', date:'Target launch date',
    select:'Choose languages', en:'English', ar:'Arabic', both:'English and Arabic',
    countHint:'Count each product once, across all languages.', dateHint:'Your preferred launch date helps us plan the work.',
    notes:'Additional project notes (optional)', notesHint:'For example, tell us whether your photos and product descriptions are ready.', link:'View the Tide Objects example',
    sample:'Sample prices in QAR', rateHelp:'These sample rates are editable. Product entry covers one language. A bilingual catalogue adds translation for each product.',
    errors:{productCount:'Enter a whole number from 1 to 100,000.',catalogueLanguages:'Choose English, Arabic or both.',targetLaunchDate:'Choose today or a future launch date.'}
  },
  ar: {
    title:'خطّط لكتالوج منتجاتك', intro:'عرّفنا بمجموعتك لنُعدّ عرض سعر لموقعك.',
    brief:'تفاصيل الكتالوج', count:'عدد المنتجات', languages:'لغات الكتالوج', date:'تاريخ الإطلاق المستهدف',
    select:'اختر اللغات', en:'الإنجليزية', ar:'العربية', both:'العربية والإنجليزية',
    countHint:'احسب كل منتج مرة واحدة مهما تعدّدت اللغات.', dateHint:'يساعدنا موعد الإطلاق الذي تفضّله على تخطيط العمل.',
    notes:'ملاحظات إضافية عن المشروع (اختياري)', notesHint:'مثلاً، أخبرنا إذا كانت صور المنتجات وأوصافها جاهزة.', link:'اعرض نموذج أواني مدّ',
    sample:'أسعار تجريبية بالريال القطري', rateHelp:'يمكنك تعديل هذه الأسعار التجريبية. يشمل إدخال المنتجات لغة واحدة، ويُضاف بند ترجمة لكل منتج عند اختيار اللغتين.',
    errors:{productCount:'أدخل عدداً صحيحاً بين ١ و١٠٠٬٠٠٠.',catalogueLanguages:'اختر الإنجليزية أو العربية أو اللغتين.',targetLaunchDate:'اختر اليوم أو تاريخاً لاحقاً للإطلاق.'}
  }
};

function tideScopeMarkup(brief, locale) {
  if (!brief) return '';
  const c = tideCopy[locale], tag = locale==='ar' ? 'ar-QA-u-nu-arab' : 'en-GB';
  const date = new Intl.DateTimeFormat(tag,{calendar:'gregory',timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(brief.targetLaunchDate+'T00:00:00Z'));
  const rows = [[c.count,new Intl.NumberFormat(tag).format(brief.productCount)],[c.languages,c[brief.catalogueLanguages]],[c.date,date]];
  return `<section class="tide-scope" aria-label="${c.brief}"><h3>${c.brief}</h3><dl>${rows.map(([key,value])=>`<div><dt>${key}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></section>`;
}

function tideBriefFields(locale) {
  const c = tideCopy[locale];
  return `<fieldset class="tide-fields" data-tide-fields><legend>${c.brief}</legend>
    <label>${c.count}<input name="productCount" inputmode="numeric" type="text" required maxlength="12" aria-label="${c.count}" aria-describedby="tide-count-hint tide-count-error">
      <small id="tide-count-hint">${c.countHint}</small><span class="tide-error" id="tide-count-error" data-error="productCount"></span></label>
    <label>${c.languages}<select name="catalogueLanguages" required aria-label="${c.languages}" aria-describedby="tide-languages-error"><option value="">${c.select}</option>
      ${['en','ar','both'].map(code=>`<option value="${code}">${c[code]}</option>`).join('')}</select>
      <span class="tide-error" id="tide-languages-error" data-error="catalogueLanguages"></span></label>
    <label class="tide-date">${c.date}<input type="date" name="targetLaunchDate" required aria-label="${c.date}" aria-describedby="tide-date-hint tide-date-error">
      <small id="tide-date-hint">${c.dateHint}</small><span class="tide-error" id="tide-date-error" data-error="targetLaunchDate"></span></label></fieldset>`;
}

function tideEnquiryLayout(project,form) {
  const c = tideCopy[lang];
  return `<main class="tide-enquiry">${studioNavigation('#/portfolio',studioText('Portfolio','الأعمال'))}
    <section class="studio-shell columns tide-layout"><div class="tide-reference">
      <h1 data-tide-title>${c.title}</h1><p data-tide-intro>${c.intro}</p>
      <div id="draft-summary" class="tide-reference-card"><img src="portfolio/tide-cup.webp" alt="" width="960" height="476">
      <div><span>${studioText('Portfolio reference','المشروع المرجعي')}</span><h2>${projectText(project.name)}</h2>
      <a class="pf-text-link" href="${projectPath('websites',project)}">${c.link}</a></div></div></div>
      <div class="panel tide-form-panel">${form}</div></section>${footer()}</main>`;
}

// The browser accepts Western, Arabic-Indic and Persian digits. The API stores a number.
function tideCountDigits(value) {
  return value.trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0));
}

function bindTideFields(form) {
  const group = form.querySelector('[data-tide-fields]');
  if (!group) return;
  const fields = form.elements, page = form.closest('.tide-enquiry'), c = tideCopy[lang], touched = new Set();
  const controls = ['productCount','catalogueLanguages','targetLaunchDate'].map(key=>fields.namedItem(key));
  function validate(field, reveal = false) {
    const [count,languages,date] = controls;
    date.min = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    let valid;
    if (field===count) {
      const value = tideCountDigits(count.value);
      valid = /^\d+$/.test(value) && Number(value)>=1 && Number(value)<=100000;
    } else if (field===languages) valid = ['en','ar','both'].includes(languages.value);
    else valid = /^\d{4}-\d\d-\d\d$/.test(date.value) && date.value>=date.min;
    field.setCustomValidity(valid?'':c.errors[field.name]);
    if (reveal) touched.add(field.name);
    const shown = !valid && touched.has(field.name);
    field.setAttribute('aria-invalid',String(shown));
    group.querySelector('[data-error="'+field.name+'"]').textContent = shown ? c.errors[field.name] : '';
  }
  function sync() {
    const active = fields.service.value==='websites';
    group.disabled = !active;
    group.hidden = !active;
    fields.details.required = !active;
    fields.details.placeholder = active ? c.notesHint : L().placeholder;
    form.querySelector('[data-tide-notes]').textContent = active ? c.notes : t().details;
    page.querySelector('[data-tide-title]').textContent = active ? c.title : t().navContact;
    page.querySelector('[data-tide-intro]').textContent = active ? c.intro : t().ctaText;
    for (const field of controls) validate(field);
  }
  for (const field of controls) {
    field.addEventListener('input',()=>validate(field));
    field.addEventListener('change',()=>validate(field));
    field.addEventListener('blur',()=>{ if (field.value) validate(field,true); });
    field.addEventListener('invalid',()=>validate(field,true));
  }
  form.addEventListener('reset',()=>{touched.clear();queueMicrotask(sync);});
  fields.service.addEventListener('change',sync);
  sync();
}
