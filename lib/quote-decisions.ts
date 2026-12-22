import {chainQuoteDesigns,chainQuoteQuantities,chainQuoteRequirements} from './chain-quote-demand';
import {notifyAfterChainStock} from './chain-alert-mail';
import {deductApprovedStock,firstStockShortage,recordApprovedStock,recordStockDrops,stockShortageQuery,trackedChainQuery,type ChainRequirement} from './chain-inventory';
import {newQuoteToken,tokenHash} from './quote-mail';
import {quoteExpiry} from './quote-validity';
import {savedBrief} from './service-quotes';
import {customerKeySql} from './shop-members';
import {savedOffer} from './shop-promotions';

export type QuoteForDecision={
  id:string; enquiry_id:string; status:string; valid_until:string; items:string;
  delivery_id:string|null; delivery_status:string|null; expires_at:number|null;
  service:string; design:string; file_name:string|null; chain_requirements:string|null;
};
export const decisionQuoteSQL=`SELECT q.id,q.enquiry_id,q.status,q.valid_until,q.items,q.chain_requirements,
  d.id AS delivery_id,d.status AS delivery_status,d.expires_at,e.service,e.design,e.file_name
  FROM quotes q JOIN enquiries e ON e.id=q.enquiry_id LEFT JOIN quote_deliveries d ON d.quote_id=q.id WHERE q.id=? AND e.id=?`;
export const approvedEnquiry=`EXISTS (SELECT 1 FROM quotes completed JOIN quote_deliveries receipt ON receipt.quote_id=completed.id
  WHERE completed.enquiry_id=enquiries.id AND receipt.status='accepted')`;
// Older closures could change only the enquiry. Before reopening it, seal those
// links in the same transaction. Today's fresh sends already have attempt metadata.
export const legacyWithdrawal=`(e.status='declined' OR q.status='declined') AND d.status IN ('sent','sending','uncertain','failed')
  AND d.attempted_at IS NULL AND d.gateway_scope IS NULL AND d.response_source IS NULL`;
export function closeLegacyOffers(db:D1Database,id:string){
  return [
    db.prepare(`UPDATE quote_deliveries SET status='withdrawn',response_source='enquiry',mail_template=NULL WHERE quote_id IN (
      SELECT q.id FROM quotes q JOIN enquiries e ON e.id=q.enquiry_id JOIN quote_deliveries d ON d.quote_id=q.id
      WHERE q.enquiry_id=? AND ${legacyWithdrawal})`).bind(id),
    db.prepare(`UPDATE quotes SET status='withdrawn' WHERE enquiry_id=? AND status IN ('draft','issued','declined') AND EXISTS
      (SELECT 1 FROM quote_deliveries d WHERE d.quote_id=quotes.id AND d.status='withdrawn' AND d.response_source='enquiry')`).bind(id)
  ];
}
export function quoteInventory(q:QuoteForDecision) {
  const brief=savedBrief(q.service,q.design,q.file_name||''),items=JSON.parse(q.items);
  const units=chainQuoteQuantities(brief,items);
  const requirements:ChainRequirement[]|null=q.chain_requirements===null?chainQuoteRequirements(brief,items):JSON.parse(q.chain_requirements);
  const needs=requirements??chainQuoteDesigns(brief);
  const demand=needs.length?JSON.stringify(needs.map(({sku,key,quantity})=>({sku,key,quantity}))):null;
  return {brief,items,units,demand,tracked:requirements!==null,guard:requirements===null?trackedChainQuery:stockShortageQuery};
}
type Inventory=ReturnType<typeof quoteInventory>;
export async function quoteStockIssue(db:D1Database,inventory:Inventory){
  if(!inventory.demand)return null;
  if(!inventory.tracked)return await db.prepare(trackedChainQuery+' LIMIT 1').bind(inventory.demand).first()?{code:'chain_units_review'}:null;
  const short=await firstStockShortage(db,inventory.demand);
  return short?{code:'chain_stock',...short}:null;
}
const issue=(code:string)=>({code,http:409});
// A claim and every business effect live in one D1 transaction. The decision row
// is shared by online approval, a documented offline decision, production and commission.
export async function decideQuote(db:D1Database,request:Request,q:QuoteForDecision,inventory:Inventory,
  decision:'accepted'|'declined'|'changes_requested',source:'staff'|'customer',note:string|null=null){
  const now=Date.now(),until=q.expires_at??quoteExpiry(q.valid_until,now);
  const offline=source==='staff';
  if(!Number.isFinite(until)||until<=now)return {http:410,code:'expired'};
  if(!offline && q.delivery_status!=='sent')return issue('quote_closed');
  if(offline && !(q.delivery_status===null||['sent','failed'].includes(q.delivery_status)))return issue('quote_closed');
  const checkStock=decision==='accepted' && !!inventory.demand;
  const stockGuard=checkStock?' AND NOT EXISTS ('+inventory.guard+')':'';
  const stockParams=checkStock?[inventory.demand!]:[];
  const id=q.delivery_id??crypto.randomUUID();
  const undelivered=offline&&!q.delivery_id?`AND NOT EXISTS (
    SELECT 1 FROM quote_deliveries receipt JOIN quotes issued ON issued.id=receipt.quote_id
    WHERE issued.enquiry_id=e.id AND receipt.status='sent' AND receipt.expires_at>?)
    AND NOT EXISTS (WITH RECURSIVE newer(id) AS (
      SELECT id FROM quotes WHERE revision_of=target.id UNION SELECT q.id FROM quotes q JOIN newer n ON q.revision_of=n.id
    ) SELECT 1 FROM newer JOIN quote_deliveries receipt ON receipt.quote_id=newer.id)`:'';
  const lifecycle=`EXISTS (SELECT 1 FROM quotes target JOIN enquiries e ON e.id=target.enquiry_id
    WHERE target.id=? AND e.id=? AND target.status IN (${offline?"'draft','issued','accepted'":"'issued'"})
      ${decision==='accepted'&&savedOffer(inventory.brief)?.audience==='first'?
        `AND e.member_key NOT IN (SELECT ${customerKeySql} FROM enquiries e WHERE e.status='accepted'
          AND NOT EXISTS(SELECT 1 FROM enquiry_workflow w WHERE w.enquiry_id=e.id AND w.is_test=1))`:''}
      ${offline?'':"AND e.status NOT IN ('accepted','declined')"}
      ${undelivered}
      AND NOT EXISTS (SELECT 1 FROM quotes sibling JOIN quote_deliveries other ON other.quote_id=sibling.id
        WHERE sibling.enquiry_id=e.id AND other.status IN ('accepted','sending','uncertain')))`;
  const claim=q.delivery_id
    ? db.prepare(`UPDATE quote_deliveries SET status=?,responded_at=?,response_source=?,change_request=?,mail_template=NULL
        WHERE id=? AND status IN (${offline?"'sent','failed'":"'sent'"}) AND expires_at>? AND ${lifecycle}${stockGuard}`)
      .bind(decision,now,source,note,id,now,q.id,q.enquiry_id,...stockParams)
    : db.prepare(`INSERT INTO quote_deliveries (id,quote_id,token_hash,status,created_at,expires_at,responded_at,response_source)
        SELECT ?,?,?,?,?,?,?,? WHERE ${lifecycle}${stockGuard} ON CONFLICT(quote_id) DO NOTHING`)
      .bind(id,q.id,await tokenHash(newQuoteToken()),decision,now,until,now,source,q.id,q.enquiry_id,...(undelivered?[now]:[]),...stockParams);
  const legacy=closeLegacyOffers(db,q.enquiry_id);
  const writes=[...legacy,claim,db.prepare('UPDATE quotes SET status=? WHERE id=? AND changes()=1').bind(decision,q.id),
    db.prepare('UPDATE enquiries SET status=? WHERE id=? AND changes()=1').bind(decision,q.enquiry_id)];
  const sourceKey='quote/'+q.id;
  if(checkStock && inventory.tracked)writes.push(deductApprovedStock(db,inventory.demand!),
    recordApprovedStock(db,inventory.demand!,q.id,now),recordStockDrops(db,inventory.demand!,sourceKey,now,true));
  const alertIndex=writes.length-1;
  if(decision==='accepted'||decision==='declined'){
    const closed=decision==='accepted'?'superseded':'withdrawn';
    const changed="EXISTS (SELECT 1 FROM quote_deliveries WHERE id=? AND status=? AND responded_at=?)";
    writes.push(db.prepare(`UPDATE quote_deliveries SET status=?,mail_template=NULL WHERE quote_id IN
      (SELECT id FROM quotes WHERE enquiry_id=? AND id<>?) AND status IN ('sent','failed') AND ${changed}`).bind(closed,q.enquiry_id,q.id,id,decision,now),
      db.prepare(`UPDATE quotes SET status=? WHERE enquiry_id=? AND id<>? AND status IN ('draft','issued') AND ${changed}`).bind(closed,q.enquiry_id,q.id,id,decision,now));
  }
  const changes=await db.batch(writes);
  if(!changes[legacy.length].meta.changes){
    if(checkStock){const shortage=await quoteStockIssue(db,inventory);if(shortage)return {http:409,...shortage};}
    return issue('quote_closed');
  }
  if(checkStock&&inventory.tracked&&changes[alertIndex].meta.changes)await notifyAfterChainStock(db,request,sourceKey);
  return {http:200,code:'recorded',now};
}
// Closing an enquiry must revoke every actionable delivery, including its reminder
// token and a send in flight. A later provider receipt cannot reopen the withdrawn row.
export async function withdrawEnquiry(db:D1Database,id:string,notes:string){
  const open="EXISTS (SELECT 1 FROM enquiries WHERE id=? AND status='declined' AND NOT "+approvedEnquiry+")";
  const results=await db.batch([
    db.prepare("UPDATE enquiries SET status='declined',notes=? WHERE id=? AND NOT "+approvedEnquiry).bind(notes,id),
    db.prepare(`UPDATE quote_deliveries SET status='withdrawn',response_source='staff',responded_at=?,mail_template=NULL
      WHERE quote_id IN (SELECT id FROM quotes WHERE enquiry_id=?) AND status IN ('sent','sending','uncertain','failed') AND ${open}`).bind(Date.now(),id,id),
    db.prepare(`UPDATE quotes SET status='withdrawn' WHERE enquiry_id=? AND status IN ('issued','draft') AND ${open}`).bind(id,id)
  ]);
  return !!results[0].meta.changes;
}

export async function withdrawOffer(db:D1Database,id:string,quote:string){
  const results=await db.batch([
    db.prepare(`UPDATE quotes SET status='withdrawn' WHERE id=? AND enquiry_id=? AND status IN ('draft','issued') AND NOT EXISTS
      (SELECT 1 FROM quote_deliveries WHERE quote_id=quotes.id AND status IN ('accepted','declined','changes_requested','superseded','expired'))`).bind(quote,id),
    db.prepare(`UPDATE quote_deliveries SET status='withdrawn',response_source='staff',responded_at=?,mail_template=NULL
      WHERE quote_id=? AND changes()=1 AND status IN ('sent','sending','uncertain','failed')`).bind(Date.now(),quote),
    db.prepare(`UPDATE enquiries SET status='declined' WHERE id=? AND NOT ${approvedEnquiry}
      AND EXISTS (SELECT 1 FROM quotes WHERE id=? AND enquiry_id=enquiries.id AND status='withdrawn')
      AND NOT EXISTS (SELECT 1 FROM quotes WHERE enquiry_id=enquiries.id AND status IN ('draft','issued','changes_requested'))`).bind(id,quote)
  ]);
  return !!results[0].meta.changes;
}
