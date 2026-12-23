import data from '../content/guide-index.json';
import {guideRoot} from './guide-library.mjs';
import {articlePage,libraryPage,archivePage} from '../scripts/guide-pages.mjs';

export const guides=data;
const slugs=new Set(guides.map(a=>a.slug));
type Preview=typeof data[number];
const assetVersion='cloud-1';
const visible='visible=1 AND published_at IS NOT NULL';
export async function guideDays(db:D1Database){
  const result=await db.prepare('SELECT DISTINCT day FROM guide_publications WHERE '+visible+' ORDER BY day DESC').all<{day:string}>();
  return result.results.map(r=>r.day);
}
export async function guideSummaries(db:D1Database,from:string,to:string):Promise<Preview[]>{
  const result=await db.prepare('SELECT preview FROM guide_publications WHERE '+visible+' AND day BETWEEN ? AND ? ORDER BY day DESC, slot DESC')
    .bind(from,to).all<{preview:string}>();
  return result.results.map(r=>JSON.parse(r.preview) as Preview);
}
export async function latestGuides(db:D1Database){
  const days=await guideDays(db);
  const latest=days.length?await guideSummaries(db,days[Math.min(days.length,5)-1],days[0]):[];
  return {latest,archives:days.slice(5)};
}

export async function serveGuide(request:Request,assets:Fetcher|undefined,segments:string[],locale:'en'|'ar',db?:D1Database) {
  const directory=guideRoot(locale);
  const [slug,day]=segments;
  const archive=segments.length===2&&slug==='archive'&&/^\d{4}-\d{2}-\d{2}$/.test(day);
  const missing=()=>new Response(locale==='ar'?'الدليل غير موجود':'Guide not found', {status:404,headers:{'X-Robots-Tag':'noindex','Content-Language':locale}});
  if((segments.length>1&&!archive)||(segments.length===1&&!/^[a-z0-9-]{1,128}$/.test(slug)))return missing();
  const url=new URL(request.url);
  const path=slug?directory+'/'+segments.join('/'):directory;
  if(url.pathname!==path||url.searchParams.has('lang')){
    url.pathname=path;
    url.searchParams.delete('lang');
    return Response.redirect(url.href,301);
  }
  let body:BodyInit|null=null;
  if(archive){
    if(!db)return missing();
    const rows=await guideSummaries(db,day,day);
    if(!rows.length)return missing();
    body=archivePage(day,rows,assetVersion,locale);
  }else if(slug&&!slugs.has(slug)){
    if(!db)return missing();
    const row=await db.prepare('SELECT content FROM guide_publications WHERE slug=? AND '+visible).bind(slug).first<{content:string}>();
    if(!row)return missing();
    body=articlePage(JSON.parse(row.content),guides,assetVersion,locale);
  }else if(!slug&&db){
    const {latest,archives}=await latestGuides(db);
    if(latest.length)body=libraryPage([...latest,...guides],assetVersion,locale,archives,latest);
  }
  if(!body){
    if(!assets)return new Response('Guide library temporarily unavailable',{status:503});
    const file=new URL('/site/interactive/guides/'+locale+'/'+(slug||'index')+'.txt',url.origin);
    const resource=await assets.fetch(new Request(file));
    if(resource.status!==200)return new Response('Guide temporarily unavailable',{status:503});
    body=resource.body;
  }
  return new Response(request.method==='HEAD'?null:body,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Content-Language':locale,
    'X-Content-Type-Options':'nosniff',
    'Cache-Control':slug?'public, max-age=300, must-revalidate':'public, max-age=60, must-revalidate'
  }});
}
