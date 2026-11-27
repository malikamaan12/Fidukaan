import {pageNumber,pageSize,reject,uuid,type Input} from './partner-data';
import type {PayoutStatus} from './partner-payouts';

type Audience={admin:true}|{partnerId:string};
type Notice={
  request_id:string;event:PayoutStatus;partner_name:string;amount_minor:number;available_minor:number;reserved_minor:number;
  paid_minor:number;created_at:number;read_at:number|null;reason:string;reference:string
};
function scope(audience:Audience) {
  return 'admin' in audience
    ? {where:"event='requested'",values:[] as string[]}
    : {where:"partner_id=? AND event IN ('approved','declined','paid')",values:[audience.partnerId]};
}
export async function listPayoutNotices(db:D1Database,url:URL,audience:Audience) {
  const page=pageNumber(url,'page'),{where,values}=scope(audience);
  const from=' FROM payout_notifications WHERE '+where;
  const [counts,rows]=await db.batch([
    db.prepare('SELECT COUNT(*) AS total,COUNT(*)-COUNT(read_at) AS unread'+from).bind(...values),
    db.prepare('SELECT request_id,event,partner_name,amount_minor,available_minor,reserved_minor,paid_minor,created_at,read_at,reason,reference'
      +from+' ORDER BY created_at DESC,rowid DESC LIMIT ? OFFSET ?').bind(...values,pageSize,page*pageSize)
  ]);
  const {total,unread}=counts.results[0] as {total:number;unread:number};
  return {page,pageSize,total,unread,items:(rows.results as Notice[]).map(r=>({
    requestId:r.request_id,event:r.event,partnerName:r.partner_name,amountMinor:r.amount_minor,
    availableMinor:r.available_minor,reservedMinor:r.reserved_minor,paidMinor:r.paid_minor,createdAt:r.created_at,
    readAt:r.read_at,reason:r.reason,reference:r.reference
  }))};
}
export async function readPayoutNotice(db:D1Database,input:Input,audience:Audience) {
  const requestId=uuid(input.requestId,'requestId'),event=input.event;
  if(typeof event!=='string'||!['requested','approved','declined','paid'].includes(event))return reject('invalid_field',400,'event');
  const {where,values}=scope(audience);
  const result=await db.prepare('UPDATE payout_notifications SET read_at=COALESCE(read_at,?) WHERE request_id=? AND event=? AND '+where)
    .bind(Date.now(),requestId,event,...values).run();
  if(!result.meta.changes)return reject('not_found',404);
  return {ok:true};
}
