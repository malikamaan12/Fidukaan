import {shopAttachment,shopBagLimit} from '../../../lib/shop-bag';
import { productionQueue, updatePrintJob } from '../../../lib/print-production';
import { printStages } from '../../../lib/print-jobs';
import { env } from 'cloudflare:workers';
import { quoteMailSettings, type QuoteMailEnvironment } from '../../../lib/quote-mail';
import { reminderTracking, type ReminderBucket } from '../../../lib/reminder-tracking';
import { actOnReminder, lastReminderRun, openQuote, reminderWindow, reminderLease } from '../../../lib/quote-reminders';
import { deliveryState, isFreshOffer } from '../../../lib/quote-validity';
import { savedTideBrief, catalogueQuoteTemplate } from '../../../lib/tide-catalogue';
import { definitions, savedBrief, suggestedQuote } from '../../../lib/service-quotes';
import { chainQuoteBinding, chainQuoteDesigns, chainQuoteTemplateRefs, prepareChainQuote } from '../../../lib/chain-quote-demand';
import { isStudioAdmin as allowed } from '../../../lib/admin-access';
const err=(message:string,status=400)=>Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function validDate(value:string){if(!value)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===value;}
export async function GET(request:Request){
 if(!await allowed())return err('Not authorized',403);if(!env.DB)return err('Storage unavailable',503);
 const u=new URL(request.url);const id=u.searchParams.get('id');const file=u.searchParams.get('file');
 if(file){const row=await env.DB.prepare('SELECT file_key,file_name,service,design FROM enquiries WHERE id=?').bind(file).first<{file_key:string,file_name:string,service:string,design:string}>();
   if(!row?.file_key||!env.BUCKET)return err('Not found',404);
   let path=row.file_key;
   if(row.service==='storefront'){
     const line=u.searchParams.get('line');
     if(!line||!/^(0|[1-9]\d?)$/.test(line)||Number(line)>=shopBagLimit||!shopAttachment(JSON.parse(row.design)?.quoteScope?.lines?.[Number(line)]))return err('Not found',404);
     path+='/'+line;
   }
   const object=await env.BUCKET.get(path);if(!object)return err('Not found',404);return new Response(object.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="download"','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});}
 const now=Date.now();
 if(u.searchParams.get('view')==='production'){
   const stage=u.searchParams.get('stage')||'',page=Number(u.searchParams.get('page')||0);
   if((stage&&!Object.hasOwn(printStages,stage))||!Number.isSafeInteger(page)||page<0||page>1000000)return err('Invalid queue filter');
   return json(await productionQueue(env.DB,stage,page));
 }
 if(u.searchParams.get('view')==='reminders'){
   const bucket=u.searchParams.get('state'), service=u.searchParams.get('service')||'', page=Number(u.searchParams.get('page')||0);
   if ((bucket!==null && !['pending','sent','failed'].includes(bucket)) || (service && !Object.hasOwn(definitions,service)) ||
       !Number.isSafeInteger(page) || page<0 || page>100000000) return err('Invalid reminder filter');
   const config=quoteMailSettings(request,env as QuoteMailEnvironment);
   const [tracking,lastRun]=await Promise.all([reminderTracking(env.DB,config,bucket as ReminderBucket|null,service,page,now),lastReminderRun(env.DB)]);
   return json({...tracking,lastRun});
 }
 const picked=id?'SELECT * FROM enquiries WHERE id=?':'SELECT id,name,email,service,status,language,created_at FROM enquiries ORDER BY created_at DESC LIMIT 500';
 const records=await env.DB.prepare(`WITH picked AS (${picked}), pending AS (
   SELECT q.enquiry_id,MAX(d.expires_at) AS open_until FROM picked e JOIN quotes q ON q.enquiry_id=e.id
   JOIN quote_deliveries d ON d.quote_id=q.id WHERE d.status IN ('sent','expired') GROUP BY q.enquiry_id
 ) SELECT e.*,p.open_until FROM picked e LEFT JOIN pending p ON p.enquiry_id=e.id ORDER BY e.created_at DESC`)
   .bind(...(id?[id]:[])).all<{id:string,service:string,design:string,file_name:string|null,status:string,open_until:number|null}>();
 const enquiries=records.results.map(({open_until,...e})=>({
   ...e,status:open_until!==null && open_until<=now && ['new','reviewing','quoted'].includes(e.status)?'expired':e.status
 }));
 if (!id) {
   const [reminderRun,services]=await Promise.all([
     lastReminderRun(env.DB),
     env.DB.prepare('SELECT DISTINCT service FROM enquiries').all<{service:string}>()
   ]);
   return json({enquiries,reminderRun,recordedServices:services.results.map(row=>row.service)});
 }
 const enquiry=enquiries[0];
 if (!enquiry) return err('Not found',404);
 const history=await env.DB.prepare(`SELECT q.*,d.status AS delivery_status,d.sent_at,d.responded_at,d.expires_at,d.change_request,
     COALESCE(CASE WHEN r.status='sending' AND r.attempted_at<? THEN 'uncertain' ELSE r.status END,CASE WHEN ${openQuote} AND d.expires_at>? THEN 'pending' END) AS reminder_status,
     r.sent_at AS reminder_sent_at,r.attempts AS reminder_attempts,r.attempted_at AS reminder_attempted_at,
     MAX(d.sent_at,d.expires_at-${reminderWindow}) AS reminder_due_at
   FROM quotes q JOIN enquiries e ON e.id=q.enquiry_id LEFT JOIN quote_deliveries d ON d.quote_id=q.id LEFT JOIN quote_reminders r ON r.quote_id=q.id WHERE q.enquiry_id=? ORDER BY q.created_at DESC`)
   .bind(now-reminderLease,now,id).all<{id:string,status:string,revision_of:string|null,delivery_status:string|null,expires_at:number|null,items:string}>();
 const brief=savedBrief(enquiry.service,enquiry.design,String(enquiry.file_name||''));
 const serviceQuote=suggestedQuote(brief),chainDesigns=chainQuoteDesigns(brief);
 const versions=new Map(history.results.map(q=>[q.id,q]));
 const quotes=history.results.map(q=>{
   const state=deliveryState(q.delivery_status,q.expires_at,now),parent=q.revision_of?versions.get(q.revision_of):null;
   return {...q,status:state==='expired'?'expired':q.status,delivery_status:state,
     ...(chainDesigns.length?{chainBinding:chainQuoteBinding(brief,q.items)}:{}),
     fresh:isFreshOffer(parent?.status,parent?.delivery_status,parent?.expires_at,now)};
 });
 return json({enquiry,quotes,serviceQuote,...(chainDesigns.length&&serviceQuote?{chainDesigns,chainTemplateRefs:chainQuoteTemplateRefs(brief,serviceQuote.items)}:{}),
   catalogueQuote:catalogueQuoteTemplate(savedTideBrief(enquiry.service,enquiry.design))});
}
export async function POST(request:Request){
 if(!await allowed())return err('Not authorized',403);if(!env.DB)return err('Storage unavailable',503);
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return err('Invalid origin',403);
 try{const d=await request.json() as {action:string,id:string,status?:string,notes?:string,items?:{description:string,quantity:number,price:number,necklaceRef?:string}[],necklaceQuantities?:unknown,terms?:string,language?:string,validUntil?:string,deliveryMinor?:number,revisionOf?:string,quoteId?:string,attempt?:number,stage?:string,readyDate?:string,revision?:number};
 if (d.action==='print-job') {
   if(typeof d.id!=='string'||typeof d.quoteId!=='string'||typeof d.stage!=='string'||!Object.hasOwn(printStages,d.stage)||
      typeof d.readyDate!=='string'||!validDate(d.readyDate)||!Number.isSafeInteger(d.revision)||(d.revision??-1)<0) return err('Invalid print update');
   const result=await updatePrintJob(env.DB,d.id,d.quoteId,d.stage,d.readyDate,d.revision!);
   return json(result.job?{job:result.job}:{error:'Refresh the production record'},result.status);
 }
 if (d.action==='retry-reminder' || d.action==='check-reminder') {
   if(typeof d.id!=='string' || typeof d.quoteId!=='string' || !Number.isSafeInteger(d.attempt) || (d.attempt??0)<1) return err('Invalid reminder attempt');
   const settings=env as QuoteMailEnvironment, config=quoteMailSettings(request,settings);
   if (!config) return Response.json({outcome:'email_setup'},{status:503,headers:{'Cache-Control':'no-store'}});
   const outcome=await actOnReminder(env.DB,config,settings.QUOTE_REMINDER_RUN_KEY||'',d.action,d.id,d.quoteId,d.attempt!);
   return Response.json({outcome:outcome.outcome},{status:outcome.http,headers:{'Cache-Control':'no-store'}});
 }
 const enquiry=await env.DB.prepare('SELECT id,service,design,file_name FROM enquiries WHERE id=?').bind(d.id).first<{id:string,service:string,design:string,file_name:string|null}>();if(!enquiry)return err('Enquiry not found',404);
 if(d.action==='update' && d.status==='expired') {
   // Expiry follows the delivery deadline. Saving internal notes must not fix that status in place.
   await env.DB.prepare('UPDATE enquiries SET notes=? WHERE id=?').bind(String(d.notes||'').slice(0,5000),d.id).run();
   return json({ok:true});
 }
 if(d.action==='update'){if(!['new','reviewing','quoted','changes_requested','accepted','declined'].includes(d.status||''))return err('Invalid status');await env.DB.prepare('UPDATE enquiries SET status=?,notes=? WHERE id=?').bind(d.status,String(d.notes||'').slice(0,5000),d.id).run();return json({ok:true});}
 if(d.action==='quote-status'){if(!['draft','issued','accepted','declined'].includes(d.status||''))return err('Invalid quote status');const result=await env.DB.prepare('UPDATE quotes SET status=? WHERE id=? AND enquiry_id=? AND NOT EXISTS (SELECT 1 FROM quote_deliveries WHERE quote_id=quotes.id)').bind(d.status,d.quoteId||'',d.id).run();if(!result.meta.changes)return err('Quote status is locked after delivery begins.',409);return json({ok:true});}
 if(d.action==='quote'){
  if(!Array.isArray(d.items)||!d.items.length||d.items.length>50)return err('Add at least one quote item');
  const items=d.items.map(x=>({description:String(x.description||'').trim().slice(0,300),quantity:Number(x.quantity),price:Number(x.price),necklaceRef:x.necklaceRef}));
  if(items.some(x=>!x.description||!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>100000||!Number.isFinite(x.price)||x.price<0||x.price>10000000||Math.abs(x.price*100-Math.round(x.price*100))>0.00001))return err('Invalid quote item');
  const delivery=Number(d.deliveryMinor??0),validUntil=String(d.validUntil||'');if(!Number.isSafeInteger(delivery)||delivery<0||delivery>1000000000||!validDate(validUntil))return err('Invalid quote details');
  const language=d.language==='ar'?'ar':'en';let revisionOf:string|null=null;
  const brief=savedBrief(enquiry.service,enquiry.design,enquiry.file_name||'');
  const prepared=prepareChainQuote(brief,items,d.necklaceQuantities);
  if(!prepared)return json({error:language==='ar'?'حدّد عدد القلائد لكل تصميم في العرض.':'Confirm the number of necklaces offered for each design.',reason:'necklace_quantities'},400);
  if(d.revisionOf){const original=await env.DB.prepare('SELECT id FROM quotes WHERE id=? AND enquiry_id=?').bind(d.revisionOf,d.id).first();if(!original)return err('Original quote not found',404);revisionOf=d.revisionOf;}
  const id=crypto.randomUUID();await env.DB.prepare('INSERT INTO quotes (id,enquiry_id,currency,items,terms,status,created_at,language,valid_until,delivery_minor,revision_of,chain_requirements) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,d.id,'QAR',JSON.stringify(prepared.items),String(d.terms||'').slice(0,5000),'draft',Date.now(),language,validUntil,delivery,revisionOf,prepared.requirements===null?null:JSON.stringify(prepared.requirements)).run();return json({id},201);
 }
 return err('Invalid action');}catch{return err('Unable to save',500)}
}
