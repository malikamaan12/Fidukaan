import {env} from 'cloudflare:workers';
import {shopIndex} from '../../../lib/shop-index';
import {productPage} from '../../../lib/product-page';
import {serveGuide} from '../../../lib/guide-pages';
export async function GET(request:Request,{params}:{params:Promise<{locale:string;sections?:string[]}>}){
  const {locale,sections}=await params;
  if(locale==='guides')return serveGuide(request,env.ASSETS,sections||[],new URL(request.url).searchParams.get('lang')==='ar'?'ar':'en',env.DB);
  if((locale==='en'||locale==='ar')&&sections?.[0]==='guides'){
    return serveGuide(request,env.ASSETS,sections.slice(1),locale,env.DB);
  }
  if(['shop','contact','products'].includes(locale)){
    const url=new URL(request.url);
    const language=url.searchParams.get('lang')==='ar'?'ar':'en';
    url.pathname='/'+language+url.pathname;
    url.searchParams.delete('lang');
    return Response.redirect(url.href,301);
  }
  if(['en','ar'].includes(locale)&&sections?.length===1&&sections[0]==='products'){
    const url=new URL(request.url);
    url.pathname='/'+locale+'/shop';
    return Response.redirect(url.href,301);
  }
  if(['en','ar'].includes(locale)&&sections?.length===2&&sections[0]==='products'){
    return productPage(request,env.DB,locale,sections[1]);
  }
  return shopIndex(request,env.DB,locale,sections||[]);
}
