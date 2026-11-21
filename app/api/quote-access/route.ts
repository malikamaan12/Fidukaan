import { env } from 'cloudflare:workers';
import { savedTideBrief, catalogueItemLabels } from '../../../lib/tide-catalogue';
import { savedBrief, suggestedQuote, isProduction } from '../../../lib/service-quotes';
const json=(x:unknown,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return json({error:'Invalid origin'},403);if(!env.DB)return json({error:'Unavailable'},503);
 try{const body=await request.json() as {token?:string,action?:string};if(!/^[a-f0-9]{64}$/.test(body.token||''))return json({error:'This link is invalid or unavailable.'},404);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body.token))),b=>b.toString(16).padStart(2,'0')).join('');const row=await env.DB.prepare('SELECT d.id AS delivery_id,d.status AS delivery_status,d.expires_at,d.responded_at,q.id,q.enquiry_id,q.items,q.terms,q.currency,q.language,q.valid_until,q.delivery_minor,q.created_at,q.status,e.name,e.service,e.design,e.file_key,e.file_name FROM quote_deliveries d JOIN quotes q ON q.id=d.quote_id JOIN enquiries e ON e.id=q.enquiry_id WHERE d.token_hash=?').bind(hash).first<{delivery_id:string,delivery_status:string,expires_at:number,responded_at:number|null,id:string,enquiry_id:string,items:string,terms:string,currency:string,language:string,valid_until:string,delivery_minor:number,created_at:number,status:string,name:string,service:string,design:string,file_key:string|null,file_name:string|null}>();if(!row)return json({error:'This link is invalid or unavailable.'},404);if(row.expires_at<=Date.now())return json({error:'This link has expired.'},410);if(!['sent','accepted','declined'].includes(row.delivery_status)||(!['issued','accepted','declined'].includes(row.status)))return json({error:'This quote is unavailable.'},409);
 const serviceBrief=savedBrief(row.service,row.design,row.file_name||'');
 const hasDesignFile=Boolean(serviceBrief && isProduction(row.service) && row.file_key && row.file_name);
 if (body.action==='design-file') {
   if (!hasDesignFile || !row.file_key || !row.file_name || !env.BUCKET) return json({error:'Design file unavailable.'},404);
   const object=await env.BUCKET.get(row.file_key);
   if (!object) return json({error:'Design file unavailable.'},404);
   const name=encodeURIComponent(row.file_name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
   return new Response(object.body,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Disposition':"attachment; filename*=UTF-8''"+name}});
 }
 if(body.action==='approve'||body.action==='decline'){const decision=body.action==='approve'?'accepted':'declined';if(row.delivery_status!=='sent')return json({error:'A response has already been recorded.'},409);let now=Date.now();const results=await env.DB.batch([env.DB.prepare("UPDATE quote_deliveries SET status=?,responded_at=? WHERE id=? AND status='sent' AND expires_at>? AND EXISTS (SELECT 1 FROM quotes WHERE id=? AND status='issued') AND NOT EXISTS (SELECT 1 FROM quote_deliveries d2 JOIN quotes q2 ON q2.id=d2.quote_id WHERE q2.enquiry_id=? AND d2.status='accepted' AND d2.id<>?)").bind(decision,now,row.delivery_id,now,row.id,row.enquiry_id,row.delivery_id),env.DB.prepare('UPDATE quotes SET status=? WHERE id=? AND EXISTS (SELECT 1 FROM quote_deliveries WHERE id=? AND status=? AND responded_at=?)').bind(decision,row.id,row.delivery_id,decision,now),env.DB.prepare('UPDATE enquiries SET status=? WHERE id=? AND EXISTS (SELECT 1 FROM quote_deliveries WHERE id=? AND status=? AND responded_at=?)').bind(decision,row.enquiry_id,row.delivery_id,decision,now)]);if(!results[0].meta.changes)return json({error:'This quote is no longer available for a response.'},409);row.delivery_status=decision;row.responded_at=now;}
 if(body.action!=='view'&&body.action!=='approve'&&body.action!=='decline')return json({error:'Invalid action'},400);let items;try{items=JSON.parse(row.items)}catch{return json({error:'Quote unavailable.'},500)}const catalogue=savedTideBrief(row.service,row.design);
 const template=suggestedQuote(serviceBrief);
 if(template)items=items.map((item:{description:string})=>{
   const match=template.items.find(line=>line && Object.values(line.labels).includes(item.description));
   return {...item,labels:match?.labels||null};
 });
 if(catalogue)items=items.map((item:{description:string})=>({...item,labels:catalogueItemLabels(item.description)}));
 return json({quote:{reference:row.id,name:row.name,items,catalogue,serviceBrief,hasDesignFile,terms:row.terms,currency:row.currency,language:row.language,validUntil:row.valid_until,deliveryMinor:row.delivery_minor,createdAt:row.created_at,status:row.delivery_status,respondedAt:row.responded_at,expiresAt:row.expires_at}});
 }catch{return json({error:'Quote unavailable.'},500)}
}
