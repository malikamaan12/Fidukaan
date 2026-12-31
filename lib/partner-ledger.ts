import {env} from 'cloudflare:workers';
import {quotePayment} from './dukaan-checkout';
import { accountById, accountDto, integer, object, pageNumber, pageSize, reject, stringField, uuid, type AccountRow, type Input } from './partner-data';
import { accountPayoutStatements, ledgerBalance, payoutPage, reservedTotal } from './partner-payouts';
import { partnerAmounts, partnerOffers, type ReferralLine } from './partner-pricing';

type Entry={id:string;kind:'earning'|'payout'|'adjustment';amount_minor:number;enquiry_id:string|null;quote_id:string|null;reference:string;reference_key:string|null;request_key:string|null;payout_request_id:string|null;lines:string|null;created_at:number;
  corrected_minor:number|null;adjusts_entry_id:string|null;adjustment_after_minor:number|null;adjustment_reason:string|null;actor_id:string|null};
type Referral={stage:string;id:string;created_at:number;partner_estimate_minor:number;partner_terms:string;
  quote_id:string|null;quote_items:string|null;earned_minor:number|null};
const acceptedQuery=`SELECT q.id FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id
  WHERE q.enquiry_id=e.id AND q.status='accepted' AND d.status='accepted' ORDER BY q.created_at DESC,q.id LIMIT 1`;
function subtotal(items:string){
  const lines:unknown=JSON.parse(items);
  if(!Array.isArray(lines))return reject('invalid_settlement',409);
  let minor=0;
  for(const raw of lines){
    if(typeof raw?.quantity!=='number'||!Number.isFinite(raw.quantity)||raw.quantity<=0||
      typeof raw.price!=='number'||!Number.isFinite(raw.price))return reject('invalid_settlement',409);
    minor+=raw.quantity*Math.round(raw.price*100);
  }
  const result=Math.round(minor);
  if(!Number.isSafeInteger(result)||result<0)return reject('invalid_settlement',409);
  return result;
}
function referralDto(row:Referral,staff:boolean) {
  return {id:row.id,createdAt:row.created_at,status:row.stage,estimatedMinor:row.partner_estimate_minor,earnedMinor:row.earned_minor,
    lines:JSON.parse(row.partner_terms) as ReferralLine[],...(staff?{quoteId:row.quote_id,approvedSubtotalMinor:row.quote_items?subtotal(row.quote_items):null}:{})};
}
const correctedEarning='l.amount_minor+COALESCE((SELECT SUM(c.amount_minor) FROM partner_entries c WHERE c.adjusts_entry_id=l.id),0)';
function entryDto(row:Entry,staff:boolean) {
  return {id:row.id,kind:row.kind,amountMinor:row.amount_minor,reference:row.reference,enquiryId:row.enquiry_id,
    quoteId:row.quote_id,payoutRequestId:row.payout_request_id,createdAt:row.created_at,lines:row.lines?JSON.parse(row.lines):[],
    ...(row.kind==='earning'?{correctedMinor:row.corrected_minor}:{}),
    ...(row.kind==='adjustment'?{originalEntryId:row.adjusts_entry_id,afterMinor:row.adjustment_after_minor,
      reason:row.adjustment_reason,...(staff?{actor:row.actor_id}:{})}:{})};
}
async function history(db:D1Database,id:string,url:URL,staff:boolean) {
  const refPage=pageNumber(url,'refPage'),entryPage=pageNumber(url,'entryPage'),requestPage=pageNumber(url,'payoutPage');
  const filter=url.searchParams.get('refState')||'';
  if(filter&&!['open','quoted','changes_requested','approved','credited','declined','expired'].includes(filter))
    return reject('invalid_field',400,'refState');
  // Both the overview and each filtered page use the same stage and timestamp.
  const now=Date.now();
  const source=`WITH pipeline AS (
    SELECT e.id,e.created_at,e.partner_estimate_minor,a.id AS quote_id,
      CASE WHEN l.id IS NOT NULL THEN 'credited' WHEN a.id IS NOT NULL THEN 'approved'
      WHEN last.status='expired' OR (last.status='sent' AND last.expires_at<=?) THEN 'expired'
      WHEN last.status='sent' THEN 'quoted'
      WHEN last.status IN ('declined','changes_requested') THEN last.status
      WHEN e.status IN ('expired','quoted','declined','changes_requested') THEN e.status ELSE 'open' END AS stage
      FROM enquiries e LEFT JOIN quotes a ON a.id=(${acceptedQuery}) LEFT JOIN partner_entries l ON l.enquiry_id=e.id
      LEFT JOIN quote_deliveries last ON last.id=(SELECT d.id FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id
        WHERE q.enquiry_id=e.id AND d.status IN ('sent','accepted','declined','changes_requested','expired') ORDER BY q.created_at DESC,q.id LIMIT 1)
      WHERE e.partner_id=?)`;
  const [money,pipeline,referrals,entries,requestsTotal,requests]=await db.batch([
    db.prepare(`SELECT COUNT(*) AS count,COALESCE(SUM(CASE WHEN kind IN ('earning','adjustment') THEN amount_minor ELSE 0 END),0) AS earned,
      COALESCE(SUM(CASE WHEN kind='payout' THEN amount_minor ELSE 0 END),0) AS paid, ${reservedTotal} AS reserved
      FROM partner_entries WHERE partner_id=?`).bind(id,id),
    db.prepare(source+` SELECT stage,count(*) AS count,sum(partner_estimate_minor) AS estimates
      FROM pipeline GROUP BY stage`).bind(now,id),
    db.prepare(source+` SELECT p.*,e.partner_terms,a.items AS quote_items,${correctedEarning} AS earned_minor
      FROM pipeline p JOIN enquiries e ON e.id=p.id LEFT JOIN quotes a ON a.id=p.quote_id
      LEFT JOIN partner_entries l ON l.enquiry_id=p.id WHERE (?='' OR p.stage=?)
      ORDER BY p.created_at DESC,p.id LIMIT ? OFFSET ?`).bind(now,id,filter,filter,pageSize,refPage*pageSize),
    db.prepare(`SELECT l.*,CASE WHEN l.kind='earning' THEN ${correctedEarning} END AS corrected_minor
      FROM partner_entries l WHERE l.partner_id=? ORDER BY l.created_at DESC,l.rowid DESC LIMIT ? OFFSET ?`).bind(id,pageSize,entryPage*pageSize),
    ...accountPayoutStatements(db,id,requestPage)
  ]);
  const totals=money.results[0] as {count:number;earned:number;paid:number;reserved:number};
  const stages=pipeline.results as {stage:string;count:number;estimates:number}[];
  const byStage=Object.fromEntries(stages.map(r=>[r.stage,r.count]));
  const referralCount=stages.reduce((sum,r)=>sum+r.count,0);
  const earned=Number(totals.earned),paid=Number(totals.paid);
  const reserved=Number(totals.reserved),balance=earned-paid;
  return {summary:{earnedMinor:earned,paidMinor:paid,balanceMinor:balance,reservedMinor:reserved,availableMinor:Math.max(0,balance-reserved),recoverableMinor:Math.max(0,-balance),
      pendingMinor:stages.find(r=>r.stage==="approved")?.estimates??0,referralCount,byStage},
    payoutRequests:payoutPage(requestPage,requestsTotal,requests),
    referrals:{page:refPage,pageSize,filter,total:filter?(byStage[filter]??0):referralCount,items:(referrals.results as Referral[]).map(r=>referralDto(r,staff))},
    entries:{page:entryPage,pageSize,total:Number(totals.count),items:(entries.results as Entry[]).map(row=>entryDto(row,staff))}};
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
  if(!(await quotePayment(db,env,quoteId)).captured)return reject('payment_pending',409);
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

// An immutable correction can refund or reinstate previously verified earnings. The original sale and paid transfers are permanent.
export async function adjustEarning(db:D1Database,partner:string,input:Input,actor:string){
  const source=uuid(input.entryId,'entryId'),key=uuid(input.requestKey,'requestKey');
  const expected=integer(input.expectedMinor,'expectedMinor',Number.MAX_SAFE_INTEGER);
  const target=integer(input.targetMinor,'targetMinor',Number.MAX_SAFE_INTEGER);
  const reason=stringField(input.reason,'reason',280),id=crypto.randomUUID();
  const delta=target-expected;
  if(!delta)return reject('unchanged_earning',400,'targetMinor');
  // The expected total, payout holds, and ledger are all read inside the same write statement.
  const result=await db.prepare(`WITH source AS (
    SELECT l.id,l.quote_id,l.amount_minor,${correctedEarning} AS current FROM partner_entries l
    WHERE l.partner_id=? AND l.id=? AND l.kind='earning' AND coalesce(l.request_key,'') NOT LIKE 'order:%'), account AS (
    SELECT ${ledgerBalance} AS balance,${reservedTotal} AS held FROM partner_entries WHERE partner_id=?)
    INSERT OR IGNORE INTO partner_entries(id,partner_id,kind,amount_minor,quote_id,reference,request_key,created_at,
      adjusts_entry_id,adjustment_after_minor,adjustment_reason,actor_id)
    SELECT ?,?,'adjustment',?,s.quote_id,s.id,?,?,s.id,?,?,? FROM source s,account a
    WHERE s.current=? AND ?<=s.amount_minor AND (a.held=0 OR a.balance+?>=a.held)`)
    .bind(partner,source,partner,partner,id,partner,delta,key,Date.now(),target,reason,actor,expected,target,delta).run();
  if(result.meta.changes)return {id,created:true};
  const prior=await db.prepare('SELECT * FROM partner_entries WHERE partner_id=? AND request_key=?').bind(partner,key).first<Entry>();
  if(prior){
    if(prior.adjusts_entry_id===source&&prior.amount_minor===delta&&prior.adjustment_after_minor===target&&prior.adjustment_reason===reason)
      return {id:prior.id,created:false};
    return reject('request_conflict',409,'requestKey');
  }
  const original=await db.prepare(`SELECT l.amount_minor,${correctedEarning} AS current FROM partner_entries l WHERE l.id=? AND l.partner_id=? AND l.kind='earning'`)
    .bind(source,partner).first<{amount_minor:number;current:number}>();
  if(!original)return reject('not_found',404);
  if(target>original.amount_minor)return reject('exceeds_original',400,'targetMinor');
  if(expected!==original.current)return reject('correction_conflict',409);
  return reject('payout_hold',409);
}
