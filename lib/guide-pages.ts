import data from '../content/guide-index.json';
import {directory} from './guide-library.mjs';

export const guides=data;
const slugs=new Set(guides.map(a=>a.slug));

export async function serveGuide(request:Request,assets:Fetcher|undefined,segments:string[]) {
  const [slug]=segments;
  if(segments.length>1 || (segments.length===1&&!slugs.has(slug))){
    return new Response('Guide not found', {status:404,headers:{'X-Robots-Tag':'noindex'}});
  }
  const url=new URL(request.url);
  const path=slug?directory+'/'+slug:directory;
  if(url.pathname!==path){
    url.pathname=path;
    return Response.redirect(url.href,301);
  }
  if(!assets)return new Response('Guide library temporarily unavailable',{status:503});
  const file=new URL('/site/interactive/guides/'+(slug||'index')+'.txt',url.origin);
  const resource=await assets.fetch(new Request(file));
  if(resource.status!==200)return new Response('Guide temporarily unavailable',{status:503});
  return new Response(request.method==='HEAD'?null:resource.body,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Content-Language':'en',
    'X-Content-Type-Options':'nosniff',
    'Cache-Control':'public, max-age=300, must-revalidate'
  }});
}
