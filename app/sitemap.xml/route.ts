import {env} from 'cloudflare:workers';
import {shopGroups} from '../../lib/shop-catalogue';
import {livePieces,htmlEscape} from '../../lib/shop-index';
import {readAvailability} from '../../lib/shop-availability-store';
import {shopProductOpen} from '../../lib/shop-availability';
import {productPath} from '../../lib/shop-urls';
import {printPhotos} from '../../lib/print-media';
import {guides} from '../../lib/guide-pages';
import {guideRoot} from '../../lib/guide-library.mjs';
export async function GET(request:Request){
  if(!env.DB)return new Response(null,{status:503});
  const origin=new URL(request.url).origin,[all,policy]=await Promise.all([livePieces(env.DB),readAvailability(env.DB)]);
  const products=all.filter(p=>shopProductOpen(p,policy));
  const images=new Map(products.map(p=>[productPath('en',p.sku),[...new Set([p.image,...(p.gallery||[]),...printPhotos({...p,comingSoon:false},'en').map(e=>e.src)])]
    .slice(0,10).map(src=>'<image:image><image:loc>'+htmlEscape(new URL(src,origin+'/site/').href)+'</image:loc></image:image>').join('')]));
  const pages=[(l:string)=>'/'+l,(l:string)=>'/'+l+'/contact',
    ...(products.length?[(l:string)=>'/'+l+'/shop']:[]),
    ...Object.keys(shopGroups).filter(g=>policy.enabled.includes(g)).map(g=>(l:string)=>'/'+l+'/shop/collection/'+g),
    ...products.map(p=>(l:string)=>productPath(l,p.sku))];
  const languages=['en','ar'];
  const urls=pages.flatMap(path=>languages.map(l=>'<url><loc>'+htmlEscape(origin+path(l))+'</loc>'+
    [...languages,'x-default'].map(other=>'<xhtml:link rel="alternate" hreflang="'+other+'" href="'+htmlEscape(origin+path(other==='x-default'?'en':other))+'"/>').join('')+(images.get(path('en'))||'')+'</url>'));
  for(const g of [null,...guides]){
    const loc=(lang:string)=>htmlEscape(origin+guideRoot(lang)+(g?'/'+g.slug:''));
    const alternates=[...languages,'x-default'].map(other=>'<xhtml:link rel="alternate" hreflang="'+other+'" href="'+loc(other==='x-default'?'en':other)+'"/>').join('');
    for(const lang of languages){
      urls.push('<url><loc>'+loc(lang)+'</loc>'+(g?'<lastmod>'+g.date+'</lastmod>':'')+alternates+
        (g?'<image:image><image:loc>'+htmlEscape(origin+g.image)+'</image:loc></image:image>':'')+'</url>');
    }
  }
  return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+urls.join('')+'</urlset>',
    {headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'private, no-store'}});
}
