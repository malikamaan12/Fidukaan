import {deliverQuoteMail,lookupQuoteMail,MailNotAccepted,type Mail,type QuoteMailSettings} from './quote-mail';
import {gatewayScope} from './quote-reminders';
import {reject} from './partner-data';
import type {PayoutStatus} from './partner-payouts';

type Event = PayoutStatus;
export type PayoutMailState = 'pending' | 'sending' | 'uncertain' | 'failed' | 'sent';
type Outcome = 'failed' | 'uncertain' | 'sent';
type Notice = {
  request_id:string; event:Event; partner_name:string; recipient:string; locale:string;
  amount_minor:number; available_minor:number; reserved_minor:number; paid_minor:number;
  reason:string|null; reference:string|null; created_at:number;
  mail_state:PayoutMailState; attempts:number; mail_payload:string|null; may_post:number;
};
type Envelope = Mail & {from:string; idempotency_key:string};
type Counts = {sent:number; failed:number; uncertain:number; more:boolean};

const leaseMs = 2 * 60 * 1000;
const minute = 60 * 1000;
const titles:Record<Event,[string,string]> = {
  requested:['New payout request','طلب دفع جديد'],
  approved:['Payout request approved','اعتُمِد طلب الدفع'],
  declined:['Payout request declined','رُفض طلب الدفع'],
  paid:['Payout recorded','سُجّلت الدفعة']
};

function mailKey(row:Notice) {
  return 'payout/' + row.request_id + '/' + row.event;
}

function message(row:Notice,config:QuoteMailSettings):Envelope {
  const staff = row.event === 'requested';
  const arFirst = !staff && row.locale === 'ar';
  const route = config.base + (staff ? '/dashboard/partners?view=payouts' :
    '/partners'+(arFirst?'?lang=ar':'')+'#/partners/payouts');
  const business = config.name.replace(/[\r\n]/g,' ').trim();
  function block(ar:boolean) {
    const language = ar ? 'ar-QA-u-nu-arab' : 'en-GB';
    const fmt = new Intl.NumberFormat(language,{minimumFractionDigits:2,maximumFractionDigits:2});
    const money = (value:number) => ar ? fmt.format(value/100)+' ر.ق.' : 'QAR '+fmt.format(value/100);
    const time = new Intl.DateTimeFormat(language,{calendar:'gregory',dateStyle:'long',timeStyle:'short',timeZone:'Asia/Qatar'}).format(row.created_at);
    const introductions:Record<Event,string> = ar ? {
      requested:'قدّم '+row.partner_name+' طلب دفع. يمكنك مراجعته من مساحة الفريق.',
      approved:'اعتُمِد طلب الدفع الخاص بك، والمبلغ محجوز للتحويل.',
      declined:'رُفض طلب الدفع الخاص بك وأُتيح المبلغ للسحب مجدداً.',
      paid:'سجّل الفريق إتمام التحويل الخارجي لطلب الدفع الخاص بك.'
    } : {
      requested:row.partner_name+' submitted a payout request. You can review it in the team workspace.',
      approved:'Your payout request was approved. The amount is held for transfer.',
      declined:'Your payout request was declined. The amount is available to withdraw again.',
      paid:'The team recorded a completed external transfer for your payout request.'
    };
    return [
      titles[row.event][ar ? 1 : 0], '',
      ...(!staff ? [ar?'مرحباً '+row.partner_name+'،':'Hello '+row.partner_name+',',''] : []),
      introductions[row.event], '',
      (ar?'رقم طلب الدفع':'Payout request ID')+' — '+row.request_id,
      (ar?'المبلغ المطلوب':'Request amount')+' — '+money(row.amount_minor),
      (ar?'الرصيد المتاح للسحب':'Available balance')+' — '+money(row.available_minor),
      (ar?'المبلغ المحجوز لطلبات الدفع':'Held for payout requests')+' — '+money(row.reserved_minor),
      (ar?'إجمالي المبالغ المدفوعة':'Total paid')+' — '+money(row.paid_minor),
      (ar?'بتوقيت الدوحة':'Doha time')+' — '+time,
      ...(row.reason ? [(ar?'سبب الرفض':'Reason for decline')+' — '+row.reason] : []),
      ...(row.reference ? [(ar?'مرجع التحويل الخارجي':'External transfer reference')+' — '+row.reference] : []),
      '', staff ? (ar?'سجّل الدخول إلى مساحة الفريق لمراجعة الطلب.':'Sign in to the team workspace to review the request.') :
        (ar?'سجّل الدخول إلى بوابة الشركاء لعرض سجل دفعاتك.':'Sign in to your partner portal to view your payout history.'),
      route
    ].join('\n');
  }
  const [en,ar] = titles[row.event];
  return {from:config.from,to:row.recipient,subject:(arFirst?ar+' | '+en:en+' | '+ar)+' · '+business,
    text:block(arFirst)+'\n\n──────────\n\n'+block(!arFirst)+'\n\n'+business,idempotency_key:mailKey(row)};
}

// SQL parameters 1–3 are the current time, gateway/sender scope and (optional) current admin address.
const maySend = "(n.event<>'requested' OR ?3 IS NULL OR lower(trim(n.recipient))=lower(?3))";
export const awaitingApprovalEmail = `EXISTS (SELECT 1 FROM payout_notifications prior
  WHERE prior.request_id=n.request_id AND lower(trim(prior.recipient))=lower(trim(n.recipient))
    AND prior.mail_state<>'sent' AND prior.event='approved' AND n.event IN ('paid','declined'))`;
const eligible = `
  length(trim(COALESCE(n.recipient,'')))>0 AND (
    (n.mail_state='pending' AND n.attempts=0 AND n.gateway_scope IS NULL AND n.mail_payload IS NULL AND ${maySend})
    OR (n.gateway_scope=?2 AND n.mail_payload IS NOT NULL AND (
      (n.mail_state='failed' AND ${maySend}) OR n.mail_state='uncertain'
      OR (n.mail_state='sending' AND n.attempted_at<=?1-${leaseMs})))
  )
  AND NOT ${awaitingApprovalEmail}`;
const due = 'n.next_attempt_at<=?1 AND ' + eligible;

function candidates(db:D1Database, now:number, scope:string, admin:string|null, requestId:string|undefined, limit:number, checkOnly:boolean) {
  const values:(string|number|null)[] = [now,scope,admin];
  const filter = requestId ? ' AND n.request_id=?4' : '';
  if (requestId) values.push(requestId);
  values.push(limit);
  // Each eligible row competes by its due time, so a stream of new notices cannot starve an old retry.
  const order = checkOnly ? '' : ` ORDER BY CASE WHEN n.mail_state='sending' THEN n.attempted_at+${leaseMs}
    WHEN n.next_attempt_at=0 THEN n.created_at ELSE n.next_attempt_at END, n.created_at,n.request_id,n.event`;
  const select = checkOnly ? '1 AS due' : 'n.*, '+maySend+' AS may_post';
  return db.prepare(`SELECT ${select} FROM payout_notifications n WHERE ${due}${filter}${order} LIMIT ?${values.length}`).bind(...values);
}

async function finish(db:D1Database,row:Notice,attempt:number,status:Outcome,id:string|null=null):Promise<Outcome|null> {
  const now=Date.now();
  const delay=minute * Math.min(60,2**Math.min(6,attempt-1));
  const result=await db.prepare(`UPDATE payout_notifications SET mail_state=?,next_attempt_at=?,provider_id=?,sent_at=?
    WHERE request_id=? AND event=? AND mail_state='sending' AND attempts=?`)
    .bind(status,status==='sent'?0:now+delay,id,status==='sent'?now:null,row.request_id,row.event,attempt).run();
  return result.meta.changes ? status : null;
}

function savedMessage(payload:string,row:Notice,config:QuoteMailSettings):Mail|null {
  try {
    const value:Envelope=JSON.parse(payload);
    if (value.from===config.from && value.to===row.recipient && value.idempotency_key===mailKey(row) &&
        typeof value.subject==='string' && typeof value.text==='string') return {to:value.to,subject:value.subject,text:value.text};
  } catch { /* A missing original payload cannot safely be reconstructed for a retry. */ }
  return null;
}

async function processRow(db:D1Database,config:QuoteMailSettings,scope:string,admin:string|null,row:Notice,retryFailed=false):Promise<Outcome|null> {
  const now=Date.now(), attempt=row.attempts+1, key=mailKey(row);
  const payload=row.mail_payload ?? JSON.stringify(message(row,config));
  // Pin the original envelope and acquire the lease before making a gateway request. Include the
  // recipient in the comparison so reassigning an untouched staff notice invalidates an earlier read.
  const claim=await db.prepare(`UPDATE payout_notifications AS n SET mail_state='sending',attempts=attempts+1,
    attempted_at=?1,next_attempt_at=0,gateway_scope=COALESCE(gateway_scope,?2),mail_payload=COALESCE(mail_payload,?4)
    WHERE ${retryFailed ? "n.mail_state='failed' AND "+eligible : due}
      AND n.request_id=?5 AND n.event=?6 AND n.mail_state=?7 AND n.attempts=?8 AND n.recipient=?9`)
    .bind(now,scope,admin,payload,row.request_id,row.event,row.mail_state,row.attempts,row.recipient).run();
  if (!claim.meta.changes) return null;
  if (row.mail_state==='uncertain' || row.mail_state==='sending') {
    const receipt=await lookupQuoteMail(config,key);
    if (receipt.status==='accepted') return finish(db,row,attempt,'sent',receipt.id);
    if (receipt.status!=='not_accepted') return finish(db,row,attempt,'uncertain');
    if (!row.may_post) return finish(db,row,attempt,'failed');
  }
  const mail=savedMessage(payload,row,config);
  if (!mail) return finish(db,row,attempt,'uncertain');
  let id:string;
  try {
    id=await deliverQuoteMail(config,key,mail);
  } catch (error) {
    return finish(db,row,attempt,error instanceof MailNotAccepted?'failed':'uncertain');
  }
  // A storage failure here leaves a leased row. The next worker checks the receipt before any replay.
  return finish(db,row,attempt,'sent',id);
}

export async function retryFailedPayoutNotification(db:D1Database,config:QuoteMailSettings,admin:string,requestId:string,event:Event,attempts:number) {
  const row=await db.prepare('SELECT n.*, 1 AS may_post FROM payout_notifications n WHERE n.request_id=? AND n.event=?')
    .bind(requestId,event).first<Notice>();
  if (!row) return reject('not_found',404);
  if (row.mail_state!=='failed' || row.attempts!==attempts) return {outcome:'changed'};

  // The same atomic claim is used by the scheduled worker. Only this failed attempt may skip its backoff.
  const outcome=await processRow(db,config,await gatewayScope(config),admin,row,true);
  if (outcome) return {outcome};
  const unchanged=await db.prepare("SELECT 1 FROM payout_notifications WHERE request_id=? AND event=? AND mail_state='failed' AND attempts=?")
    .bind(requestId,event,attempts).first();
  if (unchanged) return reject('retry_unavailable',409);
  return {outcome:'changed'};
}

export async function dispatchPayoutNotifications(db:D1Database,config:QuoteMailSettings|null,requestId?:string,adminEmail?:string):Promise<Counts> {
  const counts:Counts={sent:0,failed:0,uncertain:0,more:false};
  if (!config) return counts;
  const scope=await gatewayScope(config);
  const admin=adminEmail===undefined ? null : adminEmail.trim();
  let budget=requestId?4:8;
  while (budget>0) {
    const {results}=await candidates(db,Date.now(),scope,admin,requestId,Math.min(3,budget),false).all<Notice>();
    if (!results.length) break;
    budget-=results.length;
    const batch=await Promise.allSettled(results.map(row=>processRow(db,config,scope,admin,row)));
    // Finish the independent rows before reporting an unavailable database to the caller.
    for (const result of batch) {
      if (result.status==='rejected') throw result.reason;
      if (result.value) counts[result.value]++;
    }
  }
  counts.more=!!await candidates(db,Date.now(),scope,admin,requestId,1,true).first();
  return counts;
}
