import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../lib/admin-access';

export async function GET(request:Request){
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"};
  const missing=()=>new Response(null,{status:404,headers});
  const key=new URL(request.url).searchParams.get('id')||'';
  if(!env.DB||!/^[a-f0-9-]{36}$/.test(key))return missing();
  const row=await env.DB.prepare('SELECT qr_enabled,qr_type,qr_image FROM payment_settings WHERE id=1 AND qr_key=?')
    .bind(key).first<{qr_enabled:number;qr_type:string;qr_image:ArrayBuffer|number[]}>();
  if(!row?.qr_image||(!row.qr_enabled&&!await isStudioAdmin()))return missing();
  return new Response(new Uint8Array(row.qr_image),{headers:{...headers,'Content-Type':row.qr_type}});
}
