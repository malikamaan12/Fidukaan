import {directory, site, topics, featured, resources, relatedTo} from '../lib/guide-library.mjs';
import {tools} from '../public/site/guide-tools.mjs';

const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json = data => JSON.stringify(data).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
const organisation = {'@type':'Organization','@id':site+'/#studio',name:'Dukaan',url:site+'/en',logo:site+'/site/brand/dukaan-touch.png'};
const dateText = date => new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const sectionLink = topic => directory+'#'+topic;
const productLink = a => '/en/products/'+a.product;
const label = a => ({
  'shadow-skyline.webp':'Luma with a Doha skyline pattern',
  'shadow-palm.webp':'Luma with a palm frond pattern',
  'shadow-moon.webp':'Luma with a crescent and stars pattern',
  'falcon-wall-projection-lamp.webp':'Luma with a wing-shaped pattern'
})[a.image.split('/').pop()]||a.label;
const photo=(a,priority=false)=>`<img src="${escape(a.image)}" alt="${escape(label(a))}" width="800" height="800" decoding="async" ${priority?'fetchpriority="high"':'loading="lazy"'}>`;
const reading = a => Math.max(1,Math.ceil([a.description,...a.sections.flat(),...(a.brief||[]),...a.steps].join(' ').split(/\s+/).length/190));
const rail = a=>`<a class="rail" href="${a.path}">${photo(a)}<span><small>${escape(topics[a.topic])}</small>${escape(a.title)}</span></a>`;
function page({path,headline,description,hero,body,graph,date,version}) {
  const url = site+path;
  const title = escape(headline+' | Dukaan Qatar');
  const crumbs=[['Dukaan',site+'/en'],['Guides',site+directory],...(date?[[headline,url]]:[])];
  const data={'@context':'https://schema.org','@graph':[organisation,
    {'@type':'BreadcrumbList',itemListElement:crumbs.map(([name,item],index)=>({'@type':'ListItem',position:index+1,name,item}))},
    {...graph,'@id':url+'#content',inLanguage:'en',url,image:site+hero.image,description,publisher:{'@id':organisation['@id']}}]};
  return `<!doctype html>
<html lang="en" dir="ltr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}</title><meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}"><meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:title" content="${title}"><meta property="og:description" content="${escape(description)}">
<meta property="og:type" content="${date?'article':'website'}"><meta property="og:url" content="${url}">
<meta property="og:site_name" content="Dukaan"><meta property="og:image" content="${site+hero.image}"><meta property="og:image:alt" content="${escape(label(hero))}">
${date?'<meta property="article:published_time" content="'+date+'">':''}<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/site/brand/dukaan-tab.png"><link rel="apple-touch-icon" href="/site/brand/dukaan-touch.png">
<link rel="preload" href="/site/fonts/site/dm-sans-latin-100-900.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site/guides.css?v=${version}"><script type="application/ld+json">${json(data)}</script>
<script type="module" src="/site/guides.mjs?v=${version}"></script></head>
<body><a href="#main" class="skip">Skip to content</a>
<header><nav class="wrap" aria-label="Main"><a href="/en" aria-label="Dukaan home" class="brand"><img src="/site/brand/dukaan-header.svg" alt="" width="472" height="286"></a>
<a href="${directory}" class="nav-guides">Guides</a><a href="/en/shop/collection/print">Shop</a><a class="pill" href="/en/contact">Get a quote</a></nav></header>
<main id="main" class="wrap">${body}</main>
<footer><div class="wrap"><a href="/en">Dukaan Qatar</a><a href="/en/shop">Shop all</a><a href="${directory}">All guides</a><a href="mailto:info@fidukaan.com">info@fidukaan.com</a></div></footer></body></html>`;
}

function calculator(name,example){
  if(!name)return '';
  const tool=tools[name];
  if(!tool)throw Error('No calculator for '+name);
  if(example&&(!Array.isArray(example)||example.length!==tool.fields.length||!example.every(Number.isFinite)))throw Error('Invalid example for '+name);
  const fields=tool.fields.map(([label,value,min=0.001,whole],i)=>`<label>${escape(label)}<input type="number" min="${min}" step="${whole?'1':'any'}" inputmode="${whole?'numeric':'decimal'}" max="100000000" required value="${example?.[i]??value}"></label>`).join('');
  return `<section class="calc" data-tool="${name}" hidden><h2>${escape(tool.title)}</h2><p>Change the example figures to fit your project.</p>
    <div class="inputs">${fields}</div><output aria-live="polite"></output><small>Planning estimate only. Confirm details with the studio.</small></section>`;
}

export function articlePage(a,all,version){
  const source = a.ref?resources[a.ref]:null;
  const related = relatedTo(a,all);
  const patterns=a.slug==='wall-projection-lamp-qatar';
  const reference=source?`<p class="source">Further reading · <a href="${escape(source[1])}">${escape(source[0])}</a></p>`:'';
  const text=[a.description,...a.sections.flat(),...(a.brief||[]),...a.steps].join(' ');
  const hero=`<figure><a class="photo" href="${productLink(a)}">${photo(a,true)}</a>
    <figcaption><span>Design illustration</span><a href="${productLink(a)}">${escape(a.label)} ↗</a></figcaption></figure>`;
  const body=`<article><nav class="trail" aria-label="Breadcrumb"><a href="${directory}">All guides</a><span>/</span><a href="${sectionLink(a.topic)}">${escape(topics[a.topic])}</a></nav>
    <div class="article-grid"><div class="intro"><h1>${escape(a.title)}</h1><p class="deck">${escape(a.description)}</p>
    <div class="credit">By <a href="/en">Dukaan</a> · <time datetime="${a.date}">${dateText(a.date)}</time> · ${reading(a)} min read</div></div>
    ${hero}<div class="copy">
    ${a.sections.map(([title,body])=>`<section><h2>${escape(title)}</h2><p>${escape(body)}</p></section>`).join('')}
    ${calculator(a.tool,a.example)}
    ${a.brief?`<section class="brief"><h2>${escape(a.brief[0])}</h2><p>${escape(a.brief.slice(1).join('\n'))}</p>
    <button type="button" data-copy hidden>Copy template</button><span role="status"></span></section>`:''}
    <section class="steps"><h2>Your checklist</h2>${a.steps.map(s=>`<label><input type="checkbox"><span>${escape(s)}</span></label>`).join('')}
    <button type="button" data-copy hidden>Copy checklist</button><span role="status"></span></section>
    ${reference}<div class="actions"><a href="${productLink(a)}" class="pill">View ${escape(a.label)} ↗</a><a href="/en/contact">Ask the studio</a></div></div></div>
    </article><aside aria-label="Related guides"${patterns?' class="patterns"':''}><h2>${patterns?'Compare three Luma patterns':'Keep reading'}</h2><div class="next">${related.map(rail).join('')}</div></aside>`;
  const graph={'@type':'Article',headline:a.title,author:{'@id':organisation['@id']},datePublished:a.date,
    articleSection:topics[a.topic],wordCount:text.split(/\s+/).length,mainEntityOfPage:site+a.path,
    about:{'@type':'Thing',name:a.label,url:site+productLink(a)},...(source?{citation:source[1]}:{})};
  return page({path:a.path,headline:a.title,description:a.description,hero:a,body,graph,date:a.date,version});
}

export function libraryPage(all,version){
  const [lead,...picks]=featured.map(s=>all.find(a=>a.slug===s));
  const headline='3D printing and gift guides for Qatar';
  const description='Find practical advice on personalised gifts, procurement, 3D printing, bulk orders and shadow lamps in Qatar, with checklists and cost calculators.';
  const links = Object.entries(topics).map(([key,title])=>`<a href="#${key}">${escape(title)}</a>`).join('');
  const list = Object.entries(topics).map(([key,title])=>{
    const rows=all.filter(a=>a.topic===key);
    return `<section class="group" id="${key}"><div><h2>${escape(title)}</h2><a class="top" href="#browse">Back to topics ↑</a></div>
      <div class="links">${rows.map(a=>`<a href="${a.path}" data-find="${escape([title,a.label,a.description,a.tool?'calculator':'',a.brief?'template':''].join(' '))}"><span>${escape(a.title)}</span><b aria-hidden="true">↗</b></a>`).join('')}</div></section>`;
  }).join('');
  const body=`<div class="mast"><h1>3D printing <em>&amp;</em> gifting in Qatar</h1><p><a href="#browse">Browse all ${all.length} guides ↓</a></p></div>
    <div class="picks"><a class="feature" href="${lead.path}"><div class="photo">${photo(lead,true)}</div><small>${escape(topics[lead.topic])}</small><h2>${escape(lead.title)} ↗</h2></a>
    <div class="editors"><h2>For teams and buyers</h2>${picks.map(rail).join('')}</div></div>
    <section id="browse"><div class="searchline"><h2>Browse the guides</h2><label hidden class="query">Find a guide<input type="search" autocomplete="off" placeholder="Try lamps, calculator or template"></label></div>
    <nav class="topics" aria-label="Guide topics">${links}</nav><p class="count" role="status" hidden></p>${list}</section>`;
  const graph={'@type':'CollectionPage',name:headline,mainEntity:{'@type':'ItemList',numberOfItems:all.length,
    itemListElement:all.map((a,i)=>({'@type':'ListItem',name:a.title,position:i+1,url:site+a.path}))}};
  return page({path:directory,headline,description,hero:lead,body,graph,version});
}
