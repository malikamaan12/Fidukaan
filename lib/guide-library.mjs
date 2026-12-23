export const topics = {
  "light": "Shadow lamps",
  "corporate": "Corporate gifting",
  "tenders": "Tenders & suppliers",
  "bulk": "Bulk orders",
  "gifts": "Personalised gifts",
  "qatar": "Qatar keepsakes",
  "files": "Design & files",
  "finish": "Materials & finishes",
  "events": "Events & exhibitions",
  "home": "Desk & home"
};
export const resources = {
  "portal": [
    "Qatar Ministry of Finance · Monaqasat procurement portal",
    "https://monaqasat.mof.gov.qa/"
  ],
  "qualification": [
    "Ministry of Finance · Supplier and service provider classification guide (Arabic, PDF)",
    "https://monaqasat.mof.gov.qa/PDF/SupplierServiceProviderClassificationUG.pdf"
  ],
  "design": [
    "Prusa Research · Designing for 3D printing",
    "https://help.prusa3d.com/article/modeling-with-3d-printing-in-mind_164135"
  ],
  "materials": [
    "Prusa Research · Filament material guide",
    "https://help.prusa3d.com/filament-material-guide"
  ],
  "format": [
    "3MF Consortium · What a 3MF file can contain",
    "https://3mf.io/resources/why-use-3mf-for-additive-manufacturing/"
  ],
  "souq": [
    "Visit Qatar · Souq Waqif",
    "https://visitqatar.com/intl-en/things-to-do/shopping/souqs/souq-waqif"
  ],
  "corniche": [
    "Visit Qatar · The Doha Corniche",
    "https://visitqatar.com/intl-en/things-to-do/romantic-getaway/places/the-corniche"
  ],
  "zubarah": [
    "Qatar Museums · Al Zubarah",
    "https://qm.org.qa/en/visit/heritage-sites/al-zubarah/"
  ],
  "optics": [
    "University of Kentucky · Light sources and the edges of shadows",
    "https://www.pa.uky.edu/sciworks/qlight.htm"
  ]
};

export const directory = '/en/guides';
export const guideRoot = locale => '/'+locale+'/guides';
export const guideLanguages = ['en','ar'];
// Only short summaries travel with the Worker. The full article bodies live
// in static assets or a single bilingual D1 record.
export const guideManifest = library => library.map(({slug,title,image,date,ar,topic,product,label,description,tool,brief})=>({
  slug,title,titleAr:ar.title,image,date,topic,product,label,description,
  ar:{title:ar.title,description:ar.description,label:ar.label},tool:tool||null,brief:Boolean(brief)
}));
export const site = 'https://fidukaan.com';
export const featured = ['wall-projection-lamp-qatar','corporate-gifting-supplier-qatar','bulk-3d-printing-qatar','qatar-3d-printing-tender-search'];
const neighbours = { light:'finish',corporate:'bulk',tenders:'corporate',bulk:'tenders',gifts:'qatar',qatar:'events',files:'finish',finish:'files',events:'corporate',home:'gifts' };

export function loadGuides(editions) {
  const library = [];
  const used = new Set();
  const titles = new Set();
  const paragraphs = new Set();
  const summaries = new Set();
  const takeaways = new Set();
  const valid = (value) => typeof value==='string' && value.trim().length>0;
  const arabic = v=>valid(v)&&/\p{Script=Arabic}/u.test(v);
  for(const { date, topic, articles } of editions) {
    if (!Object.hasOwn(topics,topic) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        new Date(date).toISOString().slice(0,10)!==date || !articles.length) throw Error('Invalid guide edition '+topic);
    for (const entry of articles) {
      const { slug,title,description,product,image,label,ref,steps,sections } = entry;
      const requireField = (ok,name) => { if(!ok) throw Error(slug+' needs a valid '+name); };
      requireField(/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(slug) && !used.has(slug),'unique URL');
      requireField(valid(title)&&!titles.has(title.toLowerCase())&&valid(description)&&valid(label),'headline, summary and product label');
      requireField(/^[a-z0-9-]+$/.test(product)&&/^\/site\/shop-media\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(image),'catalogue visual');
      requireField(!ref||Object.hasOwn(resources,ref),'source');
      requireField(!entry.brief||(Array.isArray(entry.brief)&&entry.brief.length>=3&&entry.brief.every(valid)),'copyable template');
      requireField(!entry.example||entry.tool,'calculator for the example');
      requireField(steps.length===3&&steps.every(valid)&&new Set(steps).size===3,'checklist');
      requireField(sections.length>=2 && sections.every(s=>s.length===2 && s.every(valid)),'article body');
      for (const [,body] of sections) {
        requireField(!paragraphs.has(body),'distinct paragraph');
        paragraphs.add(body);
      }
      const ar=entry.ar;
      requireField(ar && [ar.title,ar.description,ar.label,ar.takeaway].every(arabic),'Arabic title, summary, product and takeaway');
      requireField(!titles.has(ar.title)&&valid(entry.takeaway),'unique paired headlines and takeaways');
      requireField(Array.isArray(ar.sections)&&ar.sections.length===sections.length&&ar.sections.every(pair=>
        Array.isArray(pair)&&pair.length===2&&pair.every(arabic)),'complete Arabic sections');
      requireField(Array.isArray(ar.steps)&&ar.steps.length===steps.length&&ar.steps.every(arabic)&&new Set(ar.steps).size===3,'Arabic checklist');
      requireField(entry.brief ? Array.isArray(ar.brief)&&ar.brief.length>=3&&ar.brief.every(arabic) : !ar.brief,'matching Arabic template');
      for(const [,body] of ar.sections){
        requireField(!paragraphs.has(body),'distinct Arabic paragraph');
        paragraphs.add(body);
      }
      for(const locale of [entry,ar]){
        requireField(!summaries.has(locale.description)&&!takeaways.has(locale.takeaway),'distinct summary and takeaway');
        summaries.add(locale.description);
        takeaways.add(locale.takeaway);
      }
      titles.add(ar.title);
      used.add(slug);
      titles.add(title.toLowerCase());
      library.push({...entry, date, topic, path:directory+'/'+slug});
    }
  }
  return library.sort((a,b)=>b.date.localeCompare(a.date));
}

// Related reading favours overlapping subject words, plus a different perspective.
const vocabulary = new WeakMap();
function keywords(item){
  if(vocabulary.has(item)) return vocabulary.get(item);
  const result=new Set((item.title+' '+item.description+' '+(item.steps||[]).join(' ')).toLowerCase()
  .match(/[a-z]{4,}/g)?.filter(w=>!['with','have','that','from','your','then','them','what','check','when','will','first','before','qatar','should','gift','gifts','their','printed','printing','into','make','same','each','they','this','piece'].includes(w)));
  vocabulary.set(item,result);
  return result;
}
export function relatedTo(item, library) {
  if(item.slug==='wall-projection-lamp-qatar'){
    return ['doha-skyline-shadow-lamp','palm-shadow-lamp-entryway','crescent-stars-shadow-lamp'].map(slug=>library.find(other=>other.slug===slug));
  }
  const words=keywords(item);
  const ranked=library.filter(a=>a.slug!==item.slug).map(a=>({a,score:
    [...keywords(a)].filter(w=>words.has(w)).length+(a.product===item.product?2:0)+(a.topic===neighbours[item.topic]?1:0)
  })).sort((x,y)=>y.score-x.score).map(x=>x.a);
  const own=ranked.filter(a=>a.topic===item.topic);
  const outside=ranked.filter(a=>a.topic!==item.topic);
  return [...own.slice(0,2),...outside.slice(0,1)];
}
