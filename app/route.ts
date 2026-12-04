import {env} from 'cloudflare:workers';
import {shopIndex} from '../lib/shop-index';
export function GET(request:Request){
  const selected=new URL(request.url).searchParams.get('lang');
  const preferred=(request.headers.get('accept-language')||'').split(',')[0].trim().toLowerCase();
  const language=selected==='ar'||(selected!=='en'&&/^ar(?:-|$)/.test(preferred))?'ar':'en';
  return shopIndex(request,env.DB,language,[]);
}
