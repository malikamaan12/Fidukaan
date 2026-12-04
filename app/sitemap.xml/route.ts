import {env} from 'cloudflare:workers';
import {shopGroups} from '../../lib/shop-catalogue';
import {livePieces,htmlEscape} from '../../lib/shop-index';
export async function GET(request:Request){
  if(!env.DB)return new Response(null,{status:503});
  const origin=new URL(request.url).origin,products=await livePieces(env.DB);
  const pages=[(l:string)=>'/'+l,(l:string)=>'/'+l+'/shop',
    ...Object.keys(shopGroups).map(g=>(l:string)=>'/'+l+'/shop/collection/'+g),
    ...products.map(p=>(l:string)=>'/p/'+encodeURIComponent(p.sku)+'?lang='+l)];
  const languages=['en','ar'];
  const urls=pages.flatMap(path=>languages.map(l=>'<url><loc>'+htmlEscape(origin+path(l))+'</loc>'+
    languages.map(other=>'<xhtml:link rel="alternate" hreflang="'+other+'" href="'+htmlEscape(origin+path(other))+'"/>').join('')+'</url>'));
  return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'+urls.join('')+'</urlset>',
    {headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'private, no-store'}});
}
