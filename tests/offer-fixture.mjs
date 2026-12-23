import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

// Exercise the real route handlers against disposable, migrated SQLite. Replace
// only platform bindings and the identity provider, never the pricing code.
const dir=new URL('../drizzle/',import.meta.url);
const migrations=await Promise.all((await readdir(dir)).filter(f=>f.endsWith('.sql')).sort().map(f=>readFile(new URL(f,dir),'utf8')));
const bundle=await build({stdin:{
  contents:`export * as checkout from './app/api/enquiries/route.ts';
    export * as manager from './app/api/admin/offers/route.ts';
    export * as mail from './app/api/admin/marketing/route.ts';
    export * as remove from './app/api/unsubscribe/route.ts';
    export * as activity from './app/api/shop-activity/route.ts';
    export * as product from './app/p/[sku]/route.ts';
    export * as publicPages from './app/[locale]/[[...sections]]/route.ts';
    export * as directory from './app/llms.txt/route.ts';
    export * as sitemap from './app/sitemap.xml/route.ts';
    export * as publisher from './lib/guide-publisher.ts';
    export * as publicationStatus from './app/api/guide-publications/route.ts';
    export * from './lib/shop-index.ts';
    export * from './lib/visit-report.ts';
    export * from './lib/marketing.ts';
    export * as admin from './app/api/admin/route.ts';
    export * as feed from './app/api/offers/route.ts';
    export * as catalogue from './app/api/catalogue/route.ts';
    export * from './lib/offer-store.ts';
    export * from './lib/shop-members.ts';
    export * from './lib/quote-decisions.ts';
    export * from './lib/quote-mail.ts';
    export {env as bindings} from 'cloudflare:workers';`,
  resolveDir:fileURLToPath(new URL('..',import.meta.url))
},platform:'node',bundle:true,write:false,format:'esm',logLevel:'silent',plugins:[{
  name:'offer-fixture',setup(plugin){
    plugin.onResolve({filter:/index\.html\?raw$/},()=>({path:'index.html',namespace:'shell'}));
    plugin.onLoad({filter:/.*/,namespace:'shell'},async()=>({contents:await readFile(new URL('../public/site/index.html',import.meta.url),'utf8'),loader:'text'}));
    plugin.onResolve({filter:/^cloudflare:workers$|\/admin-access$/},({path})=>({path,namespace:'fixture'}));
    plugin.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='cloudflare:workers'?'export const env={};':
      "import {env} from 'cloudflare:workers';export const isStudioAdmin=async()=>Boolean(env.staff);"}));
  }
}]});
export const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
export function database({launch=false}={}){
  const sql=new DatabaseSync(':memory:');
  for(const migration of migrations)sql.exec(migration);
  if(!launch)sql.exec("DELETE FROM shop_offers WHERE id='8ecabcff-b967-4c81-844a-3039740a7129'");
  const db={prepare(source){
    const q=sql.prepare(source);
    const stmt=(...args)=>({bind:stmt,first:async()=>q.get(...args),all:async()=>({results:q.all(...(/\?1\b/.test(source)?[Object.fromEntries(args.map((v,i)=>['?'+(i+1),v]))]:args))}),
      run:async()=>({meta:q.run(...args)}),exec(){
        const results=q.all(...args),changes=sql.prepare('SELECT changes() AS n').get().n;
        return {results,meta:{changes}};
      }});
    return stmt();
  },async batch(queries){
    sql.exec('BEGIN');
    try{const res=queries.map(q=>q.exec());sql.exec('COMMIT');return res;}
    catch(error){sql.exec('ROLLBACK');throw error;}
  }};
  Object.assign(api.bindings,{DB:db,BUCKET:{},staff:true,RESEND_API_KEY:undefined});
  return {db,sql};
}
export const rule=(extra={})=>({name:['A gift','هدية'],method:'spend',audience:'all',placement:'ticker',target:'all',
  setup:true,once:false,minimum:0,cap:0,code:'',limit:0,from:0,until:0,days:[0,1,2,3,4,5,6],start:null,end:null,
  tiers:[{at:10000,bps:1000},{at:20000,bps:2500}],...extra});
export const send=(route,data,cookie='',origin='https://example.test')=>route.POST(new Request('https://example.test/api/test',{
  method:'POST',headers:{cookie,origin,...(data instanceof FormData?{}:{'Content-Type':'application/json'})},
  body:data instanceof FormData?data:JSON.stringify(data)}));
export const get=(route,cookie='')=>route.GET(new Request('https://example.test/api/test',{headers:{cookie}}));
