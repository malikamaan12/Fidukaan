import {env} from 'cloudflare:workers';
import {preferenceStatements} from '../../../lib/shop-members';
import {finishRejectedBody} from '../../../lib/partner-http';

function page(request:Request,done=false){
  const ar=new URL(request.url).searchParams.get('lang')==='ar';
  const title=done?(ar?'تم إلغاء الاشتراك في الرسائل التسويقية':'Unsubscribed from Dukaan marketing'):
    (ar?'إلغاء اشتراك الأخبار والعروض؟':'Stop receiving news and offers?');
  return new Response(`<!doctype html><html lang="${ar?'ar':'en'}" dir="${ar?'rtl':'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
    <style>body{max-width:480px;margin:14vh auto;padding:28px;font:18px/1.45 system-ui;color:#191922}button{border:0;border-radius:30px;background:#1722bf;color:white;font:inherit;cursor:pointer;padding:13px 24px}</style></head>
    <body><b>Dukaan · دكان</b><h1>${title}</h1><p>${ar?'ستستمر رسائل الطلبات وتأكيد الدخول.':'Order and sign-in emails will continue.'}</p>
    ${done?'<a href="/">Dukaan</a>':'<form method="post"><button>'+(ar?'إلغاء الاشتراك':'Unsubscribe')+'</button></form>'}</body></html>`,
    {headers:{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex',"Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"}});
}
export function GET(request:Request){return page(request);}
export async function POST(request:Request){
  const key=new URL(request.url).searchParams.get('key')||'';
  await finishRejectedBody(request);
  if(!env.DB)return new Response(null,{status:503});
  if(!/^[a-f0-9]{64}$/.test(key))return new Response('Invalid link. Contact info@fidukaan.com',{status:400});
  const member=await env.DB.prepare('SELECT email_key FROM shop_members WHERE stop_key=?').bind(key).first<{email_key:string}>();
  if(member)await env.DB.batch(preferenceStatements(env.DB,member.email_key,false,'unsubscribe'));
  return page(request,true);
}
