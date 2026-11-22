import { deliverQuoteMail, lookupQuoteMail, MailNotAccepted, tokenHash, type Mail, type QuoteMailSettings } from './quote-mail';

export const reminderWindow = 48 * 60 * 60 * 1000;
export const reminderLease = 15 * 60 * 1000;
const batchSize = 8;
type Candidate = {id:string; email:string; name:string; items:string; language:string; delivery_minor:number; expires_at:number};
type Counts = {sent:number; failed:number; uncertain:number; skipped:number; more:boolean};
type ReminderMail = {to:string; subject:string; beforeToken:string; afterToken:string};
type Attempt = {quote_id:string; status:string; attempts:number; attempted_at:number; token_hash:string; mail_template:string|null; gateway_scope:string|null; expires_at:number};
export const quoteSources = 'FROM quote_deliveries d JOIN quotes q ON q.id=d.quote_id JOIN enquiries e ON e.id=q.enquiry_id';
export const openQuote = `d.status='sent' AND d.sent_at IS NOT NULL AND d.responded_at IS NULL
  AND q.status='issued' AND e.status IN ('new','reviewing','quoted')
  AND NOT EXISTS (SELECT 1 FROM quotes other JOIN quote_deliveries sibling ON sibling.quote_id=other.id
    WHERE other.enquiry_id=e.id AND (sibling.status='accepted' OR
      (other.revision_of IS NOT NULL AND sibling.status IN ('sending','uncertain'))))`;
const due = `${openQuote} AND d.expires_at>? AND d.expires_at<=?`;
const unclaimed = 'NOT EXISTS (SELECT 1 FROM quote_reminders r WHERE r.quote_id=q.id)';
const mailKey = (id:string) => 'quote-reminder/' + id;
export const gatewayScope = (config:QuoteMailSettings) => tokenHash(JSON.stringify([config.gateway,config.from,config.key]));

export function quoteTotalMinor(items:string, delivery:number) {
  return (JSON.parse(items) as {quantity:number; price:number}[]).reduce(
    (sum,item) => sum + Math.round(item.quantity * Math.round(item.price * 100)), delivery);
}

async function reminderToken(quoteId:string, linkKey:string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw',encoder.encode(linkKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes = await crypto.subtle.sign('HMAC',key,encoder.encode('dukaan:reminder-link:v1/' + quoteId));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}

function mailTemplate(quote:Candidate, config:QuoteMailSettings): ReminderMail {
  const ar = quote.language === 'ar', locale = ar ? 'ar-QA-u-nu-arab' : 'en-GB';
  const total = new Intl.NumberFormat(locale,{style:'currency',currency:'QAR',currencyDisplay:ar?'symbol':'code'}).format(quoteTotalMinor(quote.items,quote.delivery_minor)/100);
  const deadline = new Intl.DateTimeFormat(locale,{calendar:'gregory',timeZone:'Asia/Qatar',dateStyle:'full',timeStyle:'short'}).format(quote.expires_at);
  const body = ar ? `مرحباً ${quote.name}،\n\nعرض السعر رقم ${quote.id} بإجمالي ${total} بانتظار ردّك.\nينتهي العرض في ${deadline} بتوقيت الدوحة.\n\nيمكنك مراجعة العرض والموافقة عليه أو طلب تعديل عبر الرابط التالي.` :
    `Hello ${quote.name},\n\nYour quote ${quote.id} for ${total} is awaiting your response.\nIt expires on ${deadline} (Doha time).\n\nUse this link to review the quote, approve it or request changes.`;
  return {to:quote.email,subject:ar?'تذكير بقرب انتهاء عرض السعر من '+config.name:'Your quote from '+config.name+' expires soon',
    beforeToken:body+'\n'+config.base+'/site/quote.html#',afterToken:'\n\n'+config.name};
}
const compose = (template:ReminderMail, token:string): Mail =>
  ({to:template.to,subject:template.subject,text:template.beforeToken+token+template.afterToken});

async function dispatch(db:D1Database, config:QuoteMailSettings, id:string, attempt:number, mail:Mail) {
  let providerId:string;
  try {
    providerId = await deliverQuoteMail(config,mailKey(id),mail);
  } catch (error) {
    const status = error instanceof MailNotAccepted ? 'failed' : 'uncertain';
    await db.prepare("UPDATE quote_reminders SET status=? WHERE quote_id=? AND status='sending' AND attempts=?")
      .bind(status,id,attempt).run();
    return status;
  }
  await db.prepare("UPDATE quote_reminders SET status='sent',sent_at=?,provider_id=?,mail_template=NULL WHERE quote_id=? AND status='sending' AND attempts=?")
    .bind(Date.now(),providerId,id,attempt).run();
  return 'sent' as const;
}

export async function processQuoteReminders(db:D1Database, config:QuoteMailSettings, now:number, linkKey:string): Promise<Counts> {
  const stale = await db.prepare("UPDATE quote_reminders SET status='uncertain' WHERE status='sending' AND attempted_at<?")
    .bind(now-reminderLease).run();
  const counts = {sent:0, failed:0, uncertain:stale.meta.changes, skipped:0, more:false};
  const candidates = await db.prepare(`SELECT q.id,e.email,e.name,q.items,q.language,q.delivery_minor,d.expires_at
    ${quoteSources} WHERE ${due} AND ${unclaimed} ORDER BY d.expires_at,q.id LIMIT ?`)
    .bind(now,now+reminderWindow,batchSize+1).all<Candidate>();
  counts.more = candidates.results.length>batchSize;
  const scope = await gatewayScope(config);
  for (const quote of candidates.results.slice(0,batchSize)) {
    const token = await reminderToken(quote.id,linkKey), hash = await tokenHash(token);
    const template = mailTemplate(quote,config), check = Date.now();
    const claim = await db.prepare(`INSERT INTO quote_reminders (quote_id,token_hash,status,attempted_at,mail_template,gateway_scope)
      SELECT q.id,?,'sending',?,?,? ${quoteSources} WHERE q.id=? AND ${due} AND ${unclaimed} ON CONFLICT(quote_id) DO NOTHING`)
      .bind(hash,check,JSON.stringify(template),scope,quote.id,check,check+reminderWindow).run();
    if (!claim.meta.changes) { counts.skipped++; continue; }
    if (Date.now()>=quote.expires_at) {
      await db.prepare("DELETE FROM quote_reminders WHERE quote_id=? AND status='sending' AND attempts=1 AND token_hash=?").bind(quote.id,hash).run();
      counts.skipped++;
      continue;
    }
    counts[await dispatch(db,config,quote.id,1,compose(template,token))]++;
  }
  return counts;
}

export type TeamReminderAction = 'retry-reminder' | 'check-reminder';
type ActionResult = {outcome:string; http:number};
const result = (outcome:string,http=200):ActionResult => ({outcome,http});

export async function actOnReminder(db:D1Database,config:QuoteMailSettings,linkKey:string,action:TeamReminderAction,
  enquiryId:string,quoteId:string,expectedAttempt:number):Promise<ActionResult> {
  const row = await db.prepare(`SELECT r.*,d.expires_at ${quoteSources} JOIN quote_reminders r ON r.quote_id=q.id WHERE q.id=? AND e.id=?`)
    .bind(quoteId,enquiryId).first<Attempt>();
  if (!row) return result('unavailable',404);
  if (row.status==='sent') return result('already_sent');
  if (row.attempts!==expectedAttempt) return result('changed',409);
  const stale = Date.now()-reminderLease;
  if (row.status==='sending' && row.attempted_at>=stale) return result('in_progress',409);
  const sameGateway = row.gateway_scope===await gatewayScope(config);
  if (action==='check-reminder') {
    if (row.status==='failed') return result('failed');
    if (row.gateway_scope && !sameGateway) return result('original_setup',409);
    const receipt = await lookupQuoteMail(config,mailKey(quoteId));
    const accepted = receipt.status==='accepted';
    if (!accepted && (receipt.status!=='not_accepted' || !sameGateway || !row.mail_template)) return result('unconfirmed');
    // Receipt lookup is read-only at the gateway, including for historical reminders with only a token hash.
    const change = await db.prepare(`UPDATE quote_reminders SET status=?,provider_id=?,sent_at=?,
      mail_template=CASE WHEN ? THEN NULL ELSE mail_template END WHERE quote_id=? AND attempts=?
      AND (status='uncertain' OR (status='sending' AND attempted_at<?))`)
      .bind(accepted?'sent':'failed',accepted?receipt.id:null,accepted?Date.now():null,accepted?1:0,quoteId,expectedAttempt,stale).run();
    return change.meta.changes ? result(accepted?'confirmed_sent':'confirmed_failed') : result('changed',409);
  }

  if (row.status!=='failed') return result('check_first',409);
  if (!sameGateway || !row.mail_template || !linkKey) return result('original_setup',409);
  const token = await reminderToken(quoteId,linkKey);
  if (await tokenHash(token)!==row.token_hash) return result('original_setup',409);
  const mail = compose(JSON.parse(row.mail_template) as ReminderMail,token);
  const now=Date.now();
  const claim = await db.prepare(`UPDATE quote_reminders SET status='sending',attempts=attempts+1,attempted_at=?
    WHERE quote_id=? AND status='failed' AND attempts=? AND EXISTS (
      SELECT 1 ${quoteSources} WHERE q.id=quote_reminders.quote_id AND e.id=? AND ${due})`)
    .bind(now,quoteId,expectedAttempt,enquiryId,now,now+reminderWindow).run();
  if (!claim.meta.changes) return result('changed_or_closed',409);
  if (Date.now()>=row.expires_at) {
    await db.prepare("UPDATE quote_reminders SET status='failed',attempts=?,attempted_at=? WHERE quote_id=? AND status='sending' AND attempts=?")
      .bind(row.attempts,row.attempted_at,quoteId,row.attempts+1).run();
    return result('changed_or_closed',409);
  }
  return result(await dispatch(db,config,quoteId,row.attempts+1,mail));
}

export async function recordReminderRun(db:D1Database,checked:number,status:string,counts:Counts) {
  await db.prepare(`INSERT INTO quote_reminder_runs (id,checked_at,status,sent,uncertain,failed) VALUES (1,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET checked_at=excluded.checked_at,status=excluded.status,sent=excluded.sent,
    uncertain=excluded.uncertain,failed=excluded.failed WHERE excluded.checked_at>=quote_reminder_runs.checked_at`)
    .bind(checked,status,counts.sent,counts.uncertain,counts.failed).run();
}
export const lastReminderRun = (db:D1Database) => db.prepare('SELECT checked_at,status,sent,uncertain,failed FROM quote_reminder_runs WHERE id=1').first();
