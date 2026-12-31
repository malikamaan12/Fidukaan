import {timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
import type {ChatGPTUser} from '../app/chatgpt-auth';
import {newQuoteToken,tokenHash} from './quote-mail';
import {hashPassword,normalize,reserve,usernamePattern,validToken} from './password-core';
import {integer,reject,type Input} from './partner-data';
import {partnerInput,partnerFailure,partnerJson} from './partner-http';

const cookie='__Host-dukaan-partner';
const lifetime=12*3600;
type Login={partner_id:string,username:string,salt:string,digest:string,version:number};
type Identity=ChatGPTUser & {username?:string};
const secretOf=(request:Request)=>{
  const key=request.headers.get('cookie')?.split(';').map(s=>s.trim())
    .find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)||'';
  return validToken(key)?key:'';
};
const result=(secret:string)=>{
  const response=partnerJson({ok:true});
  response.headers.set('Set-Cookie',cookie+'='+secret+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(secret?lifetime:0));
  return response;
};
function sameSite(request:Request){
  if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin||
      request.headers.get('X-Dukaan')!=='partner')reject('not_authorized',403);
}
async function limit(db:D1Database,request:Request,action:string,username:string){
  const ip=await tokenHash(request.headers.get('CF-Connecting-IP')||'local');
  const bucket='partner:'+action+':user:'+await tokenHash(username);
  if(!await reserve(db,'partner:'+action+':ip:'+ip,30,900000)||
     !await reserve(db,bucket,8,900000))return reject('slow',429);
  return bucket;
}
function matches(password:string,row:Login|null){
  const actual=hashPassword(password,row?.salt||newQuoteToken());
  return timingSafeEqual(actual,Buffer.from(row?.digest||newQuoteToken(),'hex'))&&!!row;
}

// This resolver is only for partner and vendor routes. Do not set global identity headers.
export async function partnerUser(db:D1Database,request:Request,verified:()=>Promise<ChatGPTUser|null>):Promise<Identity|null>{
  const key=secretOf(request);
  if(key){
    const row=await db.prepare(`SELECT a.user_id,a.email,a.name,l.username FROM partner_sessions s
      JOIN partner_logins l ON l.partner_id=s.partner_id AND l.version=s.version
      JOIN partner_accounts a ON a.id=s.partner_id
      WHERE s.token=? AND s.expires>? AND a.status IN ('active','paused')`)
      .bind(await tokenHash(key),Date.now()).first<{user_id:string,email:string,name:string,username:string}>();
    if(row?.user_id)return {userId:row.user_id,email:row.email,fullName:row.name,displayName:row.name,username:row.username};
  }
  // Email remains available for applications and first setup only. An existing
  // Access cookie must not restore a signed-out password account.
  const legacy=await verified();
  if(!legacy)return null;
  const protectedAccount=await db.prepare(`SELECT 1 FROM partner_accounts a JOIN partner_logins l ON l.partner_id=a.id
    WHERE a.user_id=? OR a.email_key=?`).bind(legacy.userId,normalize(legacy.email)).first();
  return protectedAccount?null:legacy;
}

export async function loginDetails(db:D1Database,id:string){
  return await db.prepare('SELECT username,version FROM partner_logins WHERE partner_id=?')
    .bind(id).first<{username:string,version:number}>()||{username:'',version:0};
}

// Callers supply a staff-authorized id or the current partner's server-resolved id.
export async function setPartnerPassword(db:D1Database,request:Request,id:string,input:Input,admin:boolean){
  sameSite(request);
  const username=normalize(input.username),password=input.password;
  const version=integer(input.version,'version',Number.MAX_SAFE_INTEGER);
  if(!usernamePattern.test(username))return reject('bad_username');
  if(typeof password!=='string'||password.length>256||[...password].length<15||!password.trim()||
      normalize(password)===username)return reject('weak');
  const current=await db.prepare('SELECT * FROM partner_logins WHERE partner_id=?').bind(id).first<Login>();
  if((current?.version||0)!==version)return reject('login_changed',409);
  if(!admin&&current){
    const old=input.currentPassword;
    await limit(db,request,'change',current.username);
    if(typeof old!=='string'||old.length>256||!matches(old,current))return reject('wrong_password');
  }
  const salt=newQuoteToken(),digest=hashPassword(password,salt).toString('hex');
  // Conditional insert/update prevents a stale form from resetting a newer password.
  const query=version===0?
    `INSERT INTO partner_logins(username,salt,digest,updated,partner_id,version)
     SELECT ?,?,?,?,id,1 FROM partner_accounts WHERE id=? AND status='active'
     ON CONFLICT(partner_id) DO NOTHING`:
    `UPDATE partner_logins SET username=?,salt=?,digest=?,updated=?,version=version+1
     WHERE partner_id=? AND version=? AND EXISTS
       (SELECT 1 FROM partner_accounts WHERE id=partner_id AND status IN ('active','paused'))`;
  try{
    const saved=await db.prepare(query).bind(username,salt,digest,Date.now(),id,...(version?[version]:[])).run();
    if(!saved.meta.changes)return reject('login_changed',409);
  }catch(error){
    if(String(error).includes('UNIQUE constraint failed: partner_logins.username'))return reject('taken',409);
    throw error;
  }
  await db.prepare('DELETE FROM studio_login_limits WHERE bucket IN (?,?)')
    .bind('partner:login:user:'+await tokenHash(username),'partner:change:user:'+await tokenHash(username)).run();
  return partnerJson({ok:true,id});
}

export async function partnerPasswordRequest(request:Request,db?:D1Database){
  try{
    sameSite(request);
    if(!db)return reject('storage_unavailable',503);
    const input=await partnerInput(request);
    const key=secretOf(request);
    if(input.action==='logout'){
      if(key)await db.prepare('DELETE FROM partner_sessions WHERE token=?').bind(await tokenHash(key)).run();
      return result('');
    }
    if(input.action!=='login')return reject('invalid_field');
    const username=normalize(input.username),password=input.password;
    if(!usernamePattern.test(username)||typeof password!=='string'||!password||password.length>256)
      return reject('incorrect',401);
    const bucket=await limit(db,request,'login',username);
    const login=await db.prepare(`SELECT l.* FROM partner_logins l JOIN partner_accounts a ON a.id=l.partner_id
      WHERE l.username=? AND a.status IN ('active','paused')`).bind(username).first<Login>();
    if(!matches(password,login)||!login)return reject('incorrect',401);
    const now=Date.now(),secret=newQuoteToken();
    const writes=await db.batch([
      db.prepare('DELETE FROM partner_sessions WHERE token=?').bind(await tokenHash(key)),
      // Claim the invitation only after a correct password. Preserve any existing verified identity.
      db.prepare(`UPDATE partner_accounts SET user_id='partner:'||id,revision=revision+1,updated_at=?
        WHERE id=? AND user_id IS NULL AND status='active' AND EXISTS
        (SELECT 1 FROM partner_logins WHERE partner_id=? AND version=?)`)
        .bind(now,login.partner_id,login.partner_id,login.version),
      db.prepare(`INSERT INTO partner_sessions(token,partner_id,version,expires)
        SELECT ?,l.partner_id,l.version,? FROM partner_logins l JOIN partner_accounts a ON a.id=l.partner_id
        WHERE l.partner_id=? AND l.version=? AND a.user_id IS NOT NULL AND a.status IN ('active','paused')`)
        .bind(await tokenHash(secret),now+lifetime*1000,login.partner_id,login.version),
      db.prepare('DELETE FROM studio_login_limits WHERE bucket=?').bind(bucket)
    ]);
    if(!writes[2].meta.changes)return reject('incorrect',401);
    return result(secret);
  }catch(error){return partnerFailure(error);}
}
