import { env } from 'cloudflare:workers';
import { isFreshOffer, quoteExpiry } from '../../../lib/quote-validity';
import { getChatGPTUser } from '../../chatgpt-auth';
const response=(x:unknown,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
type Config={QUOTE_DELIVERY_ENABLED?:string;QUOTE_CUSTOMER_ACCESS_READY?:string;QUOTE_EMAIL_GATEWAY_URL?:string;QUOTE_EMAIL_GATEWAY_KEY?:string;QUOTE_FROM_EMAIL?:string;QUOTE_CUSTOMER_BASE_URL?:string;QUOTE_BUSINESS_NAME?:string;QUOTE_DELIVERY_TEST_MODE?:string};
async function allowed(){const user=await getChatGPTUser();const admin=(env as unknown as {ADMIN_EMAIL?:string}).ADMIN_EMAIL;return !!(user&&admin&&user.email.toLowerCase()===admin.toLowerCase());}
function settings(request:Request){const c=env as unknown as Config;try{const gateway=new URL(c.QUOTE_EMAIL_GATEWAY_URL||''),base=new URL(c.QUOTE_CUSTOMER_BASE_URL||'');const unsafe=/^(localhost|.*\.localhost|.*\.local|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(gateway.hostname);const req=new URL(request.url);const localTest=c.QUOTE_DELIVERY_TEST_MODE==='true'&&['localhost','127.0.0.1'].includes(req.hostname)&&['localhost','127.0.0.1'].includes(gateway.hostname)&&gateway.protocol==='http:'&&base.protocol==='http:';if(c.QUOTE_DELIVERY_ENABLED!=='true'||c.QUOTE_CUSTOMER_ACCESS_READY!=='true'||!c.QUOTE_EMAIL_GATEWAY_KEY||!c.QUOTE_FROM_EMAIL||!/^\S+@\S+\.\S+$/.test(c.QUOTE_FROM_EMAIL)||(!localTest&&(gateway.protocol!=='https:'||unsafe||base.protocol!=='https:'))||gateway.username||gateway.password||base.origin!==req.origin)return null;return {gateway:gateway.toString(),base:base.origin,key:c.QUOTE_EMAIL_GATEWAY_KEY,from:c.QUOTE_FROM_EMAIL,name:(c.QUOTE_BUSINESS_NAME||'Dukaan').slice(0,100)};}catch{return null}}
export async function GET(request:Request){if(!await allowed())return response({error:'Not authorized'},403);return response({ready:!!settings(request)});}
// A revision may be drafted from any version. Only the latest delivered branch may be sent.
const family=`WITH RECURSIVE lineage(id,revision_of) AS (
  SELECT id,revision_of FROM quotes WHERE id=?
  UNION SELECT q.id,q.revision_of FROM quotes q JOIN lineage l ON q.id=l.revision_of
), family(id) AS (
  SELECT id FROM lineage WHERE revision_of IS NULL
  UNION SELECT q.id FROM quotes q JOIN family f ON q.revision_of=f.id
)`;

export async function POST(request:Request){
 if(!await allowed())return response({error:'Not authorized'},403);let origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return response({error:'Invalid origin'},403);const config=settings(request);if(!config)return response({error:'Quote delivery is not configured or customer access is not ready.'},503);if(!env.DB)return response({error:'Storage unavailable'},503);
 try{const body=await request.json() as {quoteId?:string,enquiryId?:string};const quote=await env.DB.prepare('SELECT q.*,e.email,e.name,d.id AS delivery_id FROM quotes q JOIN enquiries e ON e.id=q.enquiry_id LEFT JOIN quote_deliveries d ON d.quote_id=q.id WHERE q.id=? AND e.id=?').bind(body.quoteId||'',body.enquiryId||'').first<{id:string,enquiry_id:string,email:string,name:string,status:string,language:string,valid_until:string,revision_of:string|null,delivery_id:string|null}>();if(!quote)return response({error:'Quote not found'},404);if(quote.delivery_id||!['draft','issued'].includes(quote.status))return response({error:'This quote cannot be sent.'},409);if(!/^\S+@\S+\.\S+$/.test(quote.email))return response({error:'Customer email is invalid.'},400);const now=Date.now(),expires=quoteExpiry(quote.valid_until,now);
 if(!Number.isFinite(expires)||expires<=now)return response({error:'Quote validity date has passed.',code:'validity_passed'},400);
 const bytes=crypto.getRandomValues(new Uint8Array(32));const token=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');const id=crypto.randomUUID();
 // Claim the send in one write so retries and competing drafts cannot send two offers.
 const [claim,parentResult]=await env.DB.batch<{status:string,delivery:string|null,expires_at:number|null}>([env.DB.prepare(family+` INSERT INTO quote_deliveries (id,quote_id,token_hash,status,created_at,expires_at,provider_id)
   SELECT ?,q.id,?,'sending',?,?,''
   FROM quotes q WHERE q.id=? AND q.status IN ('draft','issued')
   AND NOT EXISTS (SELECT 1 FROM quote_deliveries WHERE quote_id=q.id)
   AND NOT EXISTS (SELECT 1 FROM quote_deliveries d JOIN quotes other ON other.id=d.quote_id
     WHERE other.enquiry_id=q.enquiry_id AND d.status IN ('accepted','sending'))
   AND NOT EXISTS (SELECT 1 FROM quote_deliveries WHERE status='uncertain' AND quote_id IN (SELECT id FROM family))
   AND NOT EXISTS (SELECT 1 FROM (SELECT quote_id FROM quote_deliveries WHERE quote_id IN (SELECT id FROM family)
     ORDER BY created_at DESC,rowid DESC LIMIT 1) latest WHERE latest.quote_id NOT IN (SELECT id FROM lineage))`)
   .bind(quote.id,id,hash,now,expires,quote.id),
   env.DB.prepare(`SELECT p.status,d.status AS delivery,d.expires_at FROM quotes p LEFT JOIN quote_deliveries d ON d.quote_id=p.id WHERE p.id=?`).bind(quote.revision_of)
 ]);
 if (!claim.meta.changes) return response({error:'Review the latest quote and its delivery status before sending.',code:'quote_unavailable'},409);
 const url=`${config.base}/site/quote.html#${token}`,ar=quote.language==='ar',revised=Boolean(quote.revision_of);
 const parent=parentResult.results[0];
 const fresh=isFreshOffer(parent?.status,parent?.delivery,parent?.expires_at,now);
 const name=ar?(fresh?'عرض السعر الجديد':revised?'عرض السعر المعدّل':'عرض السعر'):(fresh?'Your new quote':revised?'Your revised quote':'Your quote');
 const subject=ar?`${name} من ${config.name}`:`${name} from ${config.name}`;
 const invitation=ar?(fresh?'راجع أسعار العرض الجديد وشروطه، ثم أرسل ردّك عبر هذا الرابط:':revised?'يمكنك مراجعة عرض السعر المعدّل والرد عليه عبر هذا الرابط:':'يمكنك مراجعة عرض السعر والرد عليه عبر الرابط التالي:'):
   (fresh?'Review the new quote and its validity, then respond using this link:':revised?'Review the revised prices and terms, then respond using this link:':'Review and respond to your quote using this link:');
 const text=ar?`مرحباً ${quote.name}،\n\n${invitation}\n${url}\n\nينتهي الرابط خلال 30 يوماً أو عند انتهاء صلاحية العرض، أيهما أقرب.\n\n${config.name}`:
   `Hello ${quote.name},\n\n${invitation}\n${url}\n\nThe link expires after 30 days or at the quote validity date, whichever comes first.\n\n${config.name}`;
 try{const sent=await fetch(config.gateway,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','Authorization':`Bearer ${config.key}`,'Idempotency-Key':`quote/${quote.id}`},body:JSON.stringify({from:config.from,to:quote.email,subject,text,idempotency_key:`quote/${quote.id}`})});let result:unknown;try{result=await sent.json()}catch{result=null}const accepted=result as {status?:string,message_id?:string};if(!sent.ok||accepted?.status!=='accepted'||typeof accepted.message_id!=='string'||!accepted.message_id){await env.DB.prepare('UPDATE quote_deliveries SET status=? WHERE id=?').bind('uncertain',id).run();return response({error:'Delivery could not be confirmed. Check the email provider before retrying.'},502)}const updates=[
   env.DB.prepare("UPDATE quote_deliveries SET status='sent',sent_at=?,provider_id=? WHERE id=? AND status='sending'").bind(Date.now(),accepted.message_id.slice(0,200),id),
   env.DB.prepare("UPDATE quotes SET status='issued' WHERE id=? AND status IN ('draft','issued')").bind(quote.id),
   env.DB.prepare("UPDATE enquiries SET status='quoted' WHERE id=? AND status IN ('new','reviewing','declined')").bind(quote.enquiry_id)
 ];
 if (revised) updates.push(
   env.DB.prepare(family+` UPDATE quote_deliveries SET status=CASE WHEN expires_at<=? THEN 'expired' ELSE 'superseded' END
     WHERE status='sent' AND quote_id<>? AND quote_id IN (SELECT id FROM family)`).bind(quote.id,now,quote.id),
   env.DB.prepare(`UPDATE quotes SET status=(SELECT status FROM quote_deliveries WHERE quote_id=quotes.id) WHERE enquiry_id=? AND status='issued'
     AND EXISTS (SELECT 1 FROM quote_deliveries WHERE quote_id=quotes.id AND status IN ('expired','superseded'))`).bind(quote.enquiry_id),
   env.DB.prepare(`WITH RECURSIVE replaced(id) AS (
     SELECT q.revision_of FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id
     WHERE q.enquiry_id=? AND q.revision_of IS NOT NULL AND d.status IN ('sent','accepted','declined','changes_requested','superseded','expired')
     UNION SELECT q.revision_of FROM quotes q JOIN replaced r ON q.id=r.id WHERE q.revision_of IS NOT NULL
   ) UPDATE enquiries SET status='quoted' WHERE id=? AND status='changes_requested'
     AND NOT EXISTS (SELECT 1 FROM quotes q WHERE q.enquiry_id=enquiries.id AND q.status='changes_requested' AND q.id NOT IN (SELECT id FROM replaced))`)
     .bind(quote.enquiry_id,quote.enquiry_id)
 );
 await env.DB.batch(updates);
 return response({status:'accepted'});}catch{await env.DB.prepare('UPDATE quote_deliveries SET status=? WHERE id=? AND status=?').bind('uncertain',id,'sending').run();return response({error:'Delivery could not be confirmed. Check the email provider before retrying.'},502)}
 }catch{return response({error:'Could not prepare quote delivery.'},500)}
}
