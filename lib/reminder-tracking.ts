import { gatewayScope, openQuote, quoteSources, quoteTotalMinor, reminderLease, reminderWindow } from './quote-reminders';
import type { QuoteMailSettings } from './quote-mail';

export type ReminderBucket = 'pending'|'sent'|'failed';
type Row = {id:string; enquiry_id:string; name:string; service:string; language:string; items:string; delivery_minor:number;
  expires_at:number; due_at:number; attempted_at:number|null; reminder_sent_at:number|null; attempts:number; detail:string;
  response_open:number; has_template:number; gateway_scope:string|null};

export async function reminderTracking(db:D1Database,config:QuoteMailSettings|null,bucket:ReminderBucket|null,service:string,page:number,now:number) {
  const pageSize=10;
  // Include every attempted reminder in history, plus future and currently due reminders for open quotes.
  const tracked=`WITH offers AS (
    SELECT q.id,q.enquiry_id,q.language,q.items,q.delivery_minor,e.name,e.service,d.expires_at,
      MAX(d.sent_at,d.expires_at-${reminderWindow}) AS due_at,r.status,r.attempted_at,
      r.sent_at AS reminder_sent_at,COALESCE(r.attempts,0) AS attempts,r.mail_template IS NOT NULL AS has_template,r.gateway_scope,
      (${openQuote} AND d.expires_at>?1) AS response_open
    ${quoteSources} LEFT JOIN quote_reminders r ON r.quote_id=q.id ${service?'WHERE e.service=?2':''}
  ), tracked AS (
    SELECT *,CASE WHEN status='sent' THEN 'sent' WHEN status='failed' THEN 'failed' ELSE 'pending' END AS bucket,
      CASE WHEN status='sending' AND attempted_at < ?1-${reminderLease} THEN 'uncertain'
           WHEN status IS NOT NULL THEN status WHEN due_at>?1 THEN 'scheduled' ELSE 'due' END AS detail
    FROM offers WHERE status IS NOT NULL OR response_open
  )`;
  const params:(number|string)[]=service?[now,service]:[now];
  const counts=db.prepare(tracked+' SELECT bucket,COUNT(*) AS count FROM tracked GROUP BY bucket').bind(...params);
  const statements=[counts];
  if (bucket) {
    const order=bucket==='pending'?"CASE detail WHEN 'uncertain' THEN 0 WHEN 'sending' THEN 1 ELSE 2 END,expires_at ASC":
      bucket==='sent'?'reminder_sent_at DESC':'attempted_at DESC';
    statements.push(db.prepare(tracked+` SELECT id,enquiry_id,name,service,language,items,delivery_minor,expires_at,due_at,
      attempted_at,reminder_sent_at,attempts,detail,response_open,has_template,gateway_scope FROM tracked
      WHERE bucket=? ORDER BY ${order},id LIMIT ? OFFSET ?`).bind(...params,bucket,pageSize,page*pageSize));
  }
  const [groups,rows]=await db.batch(statements);
  const totals={pending:0,sent:0,failed:0};
  for (const item of groups.results as {bucket:ReminderBucket;count:number}[]) totals[item.bucket]=item.count;
  const current=config?await gatewayScope(config):null;
  return {counts:totals,page,pageSize,ready:!!config,rows:((rows?.results||[]) as Row[]).map(row=>{
    const sameGateway=!!current && row.gateway_scope===current;
    let action:string|null=null, reason:string|null=null;
    if (!config && (row.detail==='scheduled' || row.detail==='due')) reason='email_setup';
    if (row.detail==='failed') {
      if (!row.response_open || row.due_at>now) reason='closed';
      else if (!config) reason='email_setup';
      else if (!row.has_template || !sameGateway) reason='original_setup';
      else action='retry-reminder';
    }
    if (row.detail==='uncertain') {
      if (!config) reason='email_setup';
      else if (row.gateway_scope && !sameGateway) reason='original_setup';
      else action='check-reminder';
    }
    return {quoteId:row.id,enquiryId:row.enquiry_id,name:row.name,service:row.service,language:row.language,
      totalMinor:quoteTotalMinor(row.items,row.delivery_minor),detail:row.detail,dueAt:row.due_at,expiresAt:row.expires_at,
      lastAttemptAt:row.attempted_at,sentAt:row.reminder_sent_at,attempts:row.attempts,action,reason};
  })};
}
