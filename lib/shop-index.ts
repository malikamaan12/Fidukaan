import {currentCatalogue,customerProduct} from './catalogue-store';
import {shopCardDescription,shopGroups,shopSamplePhoto} from './shop-catalogue';
import {shopListingSample} from './shop-bag';
import shell from '../public/site/index.html?raw';

export const htmlEscape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
export const alternateShopLinks=(origin:string,path:(locale:string)=>string)=>
  ['en','ar'].map(locale=>'<link rel="alternate" hreflang="'+locale+'" href="'+htmlEscape(new URL(path(locale),origin).href)+'">').join('');
export const livePieces=async(db:D1Database)=>Array.from((await currentCatalogue(db)).values()).filter(p=>p.active).map(customerProduct);

export async function shopIndex(request:Request,db:D1Database|undefined,locale:string,segments:string[]){
  if(!['en','ar'].includes(locale))return new Response(null,{status:404});
  const ar=locale==='ar',i=ar?1:0,t=(en:string,arabic:string)=>ar?arabic:en;
  const groups:Record<string,string[]>=shopGroups;
  const [section,collection,group]=segments;
  if(segments.length && !(section==='shop'&&(segments.length===1||segments.length===3&&collection==='collection'&&Object.hasOwn(groups,group))))return new Response(null,{status:404});
  if(!db)return new Response(t('The catalogue is temporarily unavailable.','الكتالوج غير متاح مؤقتاً.'),{status:503});
  const origin=new URL(request.url).origin,path=(l:string)=>'/'+[l,...segments].join('/');
  const title=group?groups[group][i]:section?t('The Dukaan shop','متجر دكان'):t('Personalised gifts, prints and decor in Qatar','هدايا ومطبوعات وديكور حسب الطلب في قطر');
  const description=t('Personalise a piece, choose its finish and request one quote from Dukaan in Qatar.','خصّص قطعتك واختر التشطيب واطلب عرض سعر واحداً من دكان في قطر.');
  const format=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR'});
  const products=await livePieces(db);
  const pieces=products.filter(p=>!group||p.group===group).map(p=>{
    const amount=shopListingSample(p,locale);
    const url='/p/'+encodeURIComponent(p.sku)+'?lang='+locale;
    const photo=shopSamplePhoto(p.template,p.image,locale);
    const responsive=photo?' srcset="'+htmlEscape(photo.srcset)+'" sizes="(max-width:850px) 48vw, (max-width:1500px) 31vw, 460px"':'';
    return '<article class="shop-card"><a href="'+url+'"><img width="310" height="227" loading="lazy" src="'+htmlEscape(new URL(p.image,origin+'/site/').href)+'"'+responsive+' alt=""><h2>'+htmlEscape(p.name[i])+'</h2><p class="shop-card-description">'+htmlEscape(shopCardDescription(p,locale))+'</p>'+(amount?'<bdi>'+format.format(amount.unit+amount.setup)+'</bdi>':'')+'</a></article>';
  });
  const nav=Object.entries(groups).map(([key,value])=>'<a href="/'+locale+'/shop/collection/'+key+'">'+htmlEscape(value[i])+'</a>').join(' ');
  const fallback='<main class="shop-wrap" id="main-content"><a href="/'+locale+'/shop">'+t('All products','كل المنتجات')+'</a><h1>'+htmlEscape(title)+'</h1><p>'+description+'</p><nav class="shop-filter">'+nav+'</nav><div class="shop-grid">'+pieces.join('')+'</div></main>';
  const head='<base href="/site/"><link rel="canonical" href="'+htmlEscape(origin+path(locale))+'">'+alternateShopLinks(origin,path)+
    '<meta property="og:title" content="'+htmlEscape(title)+'"><meta property="og:description" content="'+description+'"><meta property="og:locale" content="'+(ar?'ar_QA':'en_QA')+'">'+
    '<meta name="dukaan-route" content="#/'+segments.join('/')+'"><script src="/site/catalogue-entry.js"></script>';
  const html=shell.replace('<html lang="en">','<html lang="'+locale+'" dir="'+(ar?'rtl':'ltr')+'">').replace('<head>','<head>'+head)
    .replace(/<title>[^<]*<\/title>/,'<title>'+htmlEscape(title)+' | '+t('Dukaan','دكان')+'</title>')
    .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+description+'">')
    .replace('href="#main-content">Skip to main content','href="'+path(locale)+'#main-content">'+t('Skip to main content','انتقل إلى المحتوى الرئيسي'))
    .replace('<div id="app"></div>',()=>'<div id="app">'+fallback+'</div>');
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Content-Language':locale}});
}
