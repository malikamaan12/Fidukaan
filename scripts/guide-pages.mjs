import {guideRoot, site, topics, featured, resources, relatedTo} from '../lib/guide-library.mjs';
import {guideTool} from '../public/site/guide-tools.mjs';

const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json = data => JSON.stringify(data).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
const topicsAr={
  light:'مصابيح الظلال', corporate:'هدايا الشركات', tenders:'المناقصات والمورّدون', bulk:'الطلبات الكبيرة',
  gifts:'هدايا شخصية', qatar:'تذكارات قطر', files:'التصميم والملفات', finish:'الخامات والتشطيب',
  events:'الفعاليات والمعارض', home:'المكتب والمنزل'
};
const sourcesAr={
  portal:'وزارة المالية القطرية · بوابة المشتريات الحكومية',
  qualification:'وزارة المالية · دليل تصنيف المورّدين ومقدّمي الخدمات (PDF)',
  design:'بروسا · تصميم مجسّمات ملائمة للطباعة ثلاثية الأبعاد',
  materials:'بروسا · دليل خامات الطباعة',format:'اتحاد 3MF · محتويات ملف الطباعة',
  souq:'قطر للسياحة · سوق واقف',corniche:'قطر للسياحة · كورنيش الدوحة',
  zubarah:'متاحف قطر · الزبارة',optics:'جامعة كنتاكي · مصادر الضوء وحواف الظلال'
};
const motifs={
  'shadow-skyline.webp':['Luma with a Doha skyline pattern','مصباح لوما بإسقاط أفق الدوحة على الجدار'],
  'shadow-palm.webp':['Luma with a palm frond pattern','مصباح لوما بظلال سعف النخيل'],
  'shadow-moon.webp':['Luma with a crescent and stars pattern','مصباح لوما بإسقاط الهلال والنجوم'],
  'falcon-wall-projection-lamp.webp':['Luma with a wing-shaped pattern','مصباح لوما بنقش الجناحين المضيئين']
};
const organisation={'@type':'Organization','@id':site+'/#studio',name:'Dukaan',alternateName:'دكان',url:site+'/en',logo:site+'/site/brand/dukaan-touch.png'};
const pathFor=(lang,slug)=>guideRoot(lang)+(slug?'/'+slug:'');
const route=(lang,slug)=>site+pathFor(lang,slug);
const markup=(lang)=>{
  const ar=lang==='ar';
  const t=(en,arabic)=>ar?arabic:en;
  const topic=t(topics,topicsAr);
  const local=a=>ar?a.ar:a;
  const label=a=>motifs[a.image.split('/').pop()]?.[ar?1:0]||local(a).label;
  const arrow=t('↗','↖');
  const photo=(a,priority=false)=>`<img src="${escape(a.image)}" alt="${escape(label(a))}" width="800" height="800" decoding="async" ${priority?'fetchpriority="high"':'loading="lazy"'}>`;
  const rail=a=>`<a class="rail" href="${pathFor(lang,a.slug)}">${photo(a)}<span><small>${escape(topic[a.topic])}</small>${escape(local(a).title)}</span></a>`;
  return {ar,t,topic,local,label,arrow,photo,rail};
};

function page({lang,slug,headline,description,hero,body,graph,date,version}){
  const {ar,t,label}=markup(lang);
  const url=route(lang,slug), other=t('ar','en'), directory=guideRoot(lang);
  const title=escape(headline+t(' | Dukaan Qatar',' | دكان قطر'));
  const crumbs=[[t('Dukaan','دكان'),site+'/'+lang],[t('Guides','الأدلة'),site+directory],...(slug?[[headline,url]]:[])];
  const data={'@context':'https://schema.org','@graph':[organisation,
    {'@type':'BreadcrumbList',itemListElement:crumbs.map(([name,item],index)=>({'@type':'ListItem',position:index+1,name,item}))},
    {...graph,'@id':url+'#content',inLanguage:lang,url,image:site+hero.image,description,publisher:{'@id':organisation['@id']}}]};
  const alternates=['en','ar','x-default'].map(l=>`<link rel="alternate" hreflang="${l}" href="${route(l==='x-default'?'en':l,slug)}">`).join('\n');
  return `<!doctype html>
<html lang="${lang}" dir="${ar?'rtl':'ltr'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}</title><meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}"><meta name="robots" content="index,follow,max-image-preview:large">
${alternates}
<meta property="og:title" content="${title}"><meta property="og:description" content="${escape(description)}">
<meta property="og:locale" content="${lang}_QA"><meta property="og:locale:alternate" content="${other}_QA">
<meta property="og:type" content="${date?'article':'website'}"><meta property="og:url" content="${url}">
<meta property="og:site_name" content="${t('Dukaan','دكان')}"><meta property="og:image" content="${site+hero.image}"><meta property="og:image:alt" content="${escape(label(hero))}">
${date?'<meta property="article:published_time" content="'+date+'">':''}<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/site/brand/dukaan-tab.png"><link rel="apple-touch-icon" href="/site/brand/dukaan-touch.png">
<link rel="preload" href="/site/fonts/site/${t('dm-sans-latin-100-900','plex-arabic-arabic-700')}.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site/guides.css?v=${version}"><script type="application/ld+json">${json(data)}</script>
<script type="module" src="/site/guides.mjs?v=${version}"></script></head>
<body><a href="#main" class="skip">${t('Skip to content','انتقل إلى المحتوى')}</a>
<header><nav class="wrap" aria-label="${t('Main','التنقل الرئيسي')}"><a href="/${lang}" aria-label="${t('Dukaan home','صفحة دكان الرئيسية')}" class="brand"><img src="/site/brand/dukaan-header.svg" alt="" width="472" height="286"></a>
<a href="${directory}" class="nav-guides">${t('Guides','الأدلة')}</a><a href="/${lang}/shop/collection/print">${t('Shop','المتجر')}</a>
<a class="switch" href="${pathFor(other,slug)}" lang="${other}" hreflang="${other}">${t('العربية','English')}</a>
<a class="pill" href="/${lang}/contact">${t('Get a quote','اطلب سعراً')}</a></nav></header>
<main id="main" class="wrap">${body}</main>
<footer><div class="wrap"><a href="/${lang}">${t('Dukaan Qatar','دكان قطر')}</a><a href="/${lang}/shop">${t('Shop all','كل المنتجات')}</a><a href="${directory}">${t('All guides','كل الأدلة')}</a><a dir="ltr" href="mailto:info@fidukaan.com">info@fidukaan.com</a></div></footer></body></html>`;
}

function calculator(name,example,lang){
  if(!name)return '';
  const {ar,t}=markup(lang);
  const tool=guideTool(name,lang);
  if(example&&(!Array.isArray(example)||example.length!==tool.fields.length||!example.every(Number.isFinite)))throw Error('Invalid example for '+name);
  const fields=tool.fields.map(([label,value,min=0.001,whole],i)=>`<label>${escape(label)}<input dir="ltr" type="${ar?'text':'number'}" min="${min}" step="${whole?'1':'any'}" inputmode="${whole?'numeric':'decimal'}" max="100000000" required value="${example?.[i]??value}"></label>`).join('');
  return `<section class="calc" data-tool="${name}" hidden><h2>${escape(tool.title)}</h2><p>${t('Change the example figures to fit your project.','غيّر أرقام المثال بما يناسب طلبك.')}</p>
    <div class="inputs">${fields}</div><output aria-live="polite"></output><small>${t('Planning estimate only. Confirm details with the studio.','النتيجة تقديرية للتخطيط. تأكد من التفاصيل مع الاستوديو.')}</small></section>`;
}

export function articlePage(a,all,version,lang='en'){
  const {ar,t,topic,local,arrow,photo,rail}=markup(lang);
  const {title,description,label,sections,brief,steps,takeaway}=local(a);
  // Keep width, depth and height in the same order when embedded in Arabic.
  const prose=value=>ar?escape(value).replace(/\d+(?:\.\d+)?(?:\s*×\s*\d+(?:\.\d+)?)+/g,'<bdi dir="ltr">$&</bdi>'):escape(value);
  const {date,slug}=a;
  const directory=guideRoot(lang), product='/'+lang+'/products/'+a.product;
  const source=a.ref?resources[a.ref]:null,related=relatedTo(a,all);
  const patterns=slug==='wall-projection-lamp-qatar';
  const reference=source?`<p class="source">${t('Further reading','للمزيد')} · <a href="${escape(source[1])}">${escape(t(source[0],sourcesAr[a.ref]))}</a></p>`:'';
  const words=[description,takeaway,...sections.flat(),...(brief||[]),...steps].join(' ').split(/\s+/).length;
  const minutes=Math.max(1,Math.ceil(words/t(190,150)));
  const reading=t(minutes+' min read',minutes===1?'دقيقة للقراءة':minutes===2?'دقيقتان للقراءة':minutes+' دقائق للقراءة');
  const dateText=new Date(date).toLocaleDateString(t('en-GB','ar-QA-u-nu-latn'),{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  const hero=`<figure><a class="photo" href="${product}">${photo(a,true)}</a>
    <figcaption><span>${t('Design illustration','تصوّر للتصميم')}</span><a href="${product}">${escape(label)} ${arrow}</a></figcaption></figure>`;
  const body=`<article><nav class="trail" aria-label="${t('Breadcrumb','مسار التنقل')}"><a href="${directory}">${t('All guides','كل الأدلة')}</a><span>/</span><a href="${directory}#${a.topic}">${escape(topic[a.topic])}</a></nav>
    <div class="article-grid"><div class="intro"><h1>${escape(title)}</h1><p class="deck">${prose(description)}</p>
    <div class="credit">${t('By','إعداد')} <a href="/${lang}">${t('Dukaan','دكان')}</a> · <time datetime="${date}">${dateText}</time> · ${reading}</div></div>
    ${hero}<div class="copy">
    ${sections.map(([heading,body])=>`<section><h2>${prose(heading)}</h2><p>${prose(body)}</p></section>`).join('')}
    <div class="takeaway"><p>${prose(takeaway)}</p></div>
    ${calculator(a.tool,a.example,lang)}
    ${brief?`<section class="brief"><h2>${escape(brief[0])}</h2><p>${prose(brief.slice(1).join('\n'))}</p>
    <button type="button" data-copy hidden>${t('Copy template','نسخ النموذج')}</button><span role="status"></span></section>`:''}
    <section class="steps"><h2>${t('Your checklist','قائمة المراجعة')}</h2>${steps.map(s=>`<label><input type="checkbox"><span>${prose(s)}</span></label>`).join('')}
    <button type="button" data-copy hidden>${t('Copy checklist','نسخ القائمة')}</button><span role="status"></span></section>
    ${reference}<div class="actions"><a href="${product}" class="pill">${t('View ','عرض ')}${escape(label)} ${arrow}</a><a href="/${lang}/contact">${t('Ask the studio','تواصل مع الاستوديو')}</a></div></div></div>
    </article><aside aria-label="${t('Related guides','أدلة ذات صلة')}"${patterns?' class="patterns"':''}><h2>${patterns?t('Compare three Luma patterns','قارن بين ثلاثة نقوش لمصباح لوما'):t('Keep reading','أدلة قد تهمك')}</h2><div class="next">${related.map(rail).join('')}</div></aside>`;
  const graph={'@type':'Article',headline:title,author:{'@id':organisation['@id']},datePublished:date,
    articleSection:topic[a.topic],wordCount:words,mainEntityOfPage:route(lang,slug),
    [ar?'translationOfWork':'workTranslation']:{'@type':'Article',url:route(t('ar','en'),slug),inLanguage:t('ar','en')},
    about:{'@type':'Thing',name:label,url:site+product},...(source?{citation:source[1]}:{})};
  return page({lang,slug,headline:title,description,hero:a,body,graph,date,version});
}

const localDate=(day,lang)=>new Date(day+'T00:00:00Z').toLocaleDateString(lang==='ar'?'ar-QA-u-nu-latn':'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export function archivePage(day,rows,version,lang){
  const {t,local,arrow}=markup(lang);
  const headline=t('Guides for ','أدلة يوم ')+localDate(day,lang);
  const description=t('Dukaan’s Qatar printing and gifting guides for ','أدلة دكان للطباعة والهدايا في قطر ليوم ')+localDate(day,lang)+'.';
  const body=`<div class="mast"><h1>${headline}</h1><a href="${guideRoot(lang)}">${t('All guides','كل الأدلة')} ${arrow}</a></div>
    <div class="links">${rows.map(a=>`<a href="${pathFor(lang,a.slug)}"><span>${escape(local(a).title)}</span><b aria-hidden="true">${arrow}</b></a>`).join('')}</div>`;
  const graph={'@type':'CollectionPage',name:headline,mainEntity:{'@type':'ItemList',numberOfItems:rows.length,
    itemListElement:rows.map((a,i)=>({'@type':'ListItem',name:local(a).title,position:i+1,url:route(lang,a.slug)}))}};
  return page({lang,slug:'archive/'+day,headline,description,hero:rows[0],body,graph,version});
}

export function libraryPage(all,version,lang='en',archives=[],latest=[]){
  const {t,topic,local,arrow,photo,rail}=markup(lang);
  const [lead,...picks]=featured.map(s=>all.find(a=>a.slug===s));
  const headline=t('3D printing and gift guides for Qatar','أدلة الطباعة ثلاثية الأبعاد والهدايا في قطر');
  const description=t('Find practical advice on personalised gifts, procurement, 3D printing, bulk orders and shadow lamps in Qatar, with checklists and cost calculators.',
    'أدلة عملية لاختيار الهدايا الشخصية وهدايا الشركات ومصابيح الظلال في قطر، مع حاسبات للتكلفة والكميات ونماذج لطلب الأسعار ومقارنة المورّدين.');
  const links=Object.entries(topic).map(([key,title])=>`<a href="#${key}">${escape(title)}</a>`).join('');
  const list=Object.entries(topic).map(([key,title])=>{
    const rows=all.filter(a=>a.topic===key);
    return `<section class="group" id="${key}"><div><h2>${escape(title)}</h2><a class="top" href="#browse">${t('Back to topics','العودة إلى المواضيع')} ↑</a></div>
      <div class="links">${rows.map(a=>{
        const item=local(a);
        const find=[title,item.label,item.description,a.tool?t('calculator','حاسبة'):'',item.brief?t('template','نموذج'):''].join(' ');
        return `<a href="${pathFor(lang,a.slug)}" data-find="${escape(find)}"><span>${escape(item.title)}</span><b aria-hidden="true">${arrow}</b></a>`;
      }).join('')}</div></section>`;
  }).join('');
  const newest=latest.length?`<section class="fresh"><h2>${t('New guides','أحدث الأدلة')}</h2><div class="next">${latest.slice(0,3).map(rail).join('')}</div></section>`:'';
  const earlier=archives.length?`<section><h2>${t('Earlier editions','الإصدارات السابقة')}</h2><nav class="topics">${archives.map(day=>`<a href="${pathFor(lang,'archive/'+day)}">${localDate(day,lang)}</a>`).join('')}</nav></section>`:'';
  const body=`<div class="mast"><h1>${t('3D printing <em>&amp;</em> gifting in Qatar','الطباعة ثلاثية الأبعاد <em>والهدايا في قطر</em>')}</h1><p><a href="#browse">${t((archives.length?'Browse ':'Browse all ')+all.length+' guides','تصفّح الأدلة ('+all.length+')')} ↓</a></p></div>
    <div class="picks"><a class="feature" href="${pathFor(lang,lead.slug)}"><div class="photo">${photo(lead,true)}</div><small>${escape(topic[lead.topic])}</small><h2>${escape(local(lead).title)} ${arrow}</h2></a>
    <div class="editors"><h2>${t('For teams and buyers','للشركات وفرق المشتريات')}</h2>${picks.map(rail).join('')}</div></div>
    ${newest}<section id="browse"><div class="searchline"><h2>${t('Browse the guides','تصفّح الأدلة')}</h2><label hidden class="query">${t('Find a guide','ابحث عن دليل')}<input type="search" autocomplete="off" placeholder="${t('Try lamps, calculator or template','جرّب مصابيح، حاسبة أو نموذج')}"></label></div>
    <nav class="topics" aria-label="${t('Guide topics','مواضيع الأدلة')}">${links}</nav><p class="count" role="status" hidden></p>${list}</section>${earlier}`;
  const graph={'@type':'CollectionPage',name:headline,mainEntity:{'@type':'ItemList',numberOfItems:all.length,
    itemListElement:all.map((a,i)=>({'@type':'ListItem',name:local(a).title,position:i+1,url:route(lang,a.slug)}))}};
  return page({lang,headline,description,hero:lead,body,graph,version});
}
