import { accountById, accountDto, integer, object, pageNumber, pageSize, reject, uuid, type AccountRow, type Input } from './partner-data';
import { accountPayoutStatements, payoutPage, reservedTotal } from './partner-payouts';
import { partnerAmounts, partnerOffers, type ReferralLine } from './partner-pricing';

type Entry={id:string;kind:'earning'|'payout';amount_minor:number;enquiry_id:string|null;quote_id:string|null;reference:string;reference_key:string|null;request_key:string|null;payout_request_id:string|null;lines:string|null;created_at:number};
type Referral={id:string;created_at:number;status:string;partner_estimate_minor:number;partner_terms:string;
  quote_id:string|null;quote_items:string|null;earned_minor:number|null;delivery_status:string|null;expires_at:number|null};
const acceptedQuery=`SELECT q.id FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id
  WHERE q.enquiry_id=e.id AND q.status='accepted' AND d.status='accepted' ORDER BY q.created_at DESC,q.id LIMIT 1`;
function subtotal(items:string){
  const lines:unknown=JSON.parse(items);
  if(!Array.isArray(lines))return reject('invalid_settlement',409);
  let minor=0;
  for(const raw of lines){
    if(typeof raw?.quantity!=='number'||!Number.isFinite(raw.quantity)||raw.quantity<=0||
      typeof raw.price!=='number'||!Number.isFinite(raw.price)||raw.price<0)return reject('invalid_settlement',409);
    minor+=raw.quantity*Math.round(raw.price*100);
  }
  const result=Math.round(minor);
  if(!Number.isSafeInteger(result))return reject('invalid_settlement',409);
  return result;
}
function referralDto(row:Referral,staff:boolean) {
  let status='open';
  if(row.earned_minor!==null)status='credited';
  else if(row.quote_id)status='approved';
  else if(row.delivery_status==='expired'||(row.delivery_status==='sent'&&Number(row.expires_at)<=Date.now()))status='expired';
  else if(row.delivery_status==='sent')status='quoted';
  else if(['declined','changes_requested'].includes(row.delivery_status||''))status=row.delivery_status!;
  else if(['expired','quoted','declined','changes_requested'].includes(row.status))status=row.status;
  return {id:row.id,createdAt:row.created_at,status,estimatedMinor:row.partner_estimate_minor,earnedMinor:row.earned_minor,
    lines:JSON.parse(row.partner_terms) as ReferralLine[],...(staff?{quoteId:row.quote_id,approvedSubtotalMinor:row.quote_items?subtotal(row.quote_items):null}:{})};
}
function entryDto(row:Entry) {
  return {id:row.id,kind:row.kind,amountMinor:row.amount_minor,reference:row.reference,enquiryId:row.enquiry_id,
    quoteId:row.quote_id,payoutRequestId:row.payout_request_id,createdAt:row.created_at,lines:row.lines?JSON.parse(row.lines):[]};
}
async function history(db:D1Database,id:string,url:URL,staff:boolean) {
  const refPage=pageNumber(url,'refPage'),entryPage=pageNumber(url,'entryPage'),requestPage=pageNumber(url,'payoutPage');
  const [money,pipeline,referrals,entries,requestsTotal,requests]=await db.batch([
    db.prepare(`SELECT COUNT(*) AS count,COALESCE(SUM(CASE WHEN kind='earning' THEN amount_minor ELSE 0 END),0) AS earned,
      COALESCE(SUM(CASE WHEN kind='payout' THEN amount_minor ELSE 0 END),0) AS paid, ${reservedTotal} AS reserved
      FROM partner_entries WHERE partner_id=?`).bind(id,id),
    db.prepare(`SELECT COUNT(*) AS count,COALESCE(SUM(CASE WHEN l.id IS NULL AND EXISTS (${acceptedQuery}) THEN e.partner_estimate_minor ELSE 0 END),0) AS pending
      FROM enquiries e LEFT JOIN partner_entries l ON l.enquiry_id=e.id WHERE e.partner_id=?`).bind(id),
    db.prepare(`SELECT e.id,e.created_at,e.status,e.partner_estimate_minor,e.partner_terms,
        a.id AS quote_id,a.items AS quote_items,l.amount_minor AS earned_minor,last.status AS delivery_status,last.expires_at
      FROM enquiries e LEFT JOIN quotes a ON a.id=(${acceptedQuery}) LEFT JOIN partner_entries l ON l.enquiry_id=e.id
      LEFT JOIN quote_deliveries last ON last.id=(SELECT d.id FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id
        WHERE q.enquiry_id=e.id AND d.status IN ('sent','accepted','declined','changes_requested','expired') ORDER BY q.created_at DESC,q.id LIMIT 1)
      WHERE e.partner_id=? ORDER BY e.created_at DESC,e.id LIMIT ? OFFSET ?`).bind(id,pageSize,refPage*pageSize),
    db.prepare('SELECT * FROM partner_entries WHERE partner_id=? ORDER BY created_at DESC,id LIMIT ? OFFSET ?').bind(id,pageSize,entryPage*pageSize),
    ...accountPayoutStatements(db,id,requestPage)
  ]);
  const totals=money.results[0] as {count:number;earned:number;paid:number;reserved:number};
  const flow=pipeline.results[0] as {count:number;pending:number};
  const earned=Number(totals.earned),paid=Number(totals.paid);
  const reserved=Number(totals.reserved),balance=earned-paid;
  return {summary:{earnedMinor:earned,paidMinor:paid,balanceMinor:balance,reservedMinor:reserved,availableMinor:balance-reserved,
      pendingMinor:Number(flow.pending),referralCount:Number(flow.count)},
    payoutRequests:payoutPage(requestPage,requestsTotal,requests),
    referrals:{page:refPage,pageSize,total:Number(flow.count),items:(referrals.results as Referral[]).map(r=>referralDto(r,staff))},
    entries:{page:entryPage,pageSize,total:Number(totals.count),items:(entries.results as Entry[]).map(entryDto)}};
}
export async function partnerDashboard(db:D1Database,account:AccountRow,url:URL,staff:boolean) {
  const ledger=history(db,account.id,url,staff);
  // Read the account and its overrides as one visible version even if the owner edits a rate concurrently.
  const offers=async()=>{
    let a=account;
    for(let attempt=0;attempt<3;attempt++){
      const prices=await partnerOffers(db,a,staff),latest=await accountById(db,a.id);
      if(latest.revision===a.revision)return {account:accountDto(a),offers:prices};
      a=latest;
    }
    return reject('revision_conflict',409);
  };
  const [details,activity]=await Promise.all([offers(),ledger]);
  return {...details,...activity};
}

export async function confirmSale(db:D1Database,id:string,input:Input) {
  const enquiryId=uuid(input.enquiryId,'enquiryId'),quoteId=uuid(input.quoteId,'quoteId');
  const accepted=await db.prepare(`SELECT e.partner_terms,q.items FROM enquiries e JOIN quotes q ON q.enquiry_id=e.id
    JOIN quote_deliveries d ON d.quote_id=q.id WHERE e.partner_id=? AND e.id=? AND q.id=? AND q.status='accepted' AND d.status='accepted'`)
    .bind(id,enquiryId,quoteId).first<{partner_terms:string;items:string}>();
  if(!accepted)return reject('not_approved',409);
  const terms:ReferralLine[]=JSON.parse(accepted.partner_terms),raw=input.lines;
  if(!Array.isArray(raw) || raw.length!==terms.length || !terms.length)return reject('invalid_settlement',400,'lines');
  let earned=0,eligible=0;
  const lines=terms.map((l,i)=>{
    const actual=object(raw[i],'lines');
    const qty=integer(actual.quantity,'quantity',l.quantity),unitMinor=integer(actual.unitMinor,'unitMinor',l.retailMinor);
    const {profitMinor}=partnerAmounts(unitMinor,l.rule),amountMinor=qty*profitMinor;
    eligible+=qty*unitMinor;earned+=amountMinor;
    return {sku:l.sku,name:l.name,quantity:qty,unitMinor,profitMinor,amountMinor};
  });
  if(eligible>subtotal(accepted.items))return reject('exceeds_quote',400,'lines');
  const detail=JSON.stringify(lines),entryId=crypto.randomUUID(),now=Date.now();
  const result=await db.prepare(`INSERT OR IGNORE INTO partner_entries (id,partner_id,kind,amount_minor,enquiry_id,quote_id,reference,lines,created_at)
    SELECT ?,?,'earning',?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM enquiries e JOIN quotes q ON q.enquiry_id=e.id JOIN quote_deliveries d ON d.quote_id=q.id
      WHERE e.id=? AND e.partner_id=? AND q.id=? AND q.status='accepted' AND d.status='accepted')`)
    .bind(entryId,id,earned,enquiryId,quoteId,quoteId,detail,now,enquiryId,id,quoteId).run();
  if(result.meta.changes)return {id:entryId,created:true};
  const previous=await db.prepare('SELECT id,quote_id,lines FROM partner_entries WHERE partner_id=? AND enquiry_id=?').bind(id,enquiryId).first<Entry>();
  if(previous?.quote_id===quoteId && previous.lines===detail)return {id:previous.id,created:false};
  return reject(previous?'already_confirmed':'not_approved',409);
}
