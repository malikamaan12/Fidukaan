import {env} from 'cloudflare:workers';
import {readAvailability} from '../../../lib/shop-availability-store';
import {shopProductOpen} from '../../../lib/shop-availability';
import {activeProduct,customerProduct} from '../../../lib/catalogue-store';
import {shopListingSample} from '../../../lib/shop-bag';
import {shopSamplePhoto} from '../../../lib/shop-catalogue';
import {alternateShopLinks} from '../../../lib/shop-index';
import {validSku} from '../../../lib/shop-product';

const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const style='<link rel="icon" type="image/x-icon" sizes="16x16 32x32 48x48" href="/favicon.ico?v=b20af550147b"><link rel="icon" type="image/svg+xml" sizes="any" href="/site/brand/dukaan-icon.svg?v=afcc3fbb02ee"><link rel="apple-touch-icon" sizes="180x180" href="/site/brand/dukaan-touch.png?v=8b5d7ca2a80a"><link rel="stylesheet" href="/site/review-pages.css">';

export async function GET(request:Request,{params}:{params:Promise<{sku:string}>}) {
  const {sku}=await params, url=new URL(request.url);
  const ar=url.searchParams.get('lang')==='ar', lang=ar?'ar':'en', dir=ar?'rtl':'ltr', locale=ar?'ar_QA':'en_QA';
  const t=(en:string,arabic:string)=>ar?arabic:en;
  const shop='/site/?lang='+lang+'#/shop';
  const brand='<header class="shared-brand"><a href="/site/?lang='+lang+'#/" aria-label="'+t('Dukaan home','صفحة دكان الرئيسية')+'"><img class="dukaan-signature" width="472" height="286" src="/site/brand/dukaan-header.svg?v=755fc97a2fc8" alt=""></a></header>';
  const page=(head:string,body:string,status=200)=>new Response(
    '<!doctype html><html lang="'+lang+'" dir="'+dir+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+head+style+'</head><body class="shared-piece"><main>'+brand+body+'</main></body></html>',
    {status,headers});
  const unavailable=(status:number)=>{
    const title=status===404?t('Product unavailable','المنتج غير متاح'):t('The shop is temporarily unavailable','المتجر غير متاح مؤقتاً');
    return page('<title>'+title+'</title><meta name="robots" content="noindex">','<section class="shared-unavailable"><h1>'+title+'</h1><a href="'+shop+'">'+t('Browse the shop','تصفّح المتجر')+'</a></section>',status);
  };
  if(!validSku(sku))return unavailable(404);
  if(!env.DB)return unavailable(503);
  try{
    const p=await activeProduct(env.DB,sku);
    if(!p)return unavailable(404);
    const index=ar?1:0, name=p.name[index], description=p.description[index], sample=shopListingSample(customerProduct(p),lang);
    const open=shopProductOpen(p,await readAvailability(env.DB));
    const price=open&&sample?sample.unit+sample.setup:null;
    const format=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR'});
    const label=!open?'':p.clearance?t('Clearance','تصفية'):p.salePrice!==null?t('Sale','تخفيض'):'';
    const priceText=!open?t('Coming soon','قريبًا'):p.printDetails?.quoteOnly?t('Price on request','السعر عند الطلب'):price===null?t('Ask about availability','استفسر عن التوافر'):t('One piece, including setup · ','قطعة واحدة شاملة التجهيز · ')+format.format(price);
    const title=name+' · '+t('Dukaan','دكان');
    const summary=[label,priceText,description].filter(Boolean).join(' · ');
    const canonical=new URL('/p/'+encodeURIComponent(p.sku),url.origin);
    canonical.searchParams.set('lang',lang);
    const photo=shopSamplePhoto(p.template,p.image,lang);
    const image=new URL(photo?.full??p.image,new URL('/site/',url.origin)).href;
    const imageAlt=photo?.alt??name;
    const meta=(key:string,value:string,attribute='property')=>'<meta '+attribute+'="'+key+'" content="'+escape(value)+'">';
    const head='<title>'+escape(title)+'</title><link rel="canonical" href="'+escape(canonical.href)+'">'+alternateShopLinks(url.origin,l=>canonical.pathname+'?lang='+l)+
      meta('description',summary,'name')+meta('og:type','product')+meta('og:site_name',t('Dukaan','دكان'))+
      meta('og:title',title)+meta('og:description',summary)+meta('og:url',canonical.href)+meta('og:locale',locale)+
      meta('og:image',image)+meta('og:image:alt',imageAlt)+(price===null?'':meta('product:price:amount',price.toFixed(2))+meta('product:price:currency','QAR'))+
      meta('twitter:card','summary_large_image','name');
    const target=shop+'/'+encodeURIComponent(p.sku);
    const body='<article class="shared-edition"><img src="'+escape(image)+'" alt="'+escape(imageAlt)+'"><div><h1>'+escape(name)+'</h1><p>'+escape(description)+'</p>'+
      (photo?'<small>'+t('AI-generated sample design','تصميم توضيحي مولّد بالذكاء الاصطناعي')+'</small>':'')+
      '<p>'+escape(label?label+' · ':'')+'<strong><bdi>'+escape(priceText)+'</bdi></strong>'+
      (p.salePrice===null||price===null?'':' <del><bdi>'+escape(format.format(price+p.unit-p.salePrice))+'</bdi></del>')+'</p>'+
      '<a data-shared-product href="'+escape(target)+'">'+t('View product','عرض المنتج')+'</a></div></article><script src="/site/product-link.js" defer></script>';
    return page(head,body);
  }catch{return unavailable(503);}
}
