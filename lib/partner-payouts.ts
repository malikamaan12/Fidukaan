import { accountById, integer, pageNumber, pageSize, reject, stringField, uuid, type Input } from './partner-data';

export type PayoutStatus = 'requested' | 'approved' | 'declined' | 'paid';
type Filter = PayoutStatus | 'open' | 'all';
export type PayoutRow = {
  id:string; partner_id:string; amount_minor:number; status:PayoutStatus; requested_at:number; approved_at:number|null;
  declined_at:number|null; decline_reason:string; paid_at:number|null; reference:string|null; entry_id:string|null;
  payout_method:string; payout_contact:string; partner_name:string; role:string
};

export const ledgerBalance = "COALESCE(SUM(CASE kind WHEN 'earning' THEN amount_minor WHEN 'adjustment' THEN amount_minor WHEN 'payout' THEN -amount_minor ELSE 0 END),0)";
const requestsAndPayments = 'partner_payout_requests r LEFT JOIN partner_entries p ON p.payout_request_id=r.id';
const held = "r.status IN ('requested','approved') AND p.id IS NULL";

// A linked, immutable payment both releases its hold and marks the request paid in the very same insert.
const heldTotal = (account:'a.id'|'?') =>
  `(SELECT COALESCE(SUM(r.amount_minor),0) FROM ${requestsAndPayments} WHERE r.partner_id=${account} AND ${held})`;
export const reservedTotal = heldTotal('?');
const available = `((SELECT ${ledgerBalance} FROM partner_entries WHERE partner_id=a.id) - ${heldTotal('a.id')})`;
const effectiveStatus = "CASE WHEN p.id IS NOT NULL THEN 'paid' ELSE r.status END";
const projection = `r.id,r.partner_id,r.amount_minor,${effectiveStatus} AS status,
  r.payout_method,r.payout_contact,r.requested_at,r.approved_at,r.declined_at,r.decline_reason,
  p.created_at AS paid_at,p.reference,p.id AS entry_id,a.name AS partner_name,a.role`;
const accountJoin = `${requestsAndPayments} JOIN partner_accounts a ON a.id=r.partner_id`;

function payoutDto(row:PayoutRow) {
  return {id:row.id,partnerId:row.partner_id,partnerName:row.partner_name,role:row.role,
    amountMinor:row.amount_minor,status:row.status,requestedAt:row.requested_at,approvedAt:row.approved_at,
    paidAt:row.paid_at,declinedAt:row.declined_at,declineReason:row.decline_reason,reference:row.reference,
    entryId:row.entry_id,payoutMethod:row.payout_method,payoutContact:row.payout_contact};
}
function payoutStatements(db:D1Database,page:number,partnerId?:string,status:Filter='all') {
  const conditions:string[]=[],params:string[]=[];
  if(partnerId){conditions.push('r.partner_id=?');params.push(partnerId);}
  if(status==='open')conditions.push(held);
  else if(status==='paid')conditions.push('p.id IS NOT NULL');
  else if(status!=='all'){conditions.push('r.status=? AND p.id IS NULL');params.push(status);}
  const from=` FROM ${accountJoin}`+(conditions.length?' WHERE '+conditions.join(' AND '):'');
  return [
    db.prepare('SELECT COUNT(*) AS count'+from).bind(...params),
    db.prepare('SELECT '+projection+from+' ORDER BY r.requested_at DESC,r.id DESC LIMIT ? OFFSET ?')
      .bind(...params,pageSize,page*pageSize)
  ] as const;
}
export const accountPayoutStatements=(db:D1Database,id:string,page:number)=>payoutStatements(db,page,id);
export function payoutPage(page:number,count:D1Result<unknown>,rows:D1Result<unknown>) {
  return {page,pageSize,total:(count.results[0] as {count:number}).count,items:(rows.results as PayoutRow[]).map(payoutDto)};
}
export async function payoutQueue(db:D1Database,url:URL) {
  const status=url.searchParams.get('status')??'open';
  if(!['open','all','requested','approved','paid','declined'].includes(status))return reject('invalid_field',400,'status');
  const page=pageNumber(url,'page');
  const statements=[...payoutStatements(db,page,undefined,status as Filter)];
  if(status!=='open')statements.push(payoutStatements(db,0,undefined,'open')[0]);
  const [count,rows,open]=await db.batch(statements);
  return {...payoutPage(page,count,rows),openTotal:((open??count).results[0] as {count:number}).count};
}
function positiveAmount(v:unknown) {
  const amount=integer(v,'amountMinor',Number.MAX_SAFE_INTEGER);
  return amount || reject('invalid_field',400,'amountMinor');
}
function transferReference(v:unknown) {
  const reference=stringField(v,'reference',120);
  return {reference,normalized:reference.normalize('NFKC').toLowerCase()};
}
const mutationResult=(id:string,status:PayoutStatus,created=false,entryId?:string)=>
  ({id,status,created,...(entryId?{entryId}:{})});

// The state transition and its notification share a D1 transaction. changes() belongs
// to the immediately preceding mutation; a replay cannot manufacture a historical alert.
async function recordChange(db:D1Database,change:D1PreparedStatement,requestId:string,event:PayoutStatus,adminEmail='') {
  const timestamp={requested:'r.requested_at',approved:'r.approved_at',declined:'r.declined_at',paid:'p.created_at'}[event];
  const toAdmin=event==='requested';
  const recipient=toAdmin?'?':'a.email',locale=toAdmin?"'en'":'a.locale';
  const reason=event==='declined'?'r.decline_reason':"''",reference=event==='paid'?'p.reference':"''";
  const notice=db.prepare(`INSERT INTO payout_notifications
    (request_id,event,partner_id,partner_name,recipient,locale,amount_minor,available_minor,reserved_minor,paid_minor,reason,reference,created_at)
    SELECT r.id,?,a.id,a.name,${recipient},${locale},r.amount_minor,MAX(0,${available}),${heldTotal('a.id')},
      (SELECT COALESCE(SUM(amount_minor),0) FROM partner_entries WHERE partner_id=a.id AND kind='payout'),
      ${reason},${reference},${timestamp} FROM ${accountJoin} WHERE r.id=? AND changes()=1`)
    .bind(event,...(toAdmin?[adminEmail]:[]),requestId);
  const [result]=await db.batch([change,notice]);
  return result.meta.changes>0;
}

export async function requestPayout(db:D1Database,id:string,input:Input,adminEmail:string) {
  const amount=positiveAmount(input.amountMinor),key=uuid(input.requestKey,'requestKey');
  const requestId=crypto.randomUUID();
  const change=db.prepare(`INSERT OR IGNORE INTO partner_payout_requests
    (id,partner_id,request_key,amount_minor,status,requested_at,payout_method,payout_contact)
    SELECT ?,a.id,?,?,'requested',?,a.payout_method,COALESCE(NULLIF(a.payout_contact,''),a.email)
    FROM partner_accounts a WHERE a.id=? AND a.user_id IS NOT NULL AND ?<=${available}`)
    .bind(requestId,key,amount,Date.now(),id,amount);
  if(await recordChange(db,change,requestId,'requested',adminEmail))return mutationResult(requestId,'requested',true);
  const prior=await db.prepare(`SELECT r.id,r.amount_minor,${effectiveStatus} AS status FROM ${requestsAndPayments}
    WHERE r.partner_id=? AND r.request_key=?`).bind(id,key).first<Pick<PayoutRow,'id'|'amount_minor'|'status'>>();
  if(prior){
    if(prior.amount_minor!==amount)return reject('request_conflict',409,'requestKey');
    return mutationResult(prior.id,prior.status);
  }
  return reject('insufficient_balance',409,'amountMinor');
}

async function reviewRow(db:D1Database,id:string,requestId:string) {
  const row=await db.prepare(`SELECT ${projection} FROM ${accountJoin} WHERE r.id=? AND r.partner_id=?`)
    .bind(requestId,id).first<PayoutRow>();
  return row??reject('not_found',404);
}
export async function reviewPayout(db:D1Database,id:string,input:Input,decision:'approved'|'declined') {
  const requestId=uuid(input.payoutRequestId,'payoutRequestId');
  const now=Date.now();
  let reason='';
  let edit:D1PreparedStatement;
  if(decision==='approved'){
    edit=db.prepare("UPDATE partner_payout_requests SET status='approved',approved_at=? WHERE id=? AND partner_id=? AND status='requested'")
      .bind(now,requestId,id);
  }else{
    reason=stringField(input.reason,'reason',280,false);
    const previous=input.expectedStatus;
    if(previous!==undefined && previous!=='requested' && previous!=='approved')return reject('invalid_field',400,'expectedStatus');
    const state=previous===undefined?"status IN ('requested','approved')":"status=?";
    edit=db.prepare(`UPDATE partner_payout_requests SET status='declined',declined_at=?,decline_reason=?
      WHERE id=? AND partner_id=? AND ${state}
      AND NOT EXISTS (SELECT 1 FROM partner_entries WHERE payout_request_id=partner_payout_requests.id)`)
      .bind(now,reason,requestId,id,...(previous===undefined?[]:[previous]));
  }
  if(await recordChange(db,edit,requestId,decision))return mutationResult(requestId,decision);
  const prior=await reviewRow(db,id,requestId);
  if(decision==='declined' && prior.status==='declined' && prior.decline_reason!==reason)return reject('request_conflict',409,'reason');
  if(prior.status===decision || (decision==='approved' && prior.status==='paid'))return mutationResult(requestId,prior.status);
  return reject('payout_state',409);
}
export async function payRequest(db:D1Database,id:string,input:Input) {
  const requestId=uuid(input.payoutRequestId,'payoutRequestId'),{reference,normalized}=transferReference(input.reference);
  const entryId=crypto.randomUUID(),now=Date.now();
  const change=db.prepare(`INSERT OR IGNORE INTO partner_entries
    (id,partner_id,kind,amount_minor,payout_request_id,reference,reference_key,created_at)
    SELECT ?,r.partner_id,'payout',r.amount_minor,r.id,?,?,? FROM partner_payout_requests r
    WHERE r.id=? AND r.partner_id=? AND r.status='approved'
    AND NOT EXISTS (SELECT 1 FROM partner_entries WHERE payout_request_id=r.id)`)
    .bind(entryId,reference,normalized,now,requestId,id);
  if(await recordChange(db,change,requestId,'paid'))return mutationResult(requestId,'paid',true,entryId);
  const prior=await reviewRow(db,id,requestId);
  if(prior.status==='paid'){
    if(prior.reference?.normalize('NFKC').toLowerCase()===normalized)return mutationResult(requestId,'paid',false,prior.entry_id!);
    return reject('request_conflict',409,'reference');
  }
  if(prior.status!=='approved')return reject('payout_state',409);
  return reject('duplicate_reference',409,'reference');
}

// Previously available manual payments still draw only from funds that are free to pay.
export async function recordPayout(db:D1Database,id:string,input:Input) {
  const amount=positiveAmount(input.amountMinor),{reference,normalized}=transferReference(input.reference);
  const key=uuid(input.requestKey,'requestKey'),entryId=crypto.randomUUID();
  const result=await db.prepare(`INSERT OR IGNORE INTO partner_entries
    (id,partner_id,kind,amount_minor,reference,reference_key,request_key,created_at)
    SELECT ?,a.id,'payout',?,?,?,?,? FROM partner_accounts a WHERE a.id=? AND ?<=${available}`)
    .bind(entryId,amount,reference,normalized,key,Date.now(),id,amount).run();
  if(result.meta.changes)return {id:entryId,created:true};
  const prior=await db.prepare(`SELECT id,amount_minor,reference_key,request_key,payout_request_id FROM partner_entries
    WHERE partner_id=? AND (request_key=? OR reference_key=?) ORDER BY (request_key=?) DESC LIMIT 1`)
    .bind(id,key,normalized,key).first<{id:string;amount_minor:number;reference_key:string;request_key:string|null;payout_request_id:string|null}>();
  if(prior){
    if(!prior.payout_request_id && prior.amount_minor===amount && prior.reference_key===normalized)return {id:prior.id,created:false};
    return reject(prior.request_key===key?'request_conflict':'duplicate_reference',409,'reference');
  }
  await accountById(db,id);
  return reject('insufficient_balance',409,'amountMinor');
}
