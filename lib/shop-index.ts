import {readAvailability} from './shop-availability-store';
import {shopProductOpen} from './shop-availability';
import {currentCatalogue,customerProduct} from './catalogue-store';
import {shopCardDescription,shopGroups,shopSamplePhoto} from './shop-catalogue';
import {shopListingSample} from './shop-bag';
import {catalogueCollections} from './catalogue-print';
import {printHomepage,printHomeTitle,printHomeDescription,printAnswers} from './print-home';
import {productPath} from './shop-urls';
import {shadowSku} from './print-media';
import {structured,organization,breadcrumbs} from './discover';
import shell from '../public/site/index.html?raw';

export const htmlEscape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
export const alternateShopLinks=(origin:string,path:(locale:string)=>string)=>
  ['en','ar','x-default'].map(locale=>'<link rel="alternate" hreflang="'+locale+'" href="'+htmlEscape(new URL(path(locale==='x-default'?'en':locale),origin).href)+'">').join('');
export function publicShell(locale:string,route:string,path:string,head:string,body:string){
  return shell.replace('<html lang="en">','<html lang="'+locale+'" dir="'+(locale==='ar'?'rtl':'ltr')+'">')
    .replace('<meta charset="utf-8">','<meta charset="utf-8"><base href="/site/">')
    .replace(/<meta name="description" content="[^"]*">/,'')
    .replace(/<title>[^<]*<\/title>/,()=>head+'<meta name="dukaan-route" content="'+route+'">')
    .replace('href="#main-content">Skip to main content', 'href="'+path+'#main-content">'+(locale==='ar'?'انتقل إلى المحتوى الرئيسي':'Skip to main content'))
    .replace('<div id="app"></div>',()=>'<div id="app"><main class="shared-piece" id="main-content" data-product-preview>'+body+'</main></div>');
}
function contactPage(origin:string,locale:string){
  const ar=locale==='ar',path=(l:string)=>'/'+l+'/contact',url=origin+path(locale);
  const name=ar?'تواصل مع دكان قطر':'Contact Dukaan Qatar';
  const title=name+' | '+(ar?'الطباعة ثلاثية الأبعاد':'3D printing enquiries');
  const description=ar?'اسأل دكان عن الطباعة ثلاثية الأبعاد حسب الطلب وعروض الأسعار والتوصيل والاستلام في قطر.':'Ask Dukaan about custom 3D printing, quotes, delivery and pickup in Qatar.';
  const head='<title>'+title+'</title><meta name="description" content="'+description+'">'+
    '<link rel="canonical" href="'+htmlEscape(url)+'">'+alternateShopLinks(origin,path)+
    '<meta property="og:title" content="'+title+'"><meta property="og:description" content="'+description+'">'+
    '<meta property="og:type" content="website"><meta property="og:url" content="'+htmlEscape(url)+'">'+
    '<meta property="og:image" content="'+htmlEscape(origin)+'/site/shop-media/print-hero.webp">'+
    structured([organization(origin),{'@type':'ContactPage',url,name,description,inLanguage:locale,mainEntity:{'@id':origin+'/#studio'}}]);
  const body='<section class="shop-wrap"><a href="/'+locale+'">'+(ar?'دكان':'Dukaan')+'</a><h1>'+name+'</h1><p>'+description+'</p>'+
    '<a dir="ltr" href="mailto:info@fidukaan.com">info@fidukaan.com</a> · <a href="/'+locale+'/shop">'+(ar?'المتجر':'Shop')+'</a></section>';
  return new Response(publicShell(locale,'#/help',path(locale),head,body),{
    headers:{'Content-Type':'text/html; charset=utf-8','Content-Language':locale,'Cache-Control':'private, no-store'}});
}
export const livePieces=async(db:D1Database)=>Array.from((await currentCatalogue(db)).values()).filter(p=>p.active).map(customerProduct);

export async function shopIndex(request:Request,db:D1Database|undefined,locale:string,segments:string[]){
  if(!['en','ar'].includes(locale))return new Response(null,{status:404});
  const ar=locale==='ar',i=ar?1:0,t=(en:string,arabic:string)=>ar?arabic:en;
  const groups:Record<string,string[]>=shopGroups;
  const [section,collection,group]=segments;
  if(segments.length===1&&section==='contact')return contactPage(new URL(request.url).origin,locale);
  if(segments.length && !(section==='shop'&&(segments.length===1||segments.length===3&&collection==='collection'&&Object.hasOwn(groups,group))))return new Response(null,{status:404});
  if(!db)return new Response(t('The catalogue is temporarily unavailable.','الكتالوج غير متاح مؤقتاً.'),{status:503});
  const origin=new URL(request.url).origin,path=(l:string)=>'/'+[l,...segments].join('/');
  const [products,policy]=await Promise.all([livePieces(db),readAvailability(db)]);
  const soon=t('Coming soon','قريبًا');
  const paused=(key:string)=>!policy.enabled.includes(key);
  const title=group?((group==='print'&&!paused(group))?t('3D-printed gifts and home accessories in Qatar','هدايا وإكسسوارات منزلية بطباعة ثلاثية الأبعاد في قطر'):groups[group][i])+(paused(group)?' · '+soon:''):section?t('Personalised gifts in Qatar','هدايا مخصّصة في قطر'):printHomeTitle(locale);
  const description=!section?printHomeDescription(locale):group&&paused(group)?soon:group==='print'?t('Shop 3D-printed gifts, lamps, vases and desk accessories in Qatar. Compare sizes, finishes and prices in QAR.','تسوّق الهدايا والمصابيح والمزهريات ومستلزمات المكتب المطبوعة ثلاثية الأبعاد في قطر. قارن المقاسات والتشطيبات والأسعار بالريال القطري.'):t('Personalise a piece, choose its finish and request one quote from Dukaan in Qatar.','خصّص قطعتك واختر التشطيب واطلب عرض سعر واحداً من دكان في قطر.');
  const format=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR'});
  if(section)products.sort((a,b)=>Number(shopProductOpen(b,policy))-Number(shopProductOpen(a,policy)));
  const pieces=!section?[]:products.filter(p=>!group||catalogueCollections(p).includes(group)).map(p=>{
    const amount=shopListingSample(p,locale);
    const url=productPath(locale,p.sku);
    const photo=shopSamplePhoto(p.template,p.image,locale);
    const process=p.printDetails&&'process' in p.printDetails?p.printDetails.process:undefined;
    const label=Array.isArray(process)&&typeof process[i]==='string'?process[i]:groups[p.group][i];
    const responsive=photo?' srcset="'+htmlEscape(photo.srcset)+'" sizes="(max-width:850px) 48vw, (max-width:1500px) 31vw, 460px"':'';
    const price=!shopProductOpen(p,policy)||(group&&paused(group))?'<span class="availability-badge">'+soon+'</span>':p.printDetails?.quoteOnly?'<span class="shop-single-price">'+t('Price on request','السعر عند الطلب')+'</span>':amount?'<span class="shop-single-price"><bdi>'+format.format(amount.unit+amount.setup)+'</bdi> '+t('for one, incl. setup','للقطعة الواحدة شاملة التجهيز')+'</span>':'';
    return '<article class="shop-card"><div class="shop-card-face"><a href="'+url+'"><span class="shop-card-picture"><img width="310" height="227" loading="lazy" src="'+htmlEscape(new URL(p.image,origin+'/site/').href)+'"'+responsive+' alt="'+htmlEscape(p.name[i])+'"></span><div><small class="shop-card-meta">'+htmlEscape(label)+'</small><h2>'+htmlEscape(p.name[i])+'</h2><p class="shop-card-description">'+htmlEscape(shopCardDescription(p,locale))+'</p>'+price+'</div></a></div></article>';
  });
  const nav=Object.entries(groups).map(([key,value])=>'<a href="/'+locale+'/shop/collection/'+key+'"'+(group===key?' aria-current="page"':'')+'>'+htmlEscape(value[i])+(paused(key)?' · '+soon:'')+'</a>').join(' ');
  const previous=ar?'en':'ar';
  const fallback=!section?printHomepage({
    locale, server:true, enabled:policy.enabled,
    products:products.map(p=>({...p,comingSoon:!shopProductOpen(p,policy)}))
  }):'<main class="shop-shell storefront-pages marketplace market-static" id="main-content"><header class="studio-nav"><a class="studio-wordmark" href="/'+locale+'" aria-label="'+t('Dukaan home','صفحة دكان الرئيسية')+'"><img class="dukaan-signature" width="472" height="286" src="brand/dukaan-header.svg?v=755fc97a2fc8" alt=""></a><a href="'+path(previous)+'" lang="'+previous+'">'+t('العربية','English')+'</a></header><div class="shop-wrap"><nav class="shop-filter market-categories" aria-label="'+t('Product collections','مجموعات المنتجات')+'"><a href="/'+locale+'/shop"'+(!group?' aria-current="page"':'')+'>'+t('All products','كل المنتجات')+'</a>'+nav+'</nav><h1>'+htmlEscape(title)+'</h1><p>'+description+'</p><div class="shop-grid">'+pieces.join('')+'</div></div></main>';
  const url=origin+path(locale),live=products.filter(p=>shopProductOpen(p,policy)&&(!group||catalogueCollections(p).includes(group)));
  const graph:unknown[]=[organization(origin)];
  if(!section){
    graph.push({'@type':'WebSite','@id':origin+'/#website',name:'Dukaan',url:origin+'/',inLanguage:['ar','en'],publisher:{'@id':origin+'/#studio'}});
    if(!paused('print')){
      graph.push({'@type':'Service',url,name:title,description,serviceType:'3D printing',areaServed:{'@type':'Country',name:'Qatar'},provider:{'@id':origin+'/#studio'}});
      graph.push({'@type':'FAQPage',url,inLanguage:locale,mainEntity:printAnswers(locale,live.some(p=>p.sku===shadowSku)).map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))});
    }
  }else if(live.length&&(!group||!paused(group))){
    graph.push(breadcrumbs(origin,locale,group?[[title,url]]:[]),
      {'@type':'CollectionPage',url,inLanguage:locale,name:title,description,mainEntity:{'@type':'ItemList',numberOfItems:live.length,
        itemListElement:live.map((p,j)=>({'@type':'ListItem',position:j+1,name:p.name[i],url:origin+productPath(locale,p.sku)}))}});
  }
  const head='<base href="/site/"><link rel="canonical" href="'+htmlEscape(url)+'">'+alternateShopLinks(origin,path)+
    structured(graph)+'<meta name="robots" content="'+(section&&(!live.length||group&&paused(group))?'noindex,follow':'index,follow,max-image-preview:large,max-video-preview:-1')+'">'+
    '<meta property="og:url" content="'+htmlEscape(url)+'"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">'+
    '<meta property="og:title" content="'+htmlEscape(title)+'"><meta property="og:description" content="'+description+'"><meta property="og:locale" content="'+(ar?'ar_QA':'en_QA')+'">'+
    '<meta property="og:image" content="'+htmlEscape(fallback.includes('shop-media/print-hero.webp')?origin+'/site/shop-media/print-hero.webp':new URL(live[0]?.image||'brand/dukaan-touch.png',origin+'/site/').href)+'">'+
    '<meta name="dukaan-route" content="#/'+segments.join('/')+'">';
  const html=shell.replace('<html lang="en">','<html lang="'+locale+'" dir="'+(ar?'rtl':'ltr')+'">').replace('<meta charset="utf-8">',()=>'<meta charset="utf-8">'+head)
    .replace(/<title>[^<]*<\/title>/,'<title>'+htmlEscape(title)+' | '+t('Dukaan','دكان')+'</title>')
    .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+description+'">')
    .replace('href="#main-content">Skip to main content','href="'+path(locale)+'#main-content">'+t('Skip to main content','انتقل إلى المحتوى الرئيسي'))
    .replace('<div id="app"></div>',()=>'<div id="app">'+fallback+'</div>');
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Content-Language':locale}});
}
