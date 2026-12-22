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
const memberQuery=`SELECT s.email,s.email_key AS key,m.display_name AS name,m.marketing,m.invite,m.invited_by AS invitedBy,
  (SELECT count(*) FROM shop_members f WHERE f.invited_by=m.invite) AS registrations,
  (SELECT count(*) FROM shop_members f WHERE f.invited_by=m.invite AND EXISTS(
    SELECT 1 FROM enquiries e WHERE e.member_key=f.email_key AND e.status='accepted' AND e.created_at>=f.joined_at
    AND NOT EXISTS(SELECT 1 FROM enquiry_workflow w WHERE w.enquiry_id=e.id AND w.is_test=1)
  )) AS friends FROM shop_signins s JOIN shop_members m ON m.email_key=s.email_key WHERE s.session=? AND s.expires_at>?`;
export type Member={email:string;key:string;name:string|null;marketing:string;invite:string;invitedBy:string|null;friends:number;registrations:number};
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
  if(!/^[a-z0-9][a-z0-9._%+'-]{0,63}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)||email.length>254||email.includes('..')||email.includes('.@'))return reject('email');
  const name=typeof data.name==='string'?data.name.normalize('NFC').trim().replace(/\s+/g,' '):'';
  if(!/^[\p{L}][\p{L}\p{M} .’'\-·]{0,79}$/u.test(name))return reject('name');
  const ar=data.language==='ar',locale=ar?'ar':'en',subscribe=data.newsletter===true;
  const invite=typeof data.invite==='string'&&/^[a-f0-9]{24}$/.test(data.invite)?data.invite:null;
  if(!env.RESEND_API_KEY)return reject('mail_unavailable',503);
  const client=await tokenHash('member:'+String(request.headers.get('CF-Connecting-IP')||'local'));
  if(env.ENQUIRY_MAIL_LIMIT&&!(await env.ENQUIRY_MAIL_LIMIT.limit({key:client})).success)return reject('wait',429);
  const key=emailKey(email),now=Date.now(),id=crypto.randomUUID();
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%100000000).padStart(8,'0');
  const proof=await tokenHash(id+'/'+code),secret=newQuoteToken(),linkHash=await tokenHash(id+'/'+secret);
  const [,entry]=await db.batch([
    db.prepare('DELETE FROM shop_signins WHERE id IN (SELECT id FROM shop_signins WHERE expires_at<=? LIMIT 100)').bind(now),
    db.prepare(`INSERT INTO shop_signins(id,email_key,email,proof,client,created_at,expires_at,display_name,link_hash,locale,newsletter,invitation)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM shop_signins WHERE email_key=? AND created_at>?)
      AND (SELECT COUNT(*) FROM shop_signins WHERE email_key=? AND created_at>?)<4
      AND (SELECT COUNT(*) FROM shop_signins WHERE client=? AND created_at>?)<15`)
      .bind(id,key,email,proof,client,now,now+10*minute,name,linkHash,locale,Number(subscribe),invite,key,now-minute,key,now-10*minute,client,now-10*minute)
  ]);
  if(!entry.meta.changes)return reject('wait',429);
  // Keep the one-use secret out of HTTP request URLs and mail scanner GETs.
  const link=`https://fidukaan.com/site/confirm.html?lang=${locale}#${id}.${secret}`;
  const title=ar?'تأكيد بريدك لدى دكان':'Confirm your email with Dukaan';
  const action=ar?'تأكيد البريد والدخول':'Verify and sign in';
  const note=ar?'صالح لمدة ١٠ دقائق. إذا لم تطلبه، تجاهل الرسالة ولا تشارك الرابط أو الرمز.':'Valid for 10 minutes. If you didn’t request this, ignore this email. Keep the link and code private.';
  const opt=subscribe?(ar?'طلبت أيضاً الاشتراك في أخبار دكان وعروضه. بالتأكيد ستفعّل الاشتراك.':'You also requested Dukaan news and offers. Verification will confirm this preference.'):'';
  const backup=ar?'أو أدخل هذا الرمز':'Or enter this code';
  try{
    await sendViaResend(env.RESEND_API_KEY,'Dukaan <info@fidukaan.com>','membership/'+id,{
      to:email,subject:title,text:[opt,backup,code,action,link,note].filter(Boolean).join('\n\n'),
      html:`<div dir="${ar?'rtl':'ltr'}" style="max-width:480px;margin:auto;padding:32px;font:16px/1.55 Arial;color:#171723"><strong style="color:#1821bf">Dukaan · دكان</strong><h1 style="font-size:28px">${title}</h1><p>${opt}</p><a style="display:inline-block;color:white;background:#141fc2;text-decoration:none;border-radius:24px;padding:12px 22px" href="${link}">${action}</a><p>${backup}<br><b dir="ltr" style="letter-spacing:4px;font-size:23px">${code}</b></p><small>${note}</small></div>`
    });
  }catch{return reject('mail_unavailable',503);}
  return {challenge:id};
}
export async function verifyMember(db:D1Database,data:Input){
  const {challenge}=data,link=data.link!==undefined,code=link?data.link:data.code;
  if(typeof challenge!=='string'||!/^[a-f0-9-]{36}$/.test(challenge)||typeof code!=='string'||!(link?/^[a-f0-9]{64}$/:/^\d{8}$/).test(code))return reject('invalid_code');
  const proof=await tokenHash(challenge+'/'+code),token=newQuoteToken(),session=await tokenHash(token),now=Date.now();
  const invite=typeof data.invite==='string'&&/^[a-f0-9]{24}$/.test(data.invite)?data.invite:'';
  const field=link?'link_hash':'proof';
  const issued=await db.prepare(`UPDATE shop_signins SET attempts=attempts+1,
    session=CASE WHEN ${field}=? THEN ? END, expires_at=CASE WHEN ${field}=? THEN ? ELSE expires_at END,
    proof=CASE WHEN ${field}=? OR attempts>=4 THEN NULL ELSE proof END,
    link_hash=CASE WHEN ${field}=? OR attempts>=4 THEN NULL ELSE link_hash END
    WHERE id=? AND proof IS NOT NULL AND attempts<5 AND expires_at>? RETURNING *`)
    .bind(proof,session,proof,now+lifetime,proof,proof,challenge,now).first<{email_key:string;session:string|null;display_name:string|null;locale:string|null;email:string;newsletter:number;invitation:string|null;created_at:number}>();
  if(issued?.session!==session)return reject('invalid_code');
  // A later login or someone opening their own link cannot reassign an invitation.
  const key=issued.email_key;
  await db.batch([
    db.prepare(`INSERT INTO shop_members(email_key,invite,invited_by,joined_at,display_name,address,locale,stop_key)
      VALUES(?,?,(SELECT invite FROM shop_members WHERE invite=? AND email_key<>? AND NOT EXISTS(${orderedSql})),?,?,?,?,?)
      ON CONFLICT(email_key) DO UPDATE SET display_name=coalesce(display_name,excluded.display_name),
      address=coalesce(address,excluded.address),stop_key=coalesce(stop_key,excluded.stop_key)`)
      .bind(key,newQuoteToken().slice(0,24),issued.invitation||invite,key,key,now,issued.display_name,issued.email,issued.locale||'en',newQuoteToken()),
    ...(issued.newsletter?preferenceStatements(db,key,true,'verified_signup',issued.created_at,issued.locale||'en'):[])
  ]);
  return memberCookie(token);
}

export function preferenceStatements(db:D1Database,key:string,subscribe:boolean,source:string,cutoff=Date.now(),locale?:string){
  const status=subscribe?'subscribed':source==='staff'?'suppressed':'unsubscribed',now=Date.now();
  return [
    db.prepare(`UPDATE shop_members SET marketing=?,preference_at=?,locale=coalesce(?,locale)
      WHERE email_key=? AND marketing<>? AND marketing<>'suppressed' AND coalesce(preference_at,0)<=?`)
      .bind(status,now,locale??null,key,status,cutoff),
    db.prepare(`INSERT INTO mail_history(member,status,source,at) SELECT ?,?,?,? WHERE changes()=1`).bind(key,status,source,now),
    ...(!subscribe?[db.prepare("UPDATE mail_queue SET state='skipped',updated=? WHERE member=? AND state='pending'").bind(now,key)]:[])
  ];
}
