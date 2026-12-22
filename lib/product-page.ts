import {productPath,productSku} from './shop-urls';
import {readAvailability} from './shop-availability-store';
import {shopProductOpen} from './shop-availability';
import {activeProduct,customerProduct} from './catalogue-store';
import {shopListingSample} from './shop-bag';
import {shopSamplePhoto,shopCardDescription} from './shop-catalogue';
import {printPhotos,printMedia,shadowSku,shadowDesigns} from './print-media';
import {alternateShopLinks,publicShell} from './shop-index';
import {structured,organization,breadcrumbs} from './discover';
import {validSku} from './shop-product';

const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const style='<link rel="icon" type="image/x-icon" sizes="16x16 32x32 48x48" href="/favicon.ico?v=f574f2dc3b89"><link rel="icon" type="image/svg+xml" sizes="any" href="/site/brand/dukaan-icon.svg?v=92745c5ae377"><link rel="apple-touch-icon" sizes="180x180" href="/site/brand/dukaan-touch.png?v=09f525a3d0c3"><link rel="stylesheet" href="/site/review-pages.css">';

export async function productPage(request:Request,db:D1Database|undefined,lang:string,slug:string) {
  const sku=productSku(slug),url=new URL(request.url);
  const ar=lang==='ar',dir=ar?'rtl':'ltr', locale=ar?'ar_QA':'en_QA';
  const t=(en:string,arabic:string)=>ar?arabic:en;
  const shop='/'+lang+'/shop';
  const brand='<header class="shared-brand"><a href="/'+lang+'" aria-label="'+t('Dukaan home','صفحة دكان الرئيسية')+'"><img class="dukaan-signature" width="472" height="286" src="/site/brand/dukaan-header.svg?v=755fc97a2fc8" alt=""></a></header>';
  const page=(head:string,body:string,status=200)=>new Response(
    '<!doctype html><html lang="'+lang+'" dir="'+dir+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+head+style+'</head><body class="shared-piece"><main>'+brand+body+'</main></body></html>',
    {status,headers});
  const unavailable=(status:number)=>{
    const title=status===404?t('Product unavailable','المنتج غير متاح'):t('The shop is temporarily unavailable','المتجر غير متاح مؤقتاً');
    return page('<title>'+title+'</title><meta name="robots" content="noindex">','<section class="shared-unavailable"><h1>'+title+'</h1><a href="'+shop+'">'+t('Browse the shop','تصفّح المتجر')+'</a></section>',status);
  };
  if(!validSku(sku))return unavailable(404);
  if(url.pathname!==productPath(lang,sku)){
    url.pathname=productPath(lang,sku);
    return Response.redirect(url.href,301);
  }
  if(!db)return unavailable(503);
  try{
    const p=await activeProduct(db,sku);
    if(!p)return unavailable(404);
    const index=ar?1:0, name=p.name[index], description=shopCardDescription(p,lang), sample=shopListingSample(customerProduct(p),lang);
    const open=shopProductOpen(p,await readAvailability(db));
    const price=open&&sample?sample.unit+sample.setup:null;
    const format=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR'});
    const label=!open?'':p.clearance?t('Clearance','تصفية'):p.salePrice!==null?t('Sale','تخفيض'):'';
    const priceText=!open?t('Coming soon','قريبًا'):p.printDetails?.quoteOnly?t('Price on request','السعر عند الطلب'):price===null?t('Ask about availability','استفسر عن التوافر'):t('One piece, including setup · ','قطعة واحدة شاملة التجهيز · ')+format.format(price);
    const title=name+' · '+t('Dukaan Qatar','دكان قطر');
    const summary=[description,label,priceText].filter(Boolean).join(' · ');
    const canonical=new URL(productPath(lang,p.sku),url.origin);
    const photo=shopSamplePhoto(p.template,p.image,lang);
    const image=new URL(photo?.full??p.image,new URL('/site/',url.origin)).href;
    const imageAlt=photo?.alt??name;
    const item={...p,comingSoon:!open},origin=url.origin,absolute=(src:string)=>new URL(src,origin+'/site/').href;
    const media=printMedia(item,lang),extras=printPhotos(item,lang);
    const photos=[...new Set([image,...(p.gallery||[]).map(absolute),...extras.map(e=>absolute(e.src))])];
    const graph:unknown[]=[organization(origin),breadcrumbs(origin,lang,[[name,canonical.href]]),
      {'@type':'WebPage','@id':canonical.href+'#page',url:canonical.href,inLanguage:lang,name:title,description,
        ...(open?{mainEntity:{'@id':canonical.href+'#product'}}:{})}];
    type Option={label:string[]};
    const settings=p.printDetails as (typeof p.printDetails & {colours:Option[];materials:Option[]})|undefined;
    if(open){
      const product={'@type':'Product','@id':canonical.href+'#product',url:canonical.href,name,description,sku:p.sku,image:photos,mainEntityOfPage:{'@id':canonical.href+'#page'},
        brand:{'@type':'Brand',name:'Dukaan'},manufacturer:{'@id':origin+'/#studio'},
        ...(settings?{material:settings.materials.map(v=>v.label[index]),size:settings.size.join(' × ')+' mm',
          color:settings.colours.map(v=>v.label[index]),...(p.sku===shadowSku?{additionalProperty:shadowDesigns.map(d=>({'@type':'PropertyValue',name:t('Shadow design','تصميم الظل'),value:d[index+1]}))}:{})}:{}),
        ...(price!==null&&price>0?{offers:{'@type':'Offer',url:canonical.href,price:price.toFixed(2),priceCurrency:'QAR',
          description:priceText,seller:{'@id':origin+'/#studio'},eligibleRegion:'QA'}}:{}),
        ...(media?{video:{'@type':'VideoObject',name,description:t('360° studio model of ','عرض مجسم بزاوية ٣٦٠ درجة ')+name,
          thumbnailUrl:absolute(media.poster),contentUrl:absolute(media.film),duration:'PT8S',uploadDate:'2026-12-22'}}:{})};
      graph.push(product);
    }
    const meta=(key:string,value:string,attribute='property')=>'<meta '+attribute+'="'+key+'" content="'+escape(value)+'">';
    const head='<title>'+escape(title)+'</title><link rel="canonical" href="'+escape(canonical.href)+'">'+alternateShopLinks(url.origin,l=>productPath(l,p.sku))+
      meta('description',summary,'name')+meta('og:type','product')+meta('og:site_name',t('Dukaan','دكان'))+
      meta('og:title',title)+meta('og:description',summary)+meta('og:url',canonical.href)+meta('og:locale',locale)+
      meta('og:image',image)+meta('og:image:alt',imageAlt)+(price===null?'':meta('product:price:amount',price.toFixed(2))+meta('product:price:currency','QAR'))+
      meta('twitter:card','summary_large_image','name')+meta('robots',open?'index,follow,max-image-preview:large,max-video-preview:-1':'noindex,follow','name')+structured(graph);
    const body='<article class="shared-edition"><img width="1000" height="1000" fetchpriority="high" src="'+escape(image)+'" alt="'+escape(name+' · '+imageAlt)+'"><div><h1>'+escape(name)+'</h1><p>'+escape(description)+'</p>'+
      (photo?'<small>'+t('AI-generated sample design','تصميم توضيحي مولّد بالذكاء الاصطناعي')+'</small>':'')+
      '<p>'+escape(label?label+' · ':'')+'<strong><bdi>'+escape(priceText)+'</bdi></strong>'+
      (p.salePrice===null||price===null?'':' <del><bdi>'+escape(format.format(price+p.unit-p.salePrice))+'</bdi></del>')+'</p>'+
      (open&&settings?'<p>'+escape(settings.size.join(' × ')+' mm · '+settings.materials.map(v=>v.label[index]).join(' / '))+'</p>':'')+
      (open&&p.sku===shadowSku?'<p>'+shadowDesigns.map(d=>d[index+1]).join(' · ')+'</p>':'')+
      '<a href="/'+lang+'/contact">'+t('Contact Dukaan','تواصل مع دكان')+'</a></div></article>'+
      '<div class="search-gallery">'+extras.map(e=>'<img width="180" height="180" loading="lazy" src="'+escape(absolute(e.src))+'" alt="'+escape(e.alt)+'">').join('')+'</div>'+
      '<a href="/'+lang+'/shop">'+t('Browse the shop','تصفّح المتجر')+'</a>';
    return new Response(publicShell(lang,'#/shop/'+encodeURIComponent(p.sku),canonical.pathname,head+'<link rel="stylesheet" href="/site/review-pages.css">',brand+body),{headers:{...headers,'Content-Language':lang}});
  }catch{return unavailable(503);}
}
