import {integer,pageNumber,pageSize,reject,uuid,type Input} from './partner-data';
import type {PayoutStatus} from './partner-payouts';
import {awaitingApprovalEmail,retryFailedPayoutNotification,type PayoutMailState} from './payout-mail';
import {payoutAdminEmail,payoutMailSettings} from './payout-notice-delivery';
import {gatewayScope} from './quote-reminders';

type Status = 'pending' | 'sent' | 'failed';
type DeliveryRow = {
  request_id:string; event:PayoutStatus; partner_name:string; recipient:string; amount_minor:number; available_minor:number;
  created_at:number; attempted_at:number|null; sent_at:number|null; attempts:number; mail_state:PayoutMailState;
  gateway_scope:string|null; has_payload:number; waiting_for_approval:number;
};

const filters = {
  all:'',
  pending:"WHERE n.mail_state IN ('pending','sending','uncertain')",
  sent:"WHERE n.mail_state='sent'",
  failed:"WHERE n.mail_state='failed'"
};
const group = (state:PayoutMailState):Status => state==='sent' || state==='failed' ? state : 'pending';

function retryBlock(row:DeliveryRow,scope:string|null,admin:string) {
  if (row.mail_state!=='failed') return null;
  if (!scope) return 'sender';
  if (scope!==row.gateway_scope || !row.has_payload) return 'gateway';
  if (!row.recipient.trim() || (row.event==='requested' && row.recipient.trim().toLowerCase()!==admin.toLowerCase())) return 'recipient';
  return row.waiting_for_approval ? 'earlier' : null;
}

export async function listPayoutEmails(db:D1Database,request:Request) {
  const url=new URL(request.url), page=pageNumber(url,'page');
  const filter=url.searchParams.get('status')??'all';
  if (!Object.hasOwn(filters,filter)) return reject('invalid_field',400,'status');
  const status=filter as keyof typeof filters;
  const config=payoutMailSettings(request), admin=payoutAdminEmail();
  const scope=config ? await gatewayScope(config) : null;
  const [totals,rows]=await db.batch([
    db.prepare('SELECT mail_state,COUNT(*) AS count FROM payout_notifications GROUP BY mail_state'),
    db.prepare(`SELECT n.request_id,n.event,n.partner_name,n.recipient,n.amount_minor,n.available_minor,n.created_at,
      n.attempted_at,n.sent_at,n.attempts,n.mail_state,n.gateway_scope,n.mail_payload IS NOT NULL AS has_payload,
      CASE WHEN n.mail_state='failed' THEN ${awaitingApprovalEmail} ELSE 0 END AS waiting_for_approval
      FROM payout_notifications n ${filters[status]} ORDER BY n.created_at DESC,n.rowid DESC LIMIT ? OFFSET ?`)
      .bind(pageSize,page*pageSize)
  ]);
  const counts={pending:0,sent:0,failed:0};
  for (const row of totals.results as {mail_state:PayoutMailState;count:number}[]) counts[group(row.mail_state)]+=row.count;
  const total=status==='all' ? counts.pending+counts.sent+counts.failed : counts[status];
  const items=(rows.results as DeliveryRow[]).map(row=>{
    const block=retryBlock(row,scope,admin);
    return {requestId:row.request_id,event:row.event,partnerName:row.partner_name,recipient:row.recipient,
      amountMinor:row.amount_minor,availableMinor:row.available_minor,createdAt:row.created_at,attemptedAt:row.attempted_at,
      sentAt:row.sent_at,attempts:row.attempts,status:group(row.mail_state),deliveryState:row.mail_state,
      canRetry:row.mail_state==='failed' && block===null,retryBlock:block};
  });
  return {configured:config!==null,counts,status,total,page,pageSize,items};
}

export async function retryPayoutEmail(db:D1Database,request:Request,input:Input) {
  const requestId=uuid(input.requestId,'requestId'), event=input.event;
  if (event!=='requested' && event!=='approved' && event!=='declined' && event!=='paid') return reject('invalid_field',400,'event');
  const attempts=integer(input.attempts,'attempts',Number.MAX_SAFE_INTEGER);
  if (attempts<1) return reject('invalid_field',400,'attempts');
  const config=payoutMailSettings(request);
  if (!config) return reject('mail_unconfigured',409);
  return retryFailedPayoutNotification(db,config,payoutAdminEmail(),requestId,event,attempts);
}
