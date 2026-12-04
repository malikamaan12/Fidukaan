import {deliverQuoteMail,lookupQuoteMail,MailNotAccepted,tokenHash,type QuoteMailSettings} from './quote-mail';
import {gatewayScope,reminderLease} from './quote-reminders';
import {isFreshOffer,quoteExpiry} from './quote-validity';
import {closeLegacyOffers} from './quote-decisions';

type Offer={id:string;enquiry_id:string;status:string;language:string;valid_until:string;revision_of:string|null;
  parent_status:string|null;parent_delivery:string|null;parent_expiry:number|null;name:string;email:string};
type Delivery={id:string;status:string;attempts:number;attempted_at:number|null;created_at:number;expires_at:number;
  token_hash:string;gateway_scope:string|null;mail_template:string|null};
type Template={to:string;subject:string;before:string;after:string};
type Result={code:string;http:number};
const outcome=(code:string,http=200):Result=>({code,http});
const family=`WITH RECURSIVE lineage(id,revision_of) AS (
  SELECT id,revision_of FROM quotes WHERE id=? UNION SELECT q.id,q.revision_of FROM quotes q JOIN lineage l ON q.id=l.revision_of
), family(id) AS (
  SELECT id FROM lineage WHERE revision_of IS NULL UNION SELECT q.id FROM quotes q JOIN family f ON q.revision_of=f.id
)`;
const eligible=`q.status IN ('draft','issued') AND NOT EXISTS
  (SELECT 1 FROM quotes sibling JOIN quote_deliveries d ON d.quote_id=sibling.id WHERE sibling.enquiry_id=q.enquiry_id
    AND sibling.id<>q.id AND d.status IN ('accepted','sending','uncertain'))
  AND NOT EXISTS (SELECT 1 FROM (SELECT quote_id FROM quote_deliveries WHERE quote_id IN (SELECT id FROM family)
    ORDER BY created_at DESC,rowid DESC LIMIT 1) latest WHERE latest.quote_id NOT IN (SELECT id FROM lineage))`;

function template(q:Offer,settings:QuoteMailSettings,now:number):Template {
  const ar=q.language==='ar',revised=!!q.revision_of,fresh=isFreshOffer(q.parent_status,q.parent_delivery,q.parent_expiry,now);
  const name=ar?(fresh?'عرض السعر الجديد':revised?'عرض السعر المعدّل':'عرض السعر'):(fresh?'Your new quote':revised?'Your revised quote':'Your quote');
  const invitation=ar?(fresh?'راجع أسعار العرض الجديد وشروطه، ثم أرسل ردّك عبر هذا الرابط:':revised?'يمكنك مراجعة عرض السعر المعدّل والرد عليه عبر هذا الرابط:':'يمكنك مراجعة عرض السعر والرد عليه عبر الرابط التالي:'):
    (fresh?'Review the new quote and its validity, then respond using this link:':revised?'Review the revised prices and terms, then respond using this link:':'Review and respond to your quote using this link:');
  return {to:q.email,subject:ar?name+' من '+settings.name:name+' from '+settings.name,
    before:(ar?'مرحباً ':'Hello ')+q.name+(ar?'،':',')+'\n\n'+invitation+'\n'+settings.base+'/site/quote.html#',
    after:'\n\n'+(ar?'ينتهي الرابط خلال 30 يوماً أو عند انتهاء صلاحية العرض، أيهما أقرب.':'The link expires after 30 days or at the quote validity date, whichever comes first.')+'\n\n'+settings.name};
}
// Persist only the template and hash. A retry re-creates the exact original
// bearer link at the same gateway without storing a redeemable customer token.
async function deliveryToken(id:string,key:string){
  const utf8=new TextEncoder();
  const hmac=await crypto.subtle.importKey('raw',utf8.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=await crypto.subtle.sign('HMAC',hmac,utf8.encode('dukaan:quote-link:v1/'+id));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function finish(db:D1Database,q:Offer,d:Delivery,provider:string){
  const now=Date.now();
  const current=`EXISTS (SELECT 1 FROM quote_deliveries WHERE id=? AND attempts=? AND status='sent' AND sent_at=?)`;
  const guard=[d.id,d.attempts,now];
  const legacy=closeLegacyOffers(db,q.enquiry_id);
  const writes=[...legacy,
    db.prepare("UPDATE quote_deliveries SET status='sent',sent_at=?,provider_id=?,mail_template=NULL WHERE id=? AND attempts=? AND status IN ('sending','uncertain')")
      .bind(now,provider,d.id,d.attempts),
    db.prepare(`UPDATE quotes SET status='issued' WHERE id=? AND status IN ('draft','issued') AND ${current}`).bind(q.id,...guard),
    db.prepare(`UPDATE enquiries SET status='quoted' WHERE id=? AND status IN ('new','reviewing','declined') AND ${current}`).bind(q.enquiry_id,...guard)
  ];
  if(q.revision_of)writes.push(
    db.prepare(family+` UPDATE quote_deliveries SET status=CASE WHEN expires_at<=? THEN 'expired' ELSE 'superseded' END,mail_template=NULL
      WHERE status IN ('sent','failed') AND quote_id<>? AND quote_id IN (SELECT id FROM family) AND ${current}`).bind(q.id,now,q.id,...guard),
    db.prepare(`UPDATE quotes SET status=(SELECT status FROM quote_deliveries WHERE quote_id=quotes.id) WHERE enquiry_id=? AND status IN ('issued','draft')
      AND EXISTS (SELECT 1 FROM quote_deliveries WHERE quote_id=quotes.id AND status IN ('expired','superseded')) AND ${current}`).bind(q.enquiry_id,...guard),
    db.prepare(`WITH RECURSIVE replaced(id) AS (
      SELECT q.revision_of FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id
      WHERE q.enquiry_id=? AND q.revision_of IS NOT NULL AND d.status IN ('sent','accepted','declined','changes_requested','superseded','expired')
      UNION SELECT q.revision_of FROM quotes q JOIN replaced r ON q.id=r.id WHERE q.revision_of IS NOT NULL
    ) UPDATE enquiries SET status='quoted' WHERE id=? AND status='changes_requested' AND ${current}
      AND NOT EXISTS (SELECT 1 FROM quotes q WHERE q.enquiry_id=enquiries.id AND q.status='changes_requested' AND q.id NOT IN (SELECT id FROM replaced))`)
      .bind(q.enquiry_id,q.enquiry_id,...guard));
  const changes=await db.batch(writes);
  return changes[legacy.length].meta.changes?outcome('accepted'):outcome('quote_unavailable',409);
}
async function dispatch(db:D1Database,settings:QuoteMailSettings,q:Offer,d:Delivery,token:string,mail:Template){
  let provider:string;
  try {
    provider=await deliverQuoteMail(settings,'quote/'+q.id,{to:mail.to,subject:mail.subject,text:mail.before+token+mail.after});
  } catch(error) {
    const state=error instanceof MailNotAccepted?'failed':'uncertain';
    await db.prepare("UPDATE quote_deliveries SET status=? WHERE id=? AND status='sending' AND attempts=?").bind(state,d.id,d.attempts).run();
    return outcome(state,502);
  }
  return finish(db,q,d,provider);
}
export async function sendQuote(db:D1Database,settings:QuoteMailSettings,enquiryId:string,quoteId:string,action:'send'|'retry'|'check',expected?:number) {
  const offer=db.prepare(`SELECT q.id,q.enquiry_id,q.status,q.language,q.valid_until,q.revision_of,e.name,e.email,
    parent.status AS parent_status,previous.status AS parent_delivery,previous.expires_at AS parent_expiry
    FROM quotes q JOIN enquiries e ON e.id=q.enquiry_id LEFT JOIN quotes parent ON parent.id=q.revision_of
    LEFT JOIN quote_deliveries previous ON previous.quote_id=parent.id WHERE q.id=? AND e.id=?`).bind(quoteId,enquiryId);
  const latest=await db.batch([...closeLegacyOffers(db,enquiryId),offer,db.prepare('SELECT * FROM quote_deliveries WHERE quote_id=?').bind(quoteId)]);
  const q=latest.at(-2)?.results[0] as Offer|undefined;
  if(!q)return outcome('quote_unavailable',404);
  const scope=await gatewayScope(settings),now=Date.now();
  let d=latest.at(-1)?.results[0] as Delivery|undefined;
  if(action==='send'){
    if(d || !['draft','issued'].includes(q.status))return outcome('quote_unavailable',409);
    if(!/^\S+@\S+\.\S+$/.test(q.email))return outcome('invalid_email',400);
    const expires=quoteExpiry(q.valid_until,now);
    if(!Number.isFinite(expires)||expires<=now)return outcome('validity_passed',400);
    const id=crypto.randomUUID(),token=await deliveryToken(id,settings.key),mail=template(q,settings,now);
    d={id,status:'sending',attempts:1,created_at:now,attempted_at:now,expires_at:expires,token_hash:await tokenHash(token),gateway_scope:scope,mail_template:JSON.stringify(mail)};
    const claim=await db.prepare(family+` INSERT INTO quote_deliveries
      (id,quote_id,token_hash,status,created_at,expires_at,attempted_at,gateway_scope,mail_template)
      SELECT ?,q.id,?,'sending',?,?,?,?,? FROM quotes q WHERE q.id=? AND ${eligible} ON CONFLICT(quote_id) DO NOTHING`)
      .bind(q.id,id,d.token_hash,now,expires,now,scope,d.mail_template,q.id).run();
    return claim.meta.changes?dispatch(db,settings,q,d,token,mail):outcome('quote_unavailable',409);
  }
  if(!d)return outcome('quote_unavailable',404);
  if(d.status==='sent')return outcome('already_sent');
  if(expected!==d.attempts)return outcome('changed',409);
  if(d.status==='sending'&&(d.attempted_at??d.created_at)>now-reminderLease)return outcome('in_progress',409);
  if(action==='check'){
    if(d.status==='failed')return outcome('failed');
    if(!['uncertain','sending'].includes(d.status))return outcome('quote_unavailable',409);
    if(d.gateway_scope && d.gateway_scope!==scope)return outcome('original_gateway',409);
    const receipt=await lookupQuoteMail(settings,'quote/'+q.id);
    if(receipt.status==='accepted')return finish(db,q,d,receipt.id);
    if(receipt.status!=='not_accepted')return outcome('unconfirmed');
    if(d.gateway_scope!==scope)return outcome('unverifiable');
    const change=await db.prepare("UPDATE quote_deliveries SET status='failed' WHERE id=? AND attempts=? AND status IN ('uncertain','sending')")
      .bind(d.id,d.attempts).run();
    return change.meta.changes?outcome('failed'):outcome('changed',409);
  }
  if(d.status!=='failed')return outcome('check_first',409);
  if(!d.mail_template||d.gateway_scope!==scope)return outcome('original_gateway',409);
  if(d.expires_at<=now)return outcome('validity_passed',400);
  const token=await deliveryToken(d.id,settings.key);
  if(await tokenHash(token)!==d.token_hash)return outcome('original_gateway',409);
  const claim=await db.prepare(family+` UPDATE quote_deliveries SET status='sending',attempted_at=?,attempts=attempts+1
    WHERE id=? AND attempts=? AND expires_at>? AND status='failed' AND EXISTS (SELECT 1 FROM quotes q WHERE q.id=? AND ${eligible})`)
    .bind(q.id,now,d.id,d.attempts,now,q.id).run();
  if(!claim.meta.changes)return outcome('changed',409);
  return dispatch(db,settings,q,{...d,attempts:d.attempts+1},token,JSON.parse(d.mail_template));
}
