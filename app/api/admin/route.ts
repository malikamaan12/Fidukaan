import {approvedEnquiry,closeLegacyOffers,decideQuote,decisionQuoteSQL,legacyWithdrawal,quoteInventory,withdrawEnquiry,withdrawOffer,type QuoteForDecision} from '../../../lib/quote-decisions';
import {enquirySearch} from '../../../lib/enquiry-search';
import {customerDirectory} from '../../../lib/customer-directory';
import {readEnquiryWorkflow,saveEnquiryWorkflow} from '../../../lib/enquiry-workflow';
import {bagArtworkFiles,downloadEnquiryArtwork} from '../../../lib/enquiry-artwork';
import { productionQueue, updatePrintJob } from '../../../lib/print-production';
import {paymentsEnabled} from '../../../lib/payment-settings';
import {quotePayment} from '../../../lib/dukaan-checkout';
import { printStages } from '../../../lib/print-jobs';
import { env } from 'cloudflare:workers';
import { quoteMailSettings, type QuoteMailEnvironment } from '../../../lib/quote-mail';
import { reminderTracking, type ReminderBucket } from '../../../lib/reminder-tracking';
import { actOnReminder, lastReminderRun, openQuote, reminderWindow, reminderLease } from '../../../lib/quote-reminders';
import { deliveryState, isFreshOffer } from '../../../lib/quote-validity';
import { savedTideBrief, catalogueQuoteTemplate } from '../../../lib/tide-catalogue';
import { definitions, savedBrief } from '../../../lib/service-quotes';
import { suggestedTeamQuote } from '../../../lib/shop-quote-history';
import {validOfferQuote,savedOffer} from '../../../lib/shop-promotions';
import { chainQuoteBinding, chainQuoteDesigns, chainQuoteTemplateRefs, prepareChainQuote } from '../../../lib/chain-quote-demand';
import { isStudioAdmin as allowed } from '../../../lib/admin-access';
const err=(message:string,status=400)=>Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function validDate(value:string){if(!value)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===value;}
export async function GET(request:Request){
 if(!await allowed())return err('Not authorized',403);if(!env.DB)return err('Storage unavailable',503);
 const u=new URL(request.url);const id=u.searchParams.get('id');const file=u.searchParams.get('file');
 if(file)return downloadEnquiryArtwork(env.DB,env.BUCKET,file,u.searchParams.get('line'));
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
 if(!id){
   const page=await enquirySearch(env.DB,u.searchParams);
   return page?json(page):err('Invalid enquiry search');
 }
 const picked='SELECT * FROM enquiries WHERE id=?';
 const records=await env.DB.prepare(`WITH picked AS (${picked}), pending AS (
   SELECT q.enquiry_id,MAX(d.expires_at) AS open_until FROM picked e JOIN quotes q ON q.enquiry_id=e.id
   JOIN quote_deliveries d ON d.quote_id=q.id WHERE d.status IN ('sent','expired') GROUP BY q.enquiry_id
 ) SELECT e.*,p.open_until,r.requested_at AS originals_removed_at FROM picked e LEFT JOIN pending p ON p.enquiry_id=e.id
   LEFT JOIN enquiry_artwork_erasures r ON r.enquiry_id=e.id ORDER BY e.created_at DESC`)
   .bind(id).all<{id:string,service:string,design:string,file_key:string|null,file_name:string|null,status:string,open_until:number|null,originals_removed_at:number|null}>();
 const enquiries=records.results.map(({open_until,...e})=>({
   ...e,status:open_until!==null && open_until<=now && ['new','reviewing','quoted'].includes(e.status)?'expired':e.status
 }));
 const enquiry=enquiries[0];
 if (!enquiry) return err('Not found',404);
 const history=await env.DB.prepare(`SELECT q.*,CASE WHEN ${legacyWithdrawal} THEN 'withdrawn' ELSE d.status END AS delivery_status,d.sent_at,d.responded_at,d.expires_at,d.change_request,d.attempts AS delivery_attempts,d.attempted_at AS delivery_attempted_at,d.created_at AS delivery_created_at,d.response_source,
     COALESCE(CASE WHEN r.status='sending' AND r.attempted_at<? THEN 'uncertain' ELSE r.status END,CASE WHEN ${openQuote} AND d.expires_at>? THEN 'pending' END) AS reminder_status,
     r.sent_at AS reminder_sent_at,r.attempts AS reminder_attempts,r.attempted_at AS reminder_attempted_at,
     MAX(d.sent_at,d.expires_at-${reminderWindow}) AS reminder_due_at
   FROM quotes q JOIN enquiries e ON e.id=q.enquiry_id LEFT JOIN quote_deliveries d ON d.quote_id=q.id LEFT JOIN quote_reminders r ON r.quote_id=q.id WHERE q.enquiry_id=? ORDER BY q.created_at DESC`)
   .bind(now-reminderLease,now,id).all<{id:string,status:string,revision_of:string|null,delivery_status:string|null,expires_at:number|null,items:string}>();
 const brief=savedBrief(enquiry.service,enquiry.design,String(enquiry.file_name||''));
 const artworkBucket=env.BUCKET;
 const serviceQuote=await suggestedTeamQuote(brief,artworkBucket&&enquiry.file_key&&!enquiry.originals_removed_at?async(index:number)=>{
   const original=await artworkBucket.get(enquiry.file_key+'/'+index);
   return original&&original.size<=10000000?original.arrayBuffer():null;
 }:null),chainDesigns=chainQuoteDesigns(brief);
 const versions=new Map(history.results.map(q=>[q.id,q]));
 const quotes=history.results.map(q=>{
   const state=deliveryState(q.delivery_status,q.expires_at,now),parent=q.revision_of?versions.get(q.revision_of):null;
   return {...q,status:state==='expired'||state==='withdrawn'?state:q.status,delivery_status:state,
     ...(chainDesigns.length?{chainBinding:chainQuoteBinding(brief,q.items)}:{}),
     fresh:isFreshOffer(parent?.status,parent?.delivery_status,parent?.expires_at,now)};
 });
 return json({enquiry,workflow:await readEnquiryWorkflow(env.DB,id),artworkFiles:bagArtworkFiles(enquiry),quotes,serviceQuote,...(chainDesigns.length&&serviceQuote?{chainDesigns,chainTemplateRefs:chainQuoteTemplateRefs(brief,serviceQuote.items)}:{}),
   catalogueQuote:catalogueQuoteTemplate(savedTideBrief(enquiry.service,enquiry.design))});
}
export async function POST(request:Request){
 if(!await allowed())return err('Not authorized',403);if(!env.DB)return err('Storage unavailable',503);
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return err('Invalid origin',403);
 try{const d=await request.json() as {action:string,id:string,status?:string,notes?:string,items?:{description:string,quantity:number,price:number,necklaceRef?:string}[],necklaceQuantities?:unknown,terms?:string,language?:string,validUntil?:string,deliveryMinor?:number,deliveryDistanceM?:number,revisionOf?:string,quoteId?:string,attempt?:number,stage?:string,readyDate?:string,revision?:number};
 if(d.action==='customers'){
   const result=await customerDirectory(env.DB,d as unknown as Record<string,unknown>);
   return result?json(result):err('Invalid directory filter');
 }
 if (d.action==='print-job') {
   if(typeof d.id!=='string'||typeof d.quoteId!=='string'||typeof d.stage!=='string'||!Object.hasOwn(printStages,d.stage)||
      typeof d.readyDate!=='string'||!validDate(d.readyDate)||!Number.isSafeInteger(d.revision)||(d.revision??-1)<0) return err('Invalid print update');
   if(d.stage==='complete'){
     // Preserve the pre-checkout studio workflow until a payment method is set up.
     // An initiated checkout always needs a receipt, even if the method is later disabled.
     try{
       const started=await env.DB.prepare('SELECT 1 AS found FROM dukaan_checkout WHERE purchase=?').bind('quote-'+d.quoteId).first();
       if((started||await paymentsEnabled(env.DB,env))&&!(await quotePayment(env.DB,env,d.quoteId)).captured)
         return err('payment_pending',402);
     }
     catch{return err('payment_pending',402);}
   }
   const result=await updatePrintJob(env.DB,d.id,d.quoteId,d.stage,d.readyDate,d.revision!);
   return json(result.job?{job:result.job}:{error:'Refresh the production record'},result.status);
 }
 if(d.action==='workflow'){
   if(typeof d.id!=='string'||d.id.length>150)return err('Invalid enquiry reference');
   const result=await saveEnquiryWorkflow(env.DB,d.id,d as unknown as Record<string,unknown>);
   return json(result,result.status);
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
 if(d.action==='update'){
   if(!['new','reviewing','quoted','changes_requested','accepted','declined'].includes(d.status||''))return err('Invalid status');
   const notes=String(d.notes||'').slice(0,5000);
   if(d.status==='declined'){
     return await withdrawEnquiry(env.DB,d.id,notes)?json({ok:true,status:'declined'}):json({code:'accepted_locked'},409);
   }
   if(d.status==='accepted' && !await env.DB.prepare('SELECT 1 FROM enquiries WHERE id=? AND '+approvedEnquiry).bind(d.id).first())
     return json({code:'choose_approved_quote'},409);
   const change=env.DB.prepare("UPDATE enquiries SET status=CASE WHEN "+approvedEnquiry+" THEN 'accepted' ELSE ? END,notes=? WHERE id=? AND (status=? OR NOT EXISTS (SELECT 1 FROM enquiry_artwork_erasures WHERE enquiry_id=enquiries.id)) RETURNING status").bind(d.status,notes,d.id,d.status);
   const [changed]=(await env.DB.batch<{status:string}>([...closeLegacyOffers(env.DB,d.id),change])).slice(-1);
   const updated=changed.results[0];
   return updated?json({ok:true,status:updated.status}):json({code:'artwork_erased'},409);
 }
 if(d.action==='quote-status'){
   if(!['draft','issued','accepted','declined','withdrawn'].includes(d.status||''))return err('Invalid quote status');
   if(d.status==='accepted'){
     const row=await env.DB.prepare(decisionQuoteSQL).bind(d.quoteId||'',d.id).first<QuoteForDecision>();
     if(!row)return err('Quote not found',404);
     if(row.delivery_status==='accepted')return json({ok:true,status:'accepted'});
     const result=await decideQuote(env.DB,request,row,quoteInventory(row),'accepted','staff');
     return result.http===200?json({ok:true,status:'accepted'}):json(result,result.http);
   }
   if(d.status==='declined'||d.status==='withdrawn')
     return await withdrawOffer(env.DB,d.id,d.quoteId||'')?json({ok:true,status:'withdrawn'}):json({code:'quote_closed'},409);
   const result=await env.DB.prepare("UPDATE quotes SET status=? WHERE id=? AND enquiry_id=? AND status IN ('draft','issued') AND NOT EXISTS (SELECT 1 FROM quote_deliveries WHERE quote_id=quotes.id)")
     .bind(d.status,d.quoteId||'',d.id).run();
   return result.meta.changes?json({ok:true,status:d.status}):json({code:'quote_closed'},409);
 }
 if(d.action==='quote'){
  const brief=savedBrief(enquiry.service,enquiry.design,enquiry.file_name||'');
  const reward=savedOffer(brief);
  if(!Array.isArray(d.items)||!d.items.length||d.items.length>(reward?51:50))return err('Add at least one quote item');
  const items=d.items.map(x=>({description:String(x.description||'').trim().slice(0,300),quantity:Number(x.quantity),price:Number(x.price),necklaceRef:x.necklaceRef}));
  if(items.some(x=>!x.description||!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>100000||!Number.isFinite(x.price)||x.price>10000000||Math.abs(x.price*100-Math.round(x.price*100))>0.00001))return err('Invalid quote item');
  const delivery=Number(d.deliveryMinor??0),validUntil=String(d.validUntil||'');if(!Number.isSafeInteger(delivery)||delivery<0||delivery>1000000000||!validDate(validUntil))return err('Invalid quote details');
  const language=d.language==='ar'?'ar':'en';let revisionOf:string|null=null;
  const metres=reward?.giftSku?d.deliveryDistanceM??null:null;
  if(!validOfferQuote(items,reward,delivery,metres))return json({code:'offer_mismatch'},400);
  const prepared=prepareChainQuote(brief,items,d.necklaceQuantities);
  if(!prepared)return json({error:language==='ar'?'حدّد عدد القلائد لكل تصميم في العرض.':'Confirm the number of necklaces offered for each design.',reason:'necklace_quantities'},400);
  if(d.revisionOf){const original=await env.DB.prepare('SELECT id FROM quotes WHERE id=? AND enquiry_id=?').bind(d.revisionOf,d.id).first();if(!original)return err('Original quote not found',404);revisionOf=d.revisionOf;}
  const id=crypto.randomUUID();
  const draft=env.DB.prepare(`INSERT INTO quotes (id,enquiry_id,currency,items,terms,status,created_at,language,valid_until,delivery_minor,revision_of,chain_requirements,delivery_distance_m)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM enquiry_artwork_erasures WHERE enquiry_id=?)`)
    .bind(id,d.id,'QAR',JSON.stringify(prepared.items),String(d.terms||'').slice(0,5000),'draft',Date.now(),language,validUntil,delivery,revisionOf,prepared.requirements===null?null:JSON.stringify(prepared.requirements),metres,d.id);
  const [saved]=(await env.DB.batch([...closeLegacyOffers(env.DB,d.id),draft])).slice(-1);
  return saved.meta.changes?json({id},201):json({code:'artwork_erased'},409);
 }
 return err('Invalid action');}catch{return err('Unable to save',500)}
}
