import {scryptSync,timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {newQuoteToken,tokenHash,sendViaResend} from './quote-mail';
import {teamSession} from './studio-team';

const cookie='__Host-dukaan-staff';
const lifetime=12*3600;
const recoveryMinutes=30;
const validToken=(value:string)=>/^[a-f0-9]{64}$/.test(value);
const usernamePattern=/^[a-z0-9][a-z0-9._-]{2,31}$/;
const normalize=(value:unknown)=>typeof value==='string'?value.trim().toLowerCase():'';
const hashPassword=(password:string,salt:string)=>scryptSync(password,Buffer.from(salt,'hex'),32,{
  N:32768,r:8,p:3,maxmem:48*1024*1024
});
type Store={DB?:D1Database,ADMIN_EMAIL?:string,RESEND_API_KEY?:string};
type Wait=(job:Promise<unknown>)=>void;
type Login={email:string,username:string,digest:string,salt:string,generation:string};
function sessionKey(header:string|null) {
  const value=header?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookie+'='))?.slice(cookie.length+1) || '';
  return validToken(value)?value:'';
}
function reply(data:unknown,status=200,token?:string) {
  const headers=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
  if(token!==undefined)headers.set('Set-Cookie',cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(token?lifetime:0));
  return Response.json(data,{status,headers});
}
export async function staffIdentity(db:D1Database|undefined,header:string|null){
  const key=sessionKey(header);
  if(!db||!key)return null;
  const login=await db.prepare(`SELECT l.email,l.username FROM studio_sessions s JOIN studio_logins l
    ON s.email=l.email AND s.generation=l.generation WHERE s.token=? AND s.expires>?`)
    .bind(await tokenHash(key),Date.now()).first<{email:string,username:string}>();
  return login?{...login,userId:'studio:'+login.email}:null;
}
async function allowed(db:D1Database,owner:string|undefined,email:string){
  return Boolean((await teamSession(db,owner,{email,userId:'lookup'}))?.role);
}
// A conditional write reserves each attempt, including simultaneous requests.
async function reserve(db:D1Database,bucket:string,max:number,window:number){
  const now=Date.now();
  const result=await db.prepare(`INSERT INTO studio_login_limits VALUES (?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET
      attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,
      expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END
    WHERE expires<=? OR attempts<?`).bind(bucket,now+window,now,now,now,max).run();
  return result.meta.changes===1;
}

async function sendSetup(db:D1Database,owner:string,key:string,email:string,ar:boolean,invite=false) {
  if(!await allowed(db,owner,email))return 'denied';
  // Public recovery cannot provision staff. The configured owner can bootstrap
  // their own account and invite enabled members who have no login yet.
  const existing=await db.prepare('SELECT 1 FROM studio_logins WHERE email=?').bind(email).first();
  if(invite ? existing||email===normalize(owner) : !existing&&email!==normalize(owner))return 'denied';
  if(!await reserve(db,'mail:'+await tokenHash(email),3,30*60000))return 'slow';
  const secret=newQuoteToken();
  await db.prepare('INSERT INTO studio_password_links VALUES (?,?,?)')
    .bind(await tokenHash(secret),email,Date.now()+recoveryMinutes*60000).run();
  // The secret remains in the browser fragment until the recipient submits a password.
  const link='https://fidukaan.com/dashboard'+(ar?'?lang=ar':'')+'#setup='+secret;
  await sendViaResend(key,'DUKAAN <info@fidukaan.com>','team/'+crypto.randomUUID(),{
    to:email,subject:ar?'تعيين كلمة مرور فريق دكان':'Set your DUKAAN team password',
    text:[ar?'افتح الرابط لتعيين اسم المستخدم وكلمة المرور. الرابط صالح لمرة واحدة لمدة ٣٠ دقيقة.':'Use this private link to set your username and password. It works once and expires in 30 minutes.',
      '',link,'',ar?'إذا لم تطلب ذلك، تجاهل هذه الرسالة ولا تشارك الرابط.':'If you did not request this, ignore this email. Do not share the link.'].join('\n')
  });
  return 'sent';
}

async function setupEmail(db:D1Database,owner:string,secret:unknown) {
  if(typeof secret!=='string'||!validToken(secret))return null;
  const link=await db.prepare('SELECT email FROM studio_password_links WHERE token=? AND expires>?')
    .bind(await tokenHash(secret),Date.now()).first<{email:string}>();
  return link&&await allowed(db,owner,link.email)?link.email:null;
}

export async function passwordRequest(request:Request,env:Store,wait:Wait){
  const db=env.DB, owner=env.ADMIN_EMAIL;
  const fail=(error:string,status=400)=>reply({error},status);
  const limited=()=>fail('slow',429);
  const url=new URL(request.url);
  if(request.method!=='POST'||request.headers.get('origin')!==url.origin||
     request.headers.get('X-Dukaan')!=='team'||request.headers.get('content-type')?.split(';')[0]!=='application/json')
    return fail('denied',403);
  if(!db||!owner)return fail('unavailable',503);
  try{
    if(Number(request.headers.get('content-length'))>4096||!request.body)return fail('invalid');
    const reader=request.body.getReader(),decoder=new TextDecoder();
    let size=0,raw='';
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>4096){await reader.cancel();return fail('invalid')}
      raw+=decoder.decode(value,{stream:true});
    }
    let input;
    try{input=JSON.parse(raw+decoder.decode())}catch{return fail('invalid')}
    const action=input?.action;
    const current=sessionKey(request.headers.get('cookie'));
    if(action==='logout'){
      if(current)await db.prepare('DELETE FROM studio_sessions WHERE token=?').bind(await tokenHash(current)).run();
      return reply({ok:true},200,'');
    }
    if(!['login','request','setup','invite','checkSetup'].includes(action))return fail('invalid');
    const ip=await tokenHash(request.headers.get('CF-Connecting-IP')||'local');
    if(!await reserve(db,action+':ip:'+ip,action==='request'?6:30,15*60000))return limited();
    if(action==='checkSetup'){
      return await setupEmail(db,owner,input.token)?reply({ok:true}):fail('expired');
    }
    if(action==='invite'){
      const identity=await staffIdentity(db,request.headers.get('cookie'));
      if((await teamSession(db,owner,identity))?.role!=='owner')return fail('denied',403);
      const email=normalize(input.email);
      if(!email||email.length>254||!email.includes('@'))return fail('invalid');
      if(!env.RESEND_API_KEY)return fail('mailOffline',503);
      const result=await sendSetup(db,owner,env.RESEND_API_KEY,email,input.lang==='ar',true);
      return result==='sent'?reply({ok:true}):result==='slow'?limited():fail('stale',409);
    }
    if(action==='request'){
      const email=normalize(input.email);
      if(!env.RESEND_API_KEY)return fail('mailOffline',503);
      if(!email||email.length>254||!email.includes('@'))return fail('invalid');
      // Respond independently of membership and mail delivery. Never log the link.
      wait(sendSetup(db,owner,env.RESEND_API_KEY,email,input.lang==='ar')
        .catch(()=>console.error('Dashboard setup email could not be delivered.')));
      return reply({ok:true});
    }
    const username=normalize(input.username);
    const password=typeof input.password==='string'?input.password:'';
    if(!usernamePattern.test(username)||!password||password.length>256)return fail(action==='login'?'incorrect':'invalid');
    if(action==='setup'){
      if([...password].length<15||!password.trim()||password.toLowerCase().trim()===username)return fail('weak');
      const email=await setupEmail(db,owner,input.token);
      if(!email)return fail('expired');
      const token=await tokenHash(input.token);
      const salt=newQuoteToken(),digest=hashPassword(password,salt).toString('hex');
      try{
        const result=await db.prepare(`INSERT INTO studio_logins(email,username,salt,digest,generation,updated)
          SELECT email,?,?,?,?,? FROM studio_password_links WHERE token=? AND expires>?
          ON CONFLICT(email) DO UPDATE SET username=excluded.username,salt=excluded.salt,digest=excluded.digest,
          generation=excluded.generation,updated=excluded.updated`)
          .bind(username,salt,digest,newQuoteToken(),Date.now(),token,Date.now()).run();
        if(!result.meta.changes)return fail('expired');
      }catch(error){
        if(String(error).includes('UNIQUE constraint failed: studio_logins.username'))return fail('taken',409);
        throw error;
      }
      await db.prepare('DELETE FROM studio_login_limits WHERE bucket IN (?,?)')
        .bind('user:'+await tokenHash(username),'mail:'+await tokenHash(email)).run();
      return reply({ok:true},200,'');
    }
    const bucket='user:'+await tokenHash(username);
    if(!await reserve(db,bucket,8,15*60000))return limited();
    const login=await db.prepare('SELECT * FROM studio_logins WHERE username=?').bind(username).first<Login>();
    const actual=hashPassword(password,login?.salt||newQuoteToken());
    if(!timingSafeEqual(actual,Buffer.from(login?.digest||newQuoteToken(),'hex'))||!login||
       !await allowed(db,owner,login.email))return fail('incorrect',401);
    const secret=newQuoteToken(),now=Date.now();
    const result=await db.batch([
      db.prepare('DELETE FROM studio_sessions WHERE token=?').bind(await tokenHash(current)),
      db.prepare(`INSERT INTO studio_sessions(token,email,generation,expires)
        SELECT ?,email,generation,? FROM studio_logins WHERE email=? AND generation=?`)
        .bind(await tokenHash(secret),now+lifetime*1000,login.email,login.generation),
      db.prepare('DELETE FROM studio_login_limits WHERE bucket=?').bind(bucket)
    ]);
    if(!result[1].meta.changes)return fail('incorrect',401);
    return reply({ok:true},200,secret);
  }catch{return fail('unavailable',503)}
}
