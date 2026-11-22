import { env } from 'cloudflare:workers';
import { lastReminderRun } from '../../../lib/quote-reminders';
import { deliveryState, isFreshOffer } from '../../../lib/quote-validity';
import { savedTideBrief, catalogueQuoteTemplate } from '../../../lib/tide-catalogue';
import { savedBrief, suggestedQuote } from '../../../lib/service-quotes';
import { getChatGPTUser } from '../../chatgpt-auth';
const err=(message:string,status=400)=>Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function allowed(){const user=await getChatGPTUser();const admin=(env as unknown as {ADMIN_EMAIL?:string}).ADMIN_EMAIL;return !!(user&&admin&&user.email.toLowerCase()===admin.toLowerCase());}
function validDate(value:string){if(!value)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===value;}
export async function GET(request:Request){
 if(!await allowed())return err('Not authorized',403);if(!env.DB)return err('Storage unavailable',503);
 const u=new URL(request.url);const id=u.searchParams.get('id');const file=u.searchParams.get('file');
 if(file){const row=await env.DB.prepare('SELECT file_key FROM enquiries WHERE id=?').bind(file).first<{file_key:string}>();if(!row?.file_key||!env.BUCKET)return err('Not found',404);const object=await env.BUCKET.get(row.file_key);if(!object)return err('Not found',404);return new Response(object.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="download"','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});}
 const now=Date.now();
 const picked=id?'SELECT * FROM enquiries WHERE id=?':'SELECT id,name,email,service,status,language,created_at FROM enquiries ORDER BY created_at DESC LIMIT 500';
 const records=await env.DB.prepare(`WITH picked AS (${picked}), pending AS (
   SELECT q.enquiry_id,MAX(d.expires_at) AS open_until FROM picked e JOIN quotes q ON q.enquiry_id=e.id
   JOIN quote_deliveries d ON d.quote_id=q.id WHERE d.status IN ('sent','expired') GROUP BY q.enquiry_id
 ) SELECT e.*,p.open_until FROM picked e LEFT JOIN pending p ON p.enquiry_id=e.id ORDER BY e.created_at DESC`)
   .bind(...(id?[id]:[])).all<{id:string,service:string,design:string,file_name:string|null,status:string,open_until:number|null}>();
 const enquiries=records.results.map(({open_until,...e})=>({
   ...e,status:open_until!==null && open_until<=now && ['new','reviewing','quoted'].includes(e.status)?'expired':e.status
 }));
 if (!id) return json({enquiries,reminderRun:await lastReminderRun(env.DB)});
 const enquiry=enquiries[0];
 if (!enquiry) return err('Not found',404);
 const history=await env.DB.prepare(`SELECT q.*,d.status AS delivery_status,d.sent_at,d.responded_at,d.expires_at,d.change_request,
     r.status AS reminder_status,r.sent_at AS reminder_sent_at
   FROM quotes q LEFT JOIN quote_deliveries d ON d.quote_id=q.id LEFT JOIN quote_reminders r ON r.quote_id=q.id WHERE q.enquiry_id=? ORDER BY q.created_at DESC`)
   .bind(id).all<{id:string,status:string,revision_of:string|null,delivery_status:string|null,expires_at:number|null}>();
 const versions=new Map(history.results.map(q=>[q.id,q]));
 const quotes=history.results.map(q=>{
   const state=deliveryState(q.delivery_status,q.expires_at,now),parent=q.revision_of?versions.get(q.revision_of):null;
   return {...q,status:state==='expired'?'expired':q.status,delivery_status:state,
     fresh:isFreshOffer(parent?.status,parent?.delivery_status,parent?.expires_at,now)};
 });
 return json({enquiry,quotes,serviceQuote:suggestedQuote(savedBrief(enquiry.service,enquiry.design,String(enquiry.file_name||''))),
   catalogueQuote:catalogueQuoteTemplate(savedTideBrief(enquiry.service,enquiry.design))});
}
export async function POST(request:Request){
 if(!await allowed())return err('Not authorized',403);if(!env.DB)return err('Storage unavailable',503);
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return err('Invalid origin',403);
 try{const d=await request.json() as {action:string,id:string,status?:string,notes?:string,items?:{description:string,quantity:number,price:number}[],terms?:string,language?:string,validUntil?:string,deliveryMinor?:number,revisionOf?:string,quoteId?:string};
 const exists=await env.DB.prepare('SELECT id FROM enquiries WHERE id=?').bind(d.id).first();if(!exists)return err('Enquiry not found',404);
 if(d.action==='update' && d.status==='expired') {
   // Expiry follows the delivery deadline. Saving internal notes must not fix that status in place.
   await env.DB.prepare('UPDATE enquiries SET notes=? WHERE id=?').bind(String(d.notes||'').slice(0,5000),d.id).run();
   return json({ok:true});
 }
 if(d.action==='update'){if(!['new','reviewing','quoted','changes_requested','accepted','declined'].includes(d.status||''))return err('Invalid status');await env.DB.prepare('UPDATE enquiries SET status=?,notes=? WHERE id=?').bind(d.status,String(d.notes||'').slice(0,5000),d.id).run();return json({ok:true});}
 if(d.action==='quote-status'){if(!['draft','issued','accepted','declined'].includes(d.status||''))return err('Invalid quote status');const result=await env.DB.prepare('UPDATE quotes SET status=? WHERE id=? AND enquiry_id=? AND NOT EXISTS (SELECT 1 FROM quote_deliveries WHERE quote_id=quotes.id)').bind(d.status,d.quoteId||'',d.id).run();if(!result.meta.changes)return err('Quote status is locked after delivery begins.',409);return json({ok:true});}
 if(d.action==='quote'){
  if(!Array.isArray(d.items)||!d.items.length||d.items.length>50)return err('Add at least one quote item');
  const items=d.items.map(x=>({description:String(x.description||'').trim().slice(0,300),quantity:Number(x.quantity),price:Number(x.price)}));
  if(items.some(x=>!x.description||!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>100000||!Number.isFinite(x.price)||x.price<0||x.price>10000000||Math.abs(x.price*100-Math.round(x.price*100))>0.00001))return err('Invalid quote item');
  const delivery=Number(d.deliveryMinor??0),validUntil=String(d.validUntil||'');if(!Number.isSafeInteger(delivery)||delivery<0||delivery>1000000000||!validDate(validUntil))return err('Invalid quote details');
  const language=d.language==='ar'?'ar':'en';let revisionOf:string|null=null;
  if(d.revisionOf){const original=await env.DB.prepare('SELECT id FROM quotes WHERE id=? AND enquiry_id=?').bind(d.revisionOf,d.id).first();if(!original)return err('Original quote not found',404);revisionOf=d.revisionOf;}
  const id=crypto.randomUUID();await env.DB.prepare('INSERT INTO quotes (id,enquiry_id,currency,items,terms,status,created_at,language,valid_until,delivery_minor,revision_of) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(id,d.id,'QAR',JSON.stringify(items),String(d.terms||'').slice(0,5000),'draft',Date.now(),language,validUntil,delivery,revisionOf).run();return json({id},201);
 }
 return err('Invalid action');}catch{return err('Unable to save',500)}
}
