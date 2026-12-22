import {object, stringField, reject, integer, type Input} from './partner-data';
import {orderedSql,preferenceStatements} from './shop-members';
import {sendViaResend,MailNotAccepted,tokenHash as memberDigest} from './quote-mail';

type Settings={title:string;subject:string;headline:string;body:string;button:string;path:string;image:string;locale:string;segment:string};
type Project={id:string;state:string;revision:number;content:string;due:number|null;started:number|null};
type Env=Pick<Cloudflare.Env,'RESEND_API_KEY'>;
const address='Dukaan <info@fidukaan.com>';
const brand='https://fidukaan.com';
const encode=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
const choice=(s:unknown,allowed:string[])=>typeof s==='string'&&allowed.includes(s)?s:reject('invalid_field');
const audience=`FROM shop_members m WHERE m.marketing='subscribed' AND m.stop_key IS NOT NULL AND m.address IS NOT NULL`;
const buyer=`EXISTS(${orderedSql.replace('=?','=m.email_key')})`;
function segment(s:Settings){
  return audience+(s.locale==='all'?'':s.locale==='ar'?" AND m.locale='ar'":" AND m.locale='en'")+
    (s.segment==='all'?'':s.segment==='buyers'?' AND '+buyer:' AND NOT '+buyer);
}
function parse(value:unknown):Settings{
  const s=object(value,'content');
  const path=stringField(s.path,'path',160);
  if(!/^\/(?:(?:en|ar)(?:\/contact|\/products\/[a-z0-9_-]+|\/shop(?:\/collection\/[a-z-]+)?)?|p\/[a-z0-9-]+(?:\?lang=(?:en|ar))?)$/.test(path))return reject('link');
  const body=typeof s.body==='string'?s.body.trim().replace(/\r\n?/g,'\n'):'';
  if(!body||body.length>4000||/[\u0000-\u0009\u000b-\u001f\u007f]/.test(body))return reject('body');
  return {title:stringField(s.title,'title',90),subject:stringField(s.subject,'subject',135),
    headline:stringField(s.headline,'headline',125),body,button:stringField(s.button,'button',48),path,
    image:choice(s.image,['','spiral-vase','falcon-wall-projection-lamp','shadow-palm','shadow-skyline','shadow-moon','joyful-planter','articulated-fox-charm','hoodie-name-pen-cup','cookie-coaster','name-pencil-topper','tyre-initial-keyring','cheese-phone-rest','pebble-cable-organiser']),
    locale:choice(s.locale,['all','en','ar']),segment:choice(s.segment,['all','buyers','prospects'])};
}
export function compose(s:Settings,person:string,key:string,project:string){
  const ar=s.locale==='ar',dir=ar?'rtl':'ltr',name=person||(ar?'صديق دكان':'friend');
  const merge=(text:string)=>text.replaceAll('{{name}}',()=>name);
  const url=new URL(s.path,brand);
  url.searchParams.set('utm_medium','email');url.searchParams.set('utm_campaign',project);
  const stop=brand+'/api/unsubscribe?key='+key+(ar?'&lang=ar':'');
  const notice=ar?'رسالة تسويقية من دكان. اشتركت في الأخبار والعروض.':'Marketing email from Dukaan. You opted in to news and offers.';
  const label=ar?'إلغاء الاشتراك':'Unsubscribe';
  const image=s.image?`<img style="width:100%;max-width:560px;display:block" src="${brand}/site/shop-media/in-use/${s.image}.webp" alt="">`:'';
  const text=[merge(s.headline),merge(s.body),s.button,url.href,notice,'info@fidukaan.com',label,stop].join('\n\n');
  const html=`<!doctype html><html lang="${ar?'ar':'en'}" dir="${dir}"><body style="background:#f4f3ef;margin:0;padding:18px 6px">
    <div style="max-width:560px;margin:auto;font:17px/1.6 Arial,sans-serif;color:#171721;background:#fff">
      <div style="padding:22px 30px;color:#1a20c9;font-size:21px;font-weight:800">Dukaan · دكان</div>${image}
      <div style="padding:28px 30px 38px"><h1 style="font-size:32px;line-height:1.18;margin:0">${encode(merge(s.headline))}</h1>
      <p style="margin:18px 0 28px">${encode(merge(s.body)).replaceAll('\n','<br>')}</p>
      <a href="${encode(url.href)}" style="display:inline-block;color:white;background:#1722c4;padding:12px 24px;text-decoration:none;border-radius:26px;font-weight:bold">${encode(s.button)}</a></div>
      <div style="padding:20px 30px;font-size:13px;color:#555561;border-top:1px solid #eaeaea">${notice}<br>
      <a href="mailto:info@fidukaan.com">info@fidukaan.com</a> · <a href="${encode(stop)}">${label}</a></div></div></body></html>`;
  return {subject:merge(s.subject),text,html,headers:{'List-Unsubscribe':'<'+stop+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}};
}

export async function mailDesk(db:D1Database,params:URLSearchParams,env:Env){
  const needle=(params.get('search')||'').trim().toLowerCase().slice(0,180);
  const state=choice(params.get('status')||'all',['all','none','subscribed','suppressed','unsubscribed']);
  const page=integer(Number(params.get('page')||0),'page',1000000);
  const where=` FROM shop_members m WHERE (?='all' OR marketing=?) AND (?='' OR instr(lower(coalesce(display_name,'')||' '||coalesce(address,email_key)),?)>0)`;
  const args=[state,state,needle,needle];
  const [stats,people,count,projects,log]=await db.batch<Record<string,unknown>>([
    db.prepare(`SELECT marketing,locale,count(*) n FROM shop_members GROUP BY marketing,locale`),
    db.prepare(`SELECT invite id,display_name name,coalesce(address,email_key) email,locale,marketing,joined_at joined,preference_at consent,${buyer} buyer${where} ORDER BY joined_at DESC,invite LIMIT 40 OFFSET ?`).bind(...args,page*40),
    db.prepare('SELECT count(*) n'+where).bind(...args),
    db.prepare(`SELECT p.*,(SELECT count(*) FROM mail_queue q WHERE q.project=p.id) total FROM mail_projects p ORDER BY updated DESC`),
    db.prepare(`SELECT project,state,count(*) n FROM mail_queue GROUP BY project,state`)
  ]);
  return {ready:Boolean(env.RESEND_API_KEY),stats:stats.results,people:people.results,count:count.results[0].n,page,
    projects:projects.results.map(p=>({...p,content:JSON.parse(String(p.content))})),log:log.results};
}
export async function editMail(db:D1Database,data:Input,env:Env){
  const now=Date.now(),action=data.action;
  if(action==='suppress'){
    const member=await db.prepare('SELECT email_key FROM shop_members WHERE invite=?').bind(stringField(data.id,'id',24)).first<{email_key:string}>();
    if(!member)return reject('missing',404);
    await db.batch(preferenceStatements(db,member.email_key,false,'staff'));
    return {ok:true};
  }
  if(action==='preview'){
    const s=parse(data.content),preview=compose(s,s.locale==='ar'?'نور':'Noor','preview','preview');
    const row=await db.prepare('SELECT count(*) n '+segment(s)).first<{n:number}>();
    return {html:preview.html,subject:preview.subject,count:row?.n||0};
  }
  if(action==='save'&&!data.id){
    const id=crypto.randomUUID(),content=parse(data.content);
    await db.prepare('INSERT INTO mail_projects(id,revision,state,content,updated) VALUES(?,1,?,?,?)')
      .bind(id,data.template===true?'template':'draft',JSON.stringify(content),now).run();
    return {id};
  }
  const id=stringField(data.id,'id',36),revision=integer(data.revision,'revision',100000000);
  const p=await db.prepare('SELECT * FROM mail_projects WHERE id=? AND revision=?').bind(id,revision).first<Project>();
  if(!p)return reject('stale',409);
  const editable=['draft','template'].includes(p.state);
  let change;
  if(action==='delete'&&editable)change=db.prepare('DELETE FROM mail_projects WHERE id=? AND revision=?').bind(id,revision);
  else if(action==='save'&&editable)change=db.prepare('UPDATE mail_projects SET content=?,updated=?,revision=revision+1 WHERE id=? AND revision=?')
    .bind(JSON.stringify(parse(data.content)),now,id,revision);
  else if(action==='test'&&editable){
    if(!env.RESEND_API_KEY)return reject('mail_unavailable',503);
    const demo=compose(JSON.parse(p.content),'Noor','preview','preview');
    await sendViaResend(env.RESEND_API_KEY,address,'studio-test/'+id+'/'+revision,{...demo,to:'info@fidukaan.com',subject:'[Preview] '+demo.subject,headers:undefined});
    return {ok:true};
  }else if(action==='schedule'&&p.state==='draft'){
    if(!env.RESEND_API_KEY)return reject('mail_unavailable',503);
    const s=parse(JSON.parse(p.content)),due=integer(data.due,'due',now+366*86400000)||now;
    if(due<now-60000||data.confirm!==true)return reject('confirm');
    const row=await db.prepare('SELECT count(*) n '+segment(s)).first<{n:number}>();
    if(!row?.n)return reject('empty');
    change=db.prepare("UPDATE mail_projects SET state='scheduled',due=?,updated=?,revision=revision+1 WHERE id=? AND revision=?").bind(due,now,id,revision);
  }else{
    const next=action==='pause'&&p.state==='running'?'paused':
      action==='resume'&&p.state==='paused'?'running':
      action==='cancel'&&p.state==='scheduled'?'draft':
      action==='cancel'&&['running','paused'].includes(p.state)?'cancelled':null;
    if(!next)return reject('state',409);
    change=db.prepare('UPDATE mail_projects SET state=?,updated=?,revision=revision+1 WHERE id=? AND revision=?').bind(next,now,id,revision);
  }
  if(!(await change.run()).meta.changes)return reject('stale',409);
  return {id};
}

// Only the scheduled Worker can deliver a released campaign. Claim each row
// before sending. Interrupted requests stay uncertain rather than sending twice.
export async function dispatchMail(db:D1Database,env:Env,limit=8){
  if(!env.RESEND_API_KEY)return;
  const now=Date.now();
  const p=await db.prepare(`SELECT * FROM mail_projects WHERE state IN ('scheduled','running') AND due<=? ORDER BY updated,id LIMIT 1`)
    .bind(now).first<Project>();
  if(!p)return;
  const s=parse(JSON.parse(p.content));
  if(p.state==='scheduled'){
    const [start]=await db.batch([
      db.prepare(`UPDATE mail_projects SET state='running',started=?,updated=?,revision=revision+1
        WHERE id=? AND revision=? AND state='scheduled'`).bind(now,now,p.id,p.revision),
      db.prepare(`INSERT OR IGNORE INTO mail_queue(project,member,state,updated)
        SELECT ?,m.email_key,'pending',? ${segment(s)} AND changes()=1`).bind(p.id,now)
    ]);
    if(!start.meta.changes)return;
  }
  await db.prepare("UPDATE mail_queue SET state='unknown' WHERE project=? AND state='sending' AND updated<?").bind(p.id,now-600000).run();
  const batch=await db.prepare(`SELECT member FROM mail_queue WHERE project=? AND state='pending' ORDER BY member LIMIT ?`)
    .bind(p.id,limit).all<{member:string}>();
  for(const [i,{member}] of batch.results.entries()){
    if(i)await new Promise(resolve=>setTimeout(resolve,650));
    const claimed=await db.prepare(`UPDATE mail_queue SET state='sending',updated=?,attempts=attempts+1
      WHERE project=? AND member=? AND state='pending' AND EXISTS(SELECT 1 FROM mail_projects WHERE id=? AND state='running')`)
      .bind(Date.now(),p.id,member,p.id).run();
    if(!claimed.meta.changes)continue;
    const contact=await db.prepare('SELECT address,display_name,stop_key '+segment(s)+' AND m.email_key=?').bind(member)
      .first<{address:string;display_name:string;stop_key:string}>();
    let status='skipped',receipt=null;
    if(contact){
      try{
        const msg=compose(s,contact.display_name,contact.stop_key,p.id);
        receipt=await sendViaResend(env.RESEND_API_KEY,address,'newsletter/'+p.id+'/'+await memberDigest(member),{...msg,to:contact.address});
        status='accepted';
      }catch(error){status=error instanceof MailNotAccepted?'failed':'unknown';}
    }
    await db.prepare('UPDATE mail_queue SET state=?,receipt=?,updated=? WHERE project=? AND member=?').bind(status,receipt,Date.now(),p.id,member).run();
    if(status==='failed')break;
  }
  await db.prepare(`UPDATE mail_projects SET updated=?,state=CASE WHEN EXISTS(SELECT 1 FROM mail_queue
    WHERE project=? AND state IN ('pending','sending')) THEN 'running' ELSE 'complete' END
    WHERE id=? AND state='running'`).bind(Date.now(),p.id,p.id).run();
}
