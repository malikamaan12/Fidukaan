import { env } from 'cloudflare:workers';
import { isStudioAdmin } from '../../../../lib/admin-access';

export async function GET(request:Request) {
  const id=new URL(request.url).searchParams.get('id')||'';
  const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  if(!/^[a-f0-9]{64}$/.test(id))return missing();
  if(!env.DB || !env.BUCKET)return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
  try {
    const reference=await env.DB.prepare('SELECT MAX(active) AS published FROM shop_product_versions WHERE image_key=?').bind(id).first<{published:number|null}>();
    if(reference?.published==null || (!reference.published && !await isStudioAdmin()))return missing();
    const object=await env.BUCKET.get('catalogue/photos/'+id);
    if(!object)return missing();
    return new Response(object.body,{headers:{
      'Content-Type':object.httpMetadata?.contentType||'application/octet-stream',
      'Cache-Control':reference.published?'private, max-age=31536000, immutable':'private, no-store',
      'X-Content-Type-Options':'nosniff'
    }});
  } catch {
    return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
  }
}
