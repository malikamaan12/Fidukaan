import {newQuoteToken,tokenHash,sendViaResend} from './quote-mail';
import {reject,type Input} from './partner-data';

const cookie='dukaan_member', minute=60_000, lifetime=30*24*60*minute;
const secret=(request:Request)=>request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1);
export const memberCookie=(token='')=>`${cookie}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${token?lifetime/1000:0}`;
export function emailKey(raw:string){
  const address=raw.trim().toLowerCase();
  const [local,domain]=address.split('@');
  return domain==='gmail.com'||domain==='googlemail.com'?local.split('+')[0].replaceAll('.','')+'@gmail.com':address;
}
// Match earlier approved orders too, including Gmail aliases used before registration.
const legacy=`lower(trim(e.email))`;
const local=`substr(${legacy},1,instr(${legacy},'@')-1)`;
export const customerKeySql=`CASE WHEN substr(${legacy},instr(${legacy},'@')+1) IN ('gmail.com','googlemail.com')
  THEN replace(substr(${local},1,instr(${local}||'+','+')-1),'.','')||'@gmail.com' ELSE ${legacy} END`;
export const orderedSql=`SELECT 1 FROM enquiries e WHERE e.status='accepted' AND ${customerKeySql}=?
  AND NOT EXISTS(SELECT 1 FROM enquiry_workflow w WHERE w.enquiry_id=e.id AND w.is_test=1)`;
export const firstHeldSql=`SELECT 1 FROM enquiries e WHERE e.member_key=? AND e.first_reward=1 AND e.status<>'declined'`;
const memberQuery=`SELECT s.email,s.email_key AS key,m.invite,m.invited_by AS invitedBy,
  (SELECT count(*) FROM shop_members f WHERE f.invited_by=m.invite) AS registrations,
  (SELECT count(*) FROM shop_members f WHERE f.invited_by=m.invite AND EXISTS(
    SELECT 1 FROM enquiries e WHERE e.member_key=f.email_key AND e.status='accepted' AND e.created_at>=f.joined_at
    AND NOT EXISTS(SELECT 1 FROM enquiry_workflow w WHERE w.enquiry_id=e.id AND w.is_test=1)
  )) AS friends FROM shop_signins s JOIN shop_members m ON m.email_key=s.email_key WHERE s.session=? AND s.expires_at>?`;
export type Member={email:string;key:string;invite:string;invitedBy:string|null;friends:number;registrations:number};
export async function currentMember(db:D1Database,request:Request){
  const token=secret(request);
  return token&&/^[a-f0-9]{64}$/.test(token)?db.prepare(memberQuery).bind(await tokenHash(token),Date.now()).first<Member>():null;
}
export async function signOutMember(db:D1Database,request:Request){
  const token=secret(request);
  if(token)await db.prepare('DELETE FROM shop_signins WHERE session=?').bind(await tokenHash(token)).run();
}
export async function startMember(db:D1Database,request:Request,data:Input,env:Pick<Cloudflare.Env,'RESEND_API_KEY'|'ENQUIRY_MAIL_LIMIT'>){
  const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
  if(!/^[a-z0-9][a-z0-9._%+'-]{0,63}@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email)||email.length>254)return reject('email');
  if(!env.RESEND_API_KEY)return reject('mail_unavailable',503);
  const client=await tokenHash('member:'+String(request.headers.get('CF-Connecting-IP')||'local'));
  if(env.ENQUIRY_MAIL_LIMIT&&!(await env.ENQUIRY_MAIL_LIMIT.limit({key:client})).success)return reject('wait',429);
  const key=emailKey(email),now=Date.now(),id=crypto.randomUUID();
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%100000000).padStart(8,'0');
  const proof=await tokenHash(id+'/'+code);
  const [,entry]=await db.batch([
    db.prepare('DELETE FROM shop_signins WHERE id IN (SELECT id FROM shop_signins WHERE expires_at<=? LIMIT 100)').bind(now),
    db.prepare(`INSERT INTO shop_signins(id,email_key,email,proof,client,created_at,expires_at)
      SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM shop_signins WHERE email_key=? AND created_at>?)
      AND (SELECT COUNT(*) FROM shop_signins WHERE email_key=? AND created_at>?)<4
      AND (SELECT COUNT(*) FROM shop_signins WHERE client=? AND created_at>?)<15`)
      .bind(id,key,email,proof,client,now,now+10*minute,key,now-minute,key,now-10*minute,client,now-10*minute)
  ]);
  if(!entry.meta.changes)return reject('wait',429);
  const ar=data.language==='ar';
  try{
    await sendViaResend(env.RESEND_API_KEY,'Dukaan <info@fidukaan.com>','membership/'+id,{
      to:email,subject:ar?'رمز تسجيل الدخول إلى دكان':'Your Dukaan sign-in code',
      text:ar?`رمز دكان هو ${code}\nينتهي خلال ١٠ دقائق. لا تشاركه مع أحد. إذا لم تطلبه فتجاهل هذه الرسالة.`:
        `Your Dukaan code is ${code}.\nIt expires in 10 minutes. Keep it private. If you did not request this code, ignore this message.`
    });
  }catch{return reject('mail_unavailable',503);}
  return {challenge:id};
}
export async function verifyMember(db:D1Database,data:Input){
  const {challenge,code}=data;
  if(typeof challenge!=='string'||!/^[a-f0-9-]{36}$/.test(challenge)||typeof code!=='string'||!/^\d{8}$/.test(code))return reject('invalid_code');
  const proof=await tokenHash(challenge+'/'+code),token=newQuoteToken(),session=await tokenHash(token),now=Date.now();
  const invite=typeof data.invite==='string'&&/^[a-f0-9]{24}$/.test(data.invite)?data.invite:'';
  const issued=await db.prepare(`UPDATE shop_signins SET attempts=attempts+1,
    session=CASE WHEN proof=? THEN ? END, expires_at=CASE WHEN proof=? THEN ? ELSE expires_at END,
    proof=CASE WHEN proof=? OR attempts>=4 THEN NULL ELSE proof END
    WHERE id=? AND proof IS NOT NULL AND attempts<5 AND expires_at>? RETURNING email_key,session`)
    .bind(proof,session,proof,now+lifetime,proof,challenge,now).first<{email_key:string;session:string|null}>();
  if(issued?.session!==session)return reject('invalid_code');
  // A later login or someone opening their own link cannot reassign an invitation.
  const key=issued.email_key;
  await db.prepare(`INSERT INTO shop_members(email_key,invite,invited_by,joined_at)
    VALUES(?,?,(SELECT invite FROM shop_members WHERE invite=? AND email_key<>? AND NOT EXISTS(${orderedSql})),?)
    ON CONFLICT(email_key) DO NOTHING`).bind(key,newQuoteToken().slice(0,24),invite,key,key,now).run();
  return memberCookie(token);
}
