const languageOptions = ['en','ar','both'];

const catalogueRates = {
  design: {en:'Catalogue design and setup',ar:'تصميم الكتالوج وإعداده',price:1500},
  entry: {en:'Product entry in the first language',ar:'إدخال المنتجات باللغة الأولى',price:25},
  translation: {en:'Product translation into the second language',ar:'ترجمة المنتجات إلى اللغة الثانية',price:15}
};

export function isTideReference(service, design) {
  return service==='websites' && design?.kind==='portfolio' &&
    design.serviceCode==='websites' && design.referenceCode==='tide-objects';
}

export function qatarDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const value = Object.fromEntries(parts.map(part => [part.type,part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function catalogueBrief(fields, earliest = '') {
  const raw = fields?.productCount;
  const digits = typeof raw==='string' ? raw.trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0)) : raw;
  const productCount = typeof digits==='number' || (typeof digits==='string' && /^\d+$/.test(digits)) ? Number(digits) : NaN;
  if (!Number.isInteger(productCount) || productCount<1 || productCount>100000) return {error:'productCount'};
  const catalogueLanguages = fields.catalogueLanguages;
  if (!languageOptions.includes(catalogueLanguages)) return {error:'catalogueLanguages'};
  const targetLaunchDate = fields.targetLaunchDate;
  const date = typeof targetLaunchDate==='string' && /^\d{4}-\d{2}-\d{2}$/.test(targetLaunchDate)
    ? new Date(targetLaunchDate+'T00:00:00Z') : null;
  if (!date || !Number.isFinite(+date) || date.toISOString().slice(0,10)!==targetLaunchDate || targetLaunchDate<earliest) return {error:'targetLaunchDate'};
  return {brief:{productCount,catalogueLanguages,targetLaunchDate}};
}

export function savedTideBrief(service, storedDesign) {
  let design;
  try { design = JSON.parse(storedDesign); } catch { return null; }
  return isTideReference(service,design) ? catalogueBrief(design).brief ?? null : null;
}

export function catalogueQuoteTemplate(brief) {
  if (!brief) return null;
  const codes = brief.catalogueLanguages==='both' ? ['design','entry','translation'] : ['design','entry'];
  const items = codes.map(code=>{
    const {en,ar,price} = catalogueRates[code];
    return {labels:{en,ar},quantity:code==='design' ? 1 : brief.productCount,price};
  });
  return {brief,items};
}

// Only studio-authored line labels have a reviewed translation. Keep owner edits verbatim.
export function catalogueItemLabels(description) {
  const match = Object.values(catalogueRates).find(rate=>rate.en===description || rate.ar===description);
  return match ? {en:match.en,ar:match.ar} : null;
}
