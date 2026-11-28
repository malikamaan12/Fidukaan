import {env} from 'cloudflare:workers';
import {chainAlertLabels} from './chain-alerts';
import {chainLengthLabels,chainMetals,chainSurfaces} from './necklace-combinations';
import {payoutAdminEmail as staffEmail} from './payout-notice-delivery';
import {deliverQuoteMail,lookupQuoteMail,MailNotAccepted,studioMailSettings,type Mail,type QuoteMailEnvironment,type QuoteMailSettings} from './quote-mail';
import {gatewayScope} from './quote-reminders';

type Outcome='sent'|'failed'|'uncertain';
type Envelope=Mail & {from:string;origin:string;idempotency_key:string};
type Event={id:string;sku:string;combination_key:string;kind:'low'|'sold_out';quantity:number;low_threshold:number|null;created_at:number;
  name_en:string|null;name_ar:string|null;necklace_options:string|null;
  mail_state:'pending'|'sending'|'uncertain'|'failed';attempts:number;mail_payload:string|null};

const settings=(request:Request)=>studioMailSettings(request,env as QuoteMailEnvironment);
export const chainAlertEmailReady=(request:Request)=>Boolean(settings(request)&&staffEmail());
const minute=60000,lease=2*minute;

function createEnvelope(row:Event,config:QuoteMailSettings,owner:string):Envelope {
  const info=chainAlertLabels(row.sku,row.combination_key,row.name_en,row.name_ar,row.necklace_options);
  const title=row.kind==='sold_out'?['Chain sold out','نفدت السلسلة']:['Low chain stock','مخزون السلسلة منخفض'];
  const colours=chainMetals[info.metal as keyof typeof chainMetals],surfaces=chainSurfaces[info.finish as keyof typeof chainSurfaces];
  const route=config.base+'/site/#/admin/inventory';
  function block(i:number){
    const ar=i===1,locale=ar?'ar-QA-u-nu-arab':'en-QA',n=new Intl.NumberFormat(locale);
    const time=new Intl.DateTimeFormat(locale,{calendar:'gregory',dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Qatar'}).format(row.created_at);
    return [title[i],'',
      (ar?'المنتج':'Product')+' — '+info.product[i],
      (ar?'رمز المنتج':'SKU')+' — '+info.sku,
      (ar?'نوع السلسلة':'Chain style')+' — '+info.chain[i],
      (ar?'الطول':'Length')+' — '+chainLengthLabels(info.length)[i],
      (ar?'لون المعدن':'Metal colour')+' — '+(colours?.[i]??info.metal),
      (ar?'التشطيب':'Finish')+' — '+(surfaces?.[i]??info.finish),
      (ar?'الكمية المتبقية':'Remaining pieces')+' — '+n.format(row.quantity),
      (ar?'حد تنبيه انخفاض المخزون':'Low-stock threshold')+' — '+(row.low_threshold===null?(ar?'غير محدّد':'Not set'):n.format(row.low_threshold)),
      (ar?'وقت التسجيل بتوقيت الدوحة':'Recorded in Doha time')+' — '+time,
      '',ar?'راجع مخزون السلاسل في مساحة الفريق.':'Review chain inventory in the team workspace.',route].join('\n');
  }
  return {from:config.from,to:owner,origin:config.base,idempotency_key:'chain-stock/'+row.id,
    subject:title.join(' | ')+' · '+info.sku,text:block(0)+'\n\n'+block(1)};
}

// A pending event acquires its recipient and gateway on the first claim. Subsequent sends require
// that same envelope, origin and active staff address. Receipt lookups can reconcile a retired address.
const recipient=`lower(CASE WHEN json_valid(a.mail_payload) THEN json_extract(a.mail_payload,'$.to') END)=lower(?3)`;
const sameOrigin=`(CASE WHEN json_valid(a.mail_payload) THEN json_extract(a.mail_payload,'$.origin') END)=?4`;
const due=`a.next_attempt_at<=?1 AND a.kind IN ('low','sold_out') AND (
  (a.mail_state='pending' AND a.attempts=0 AND a.gateway_scope IS NULL AND a.mail_payload IS NULL AND ?3 IS NOT NULL)
  OR (a.gateway_scope=?2 AND a.mail_payload IS NOT NULL AND (
    (a.mail_state='failed' AND ${recipient} AND ${sameOrigin}) OR a.mail_state='uncertain'
    OR (a.mail_state='sending' AND a.attempted_at<=?1-${lease}))))`;

async function finish(db:D1Database,id:string,attempt:number,state:Outcome,provider:string|null=null):Promise<Outcome|null> {
  const now=Date.now(),delay=minute*Math.min(60,2**Math.min(6,attempt-1));
  const saved=await db.prepare(`UPDATE shop_chain_alerts SET mail_state=?,next_attempt_at=?,provider_id=?,sent_at=?
    WHERE id=? AND mail_state='sending' AND attempts=?`)
    .bind(state,state==='sent'?0:now+delay,provider,state==='sent'?now:null,id,attempt).run();
  return saved.meta.changes?state:null;
}

async function sendEvent(db:D1Database,config:QuoteMailSettings,scope:string,owner:string|null,row:Event):Promise<Outcome|null> {
  const key='chain-stock/'+row.id,attempt=row.attempts+1;
  if(row.mail_payload===null&&!owner)return null;
  const payload=row.mail_payload??JSON.stringify(createEnvelope(row,config,owner!));
  const claim=await db.prepare(`UPDATE shop_chain_alerts AS a SET mail_state='sending',attempted_at=?1,attempts=attempts+1,
    next_attempt_at=0,gateway_scope=COALESCE(gateway_scope,?2),mail_payload=COALESCE(mail_payload,?5)
    WHERE ${due} AND a.id=?6 AND a.attempts=?7 AND a.mail_state=?8`)
    .bind(Date.now(),scope,owner,config.base,payload,row.id,row.attempts,row.mail_state).run();
  if(!claim.meta.changes)return null;
  if(row.mail_state==='sending'||row.mail_state==='uncertain'){
    const receipt=await lookupQuoteMail(config,key);
    if(receipt.status==='accepted')return finish(db,row.id,attempt,'sent',receipt.id);
    if(receipt.status!=='not_accepted')return finish(db,row.id,attempt,'uncertain');
  }
  let mail:Envelope;
  try {mail=JSON.parse(payload);}catch{return finish(db,row.id,attempt,'failed');}
  const currentOwner=staffEmail();
  if(!currentOwner || mail?.to?.toLowerCase()!==currentOwner.toLowerCase() || mail.origin!==config.base || mail.from!==config.from ||
    mail.idempotency_key!==key || typeof mail.subject!=='string' || typeof mail.text!=='string')return finish(db,row.id,attempt,'failed');
  let provider:string;
  try {provider=await deliverQuoteMail(config,key,{to:mail.to,subject:mail.subject,text:mail.text});}
  catch(error){return finish(db,row.id,attempt,error instanceof MailNotAccepted?'failed':'uncertain');}
  // If this write fails, a later claim checks the gateway receipt before replaying the pinned envelope.
  return finish(db,row.id,attempt,'sent',provider);
}

export async function processChainAlertMail(db:D1Database,request:Request,source?:string) {
  const config=settings(request),owner=staffEmail()||null;
  const counts={enabled:!!config&&!!owner,sent:0,failed:0,uncertain:0,more:false};
  if(!config)return counts;
  const scope=await gatewayScope(config),limit=source===undefined?4:2;
  const rows=await db.prepare(`SELECT a.id,a.combination_key,a.kind,a.quantity,a.low_threshold,a.created_at,a.mail_state,a.attempts,a.mail_payload,
    COALESCE(v.sku,a.sku_key) AS sku,v.name_en,v.name_ar,v.necklace_options
    FROM shop_chain_alerts a LEFT JOIN shop_product_versions v ON v.sku_key=a.sku_key AND v.revision=a.catalogue_revision
    WHERE ${due}${source===undefined?'':' AND a.source=?5'}
    ORDER BY CASE WHEN a.mail_state='sending' THEN a.attempted_at+${lease} WHEN a.next_attempt_at=0 THEN a.created_at ELSE a.next_attempt_at END,
      a.created_at,a.id LIMIT ${limit+1}`).bind(Date.now(),scope,owner,config.base,...(source===undefined?[]:[source])).all<Event>();
  counts.more=rows.results.length>limit;
  const results=await Promise.allSettled(rows.results.slice(0,limit).map(row=>sendEvent(db,config,scope,owner,row)));
  for(const item of results){if(item.status==='rejected')throw item.reason;if(item.value)counts[item.value]++;}
  return counts;
}

export async function notifyAfterChainStock(db:D1Database,request:Request,source?:string) {
  try {await processChainAlertMail(db,request,source);}
  catch {console.warn('Chain stock notification delivery deferred to the next inventory check.');}
}
