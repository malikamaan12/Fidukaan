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
