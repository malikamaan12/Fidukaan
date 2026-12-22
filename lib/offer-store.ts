import {cleanOffer,offerHours,offerRows,offerPacking,priceOffers,promotionStamp} from './shop-promotions.js';
import {reject,type Input} from './partner-data';
import {currentMember,firstHeldSql,orderedSql,type Member} from './shop-members';
import {currentCatalogue} from './catalogue-store';
import type {normalizeBag} from './service-quotes';

type Settings=NonNullable<ReturnType<typeof cleanOffer>>;
type Row={id:string;revision:number;state:string;settings:string;updated_at:number;uses:number;saved:number;approved:number};
const usage=`SELECT o.*, (SELECT count(*) FROM enquiries e WHERE e.offer_id=o.id) AS uses`;
const stats=`, (SELECT sum(offer_saving) FROM enquiries e WHERE e.offer_id=o.id) AS saved,
  (SELECT count(*) FROM enquiries e WHERE e.offer_id=o.id AND e.status='accepted') AS approved`;
export async function offerList(db:D1Database,admin=false){
  const rows=await db.prepare(usage+(admin?stats:'')+' FROM shop_offers o '+(admin?'':"WHERE o.state='live'")+' ORDER BY o.updated_at DESC,o.id').all<Row>();
  return rows.results.map(row=>{
    const settings=cleanOffer(JSON.parse(row.settings));
    if(!settings)throw new Error('Invalid stored offer');
    return {...settings,id:row.id,revision:row.revision,state:row.state,uses:row.uses,
      updatedAt:row.updated_at,saved:row.saved||0,approved:row.approved||0};
  });
}
export async function editShopOffer(db:D1Database,data:Input){
  const {action,id,revision,state}=data;
  const add=action==='create';
  if(!['create','edit','state','delete'].includes(String(action))||typeof action!=='string')return reject('action');
  if(!add&&(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||typeof revision!=='number'||!Number.isSafeInteger(revision)))return reject('revision');
  const key=add?crypto.randomUUID():String(id),now=Date.now();
  if(action!=='delete'&&state!=='live'&&state!=='frozen'&&state!=='draft')return reject('state');
  let statement;
  if(action==='delete')statement=db.prepare('DELETE FROM shop_offers WHERE id=? AND revision=?').bind(key,revision);
  else if(action==='state')statement=db.prepare('UPDATE shop_offers SET state=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(state,now,key,revision);
  else{
    const rule=cleanOffer(data.settings);
    if(!rule)return reject('rule');
    if(rule.target==='sku'){
      const products=await currentCatalogue(db);
      if(rule.keys.some((k:string)=>!products.has(k)))return reject('sku');
    }
    const json=JSON.stringify(rule);
    statement=add?db.prepare('INSERT INTO shop_offers(id,revision,state,settings,updated_at) VALUES(?,1,?,?,?)').bind(key,state,json,now):
      db.prepare('UPDATE shop_offers SET state=?,settings=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=?').bind(state,json,now,key,revision);
  }
  const result=await statement.run();
  if(!result.meta.changes)return reject('conflict',409);
  return {id:key};
}
async function memberUsage(db:D1Database,member:Member){
  const {key}=member;
  const [previous,used]=await db.batch<{offer_id:string}>([
    db.prepare(`SELECT 1 AS seen WHERE EXISTS(${orderedSql}) OR EXISTS(${firstHeldSql})`).bind(key,key),
    db.prepare('SELECT DISTINCT offer_id FROM enquiries WHERE member_key=? AND offer_id IS NOT NULL').bind(key)
  ]);
  return {previous:!!previous.results.length,used:new Set(used.results.map(r=>r.offer_id))};
}
function lock(o:Settings & {id:string},member:Member|null,history:Awaited<ReturnType<typeof memberUsage>>|null){
  if(o.audience==='all'||o.audience==='affiliate')return '';
  if(!member||!history)return 'join';
  if(o.once&&history.used.has(o.id))return 'used';
  if(o.audience==='first'&&history.previous)return 'used';
  if(o.audience==='invited'&&!member.invitedBy)return 'invitation';
  if(o.audience==='referrer'&&(o.referralEvent==='registered'?member.registrations:member.friends)<o.referralGoal)return 'share';
  return '';
}
async function liveRules(db:D1Database,member:Member|null,coupon:string){
  const [rules,history]=await Promise.all([offerList(db),member?memberUsage(db,member):null]);
  const now=Date.now();
  let refresh=now+60000,hasCodes=false,matched=false;
  const offers=rules.flatMap(o=>{
    if(o.limit&&o.uses>=o.limit)return [];
    const {active,next}=offerHours(o,now);
    if(next)refresh=Math.min(refresh,next);
    if(!active)return [];
    if(o.code){
      hasCodes=true;
      if(o.code!==coupon)return [];
      matched=true;
    }
    return [{...o,locked:lock(o,member,history),stop:next}];
  });
  return {offers,now,refresh,hasCodes,matched};
}
export async function offerFeed(db:D1Database,request:Request,coupon='',partnerCode=''){
  const member=await currentMember(db,request);
  const {offers,...details}=await liveRules(db,member,coupon);
  const partner=!!partnerCode&&offers.some(o=>o.audience==='affiliate')&&!!await db.prepare(
    "SELECT 1 FROM partner_accounts WHERE code=? AND status='active' AND user_id IS NOT NULL"
  ).bind(partnerCode).first();
  return {...details,partner,member:member?{email:member.email,name:member.name,marketing:member.marketing,invite:member.invite,friends:member.friends,registrations:member.registrations}:null,
    offers:offers.filter(o=>o.locked!=='used').map(o=>{
      const {uses,saved,approved,state,updatedAt,limit,code,...settings}=o;
      return {...settings,coupon:!!code};
    })};
}
export const offerChanged=(language:string)=>Response.json({reason:'offer_changed',error:language==='ar'?
  'تغيّر العرض أو شروط الاستحقاق. راجع الإجمالي الجديد ثم أرسل طلبك.':'The offer or eligibility changed. Check the new total before submitting.'},{status:409});
type Bag=NonNullable<ReturnType<typeof normalizeBag>>;
export async function priceSubmission(db:D1Database,request:Request,data:FormData,email:string,lines:Bag,box:unknown,affiliate:boolean){
  const account=await currentMember(db,request);
  const member=account?.email===email.trim().toLowerCase()?account:null;
  const coupon=String(data.get('offerCode')||'').trim().toUpperCase();
  const {offers}=await liveRules(db,member,coupon);
  const {promotion}=priceOffers(offers,offerRows(lines),offerPacking(lines,box),affiliate);
  const rule=offers.find(o=>o.id===promotion?.id);
  const stamp=data.get('offerStamp');
  // A guest must never receive another customer's benefit, nor silently lose a displayed deal.
  if((stamp!==null&&stamp!==promotionStamp(promotion))||(stamp===null&&promotion?.method==='delivery'))return null;
  const args:(string|number)[]=[];
  let guard='';
  if(rule){
    guard=" AND EXISTS(SELECT 1 FROM shop_offers WHERE id=? AND revision=? AND state='live')";
    args.push(rule.id,rule.revision);
    if(rule.stop){
      guard+=" AND unixepoch('now')*1000<?";
      args.push(rule.stop);
    }
    if(rule.limit){
      guard+=' AND (SELECT COUNT(*) FROM enquiries WHERE offer_id=?)<?';
      args.push(rule.id,rule.limit);
    }
    if(rule.once){
      guard+=' AND NOT EXISTS(SELECT 1 FROM enquiries WHERE offer_id=? AND member_key=?)';
      args.push(rule.id,member!.key);
    }
    if(rule.audience==='first'){
      guard+=` AND NOT EXISTS(${orderedSql}) AND NOT EXISTS(${firstHeldSql})`;
      args.push(member!.key,member!.key);
    }
  }
  return {memberKey:member?.key??null,promotion,guard,args};
}
export function promotionReceipt(design:string){
  const {promotion}=JSON.parse(design).quoteScope;
  return promotion?{promotion}:{};
}
