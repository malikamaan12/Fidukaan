import type { ChatGPTUser } from '../app/chatgpt-auth';

export class PartnerError extends Error {
  constructor(readonly code:string,readonly status=400,readonly field?:string) {super(code);}
}
export const reject=(code:string,status=400,field?:string):never=>{throw new PartnerError(code,status,field);};
export type Input=Record<string,unknown>;
export function object(value:unknown,field:string):Input {
  if(!value||typeof value!=='object'||Array.isArray(value))return reject('invalid_field',400,field);
  return value as Input;
}
export function stringField(value:unknown,field:string,max:number,required=true) {
  if(!required && value===undefined)return '';
  if(typeof value!=='string')return reject('invalid_field',400,field);
  const clean=value.trim();
  if((required&&!clean)||clean.length>max||/[\u0000-\u001f\u007f]/.test(clean))return reject('invalid_field',400,field);
  return clean;
}
export function integer(value:unknown,field:string,max:number) {
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0||value>max)return reject('invalid_field',400,field);
  return value;
}
function choice(value:unknown,field:string,values:readonly string[]){
  if(typeof value!=='string'||!values.includes(value))return reject('invalid_field',400,field);
  return value;
}
export const roles=['influencer','vendor','supplier'] as const;
export const statuses=['pending','active','paused','declined'] as const;
export const roleOf=(v:unknown)=>choice(v,'role',roles);
export const statusOf=(v:unknown)=>choice(v,'status',statuses);
export const revisionOf=(v:unknown)=>integer(v,'expectedRevision',Number.MAX_SAFE_INTEGER);
export const uuid=(v:unknown,field:string)=>{
  if(typeof v!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v))return reject('invalid_field',400,field);
  return v.toLowerCase();
};
export function emailOf(v:unknown,field='email'){
  const email=stringField(v,field,254);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))return reject('invalid_field',400,field);
  return email;
}
export const pageSize=25;
export function pageNumber(url:URL,key:string){
  const raw=url.searchParams.get(key)??'0';
  if(!/^\d{1,7}$/.test(raw))return reject('invalid_field',400,key);
  return Number(raw);
}
export type AccountRow={
  id:string;user_id:string|null;email:string;name:string;role:string;company:string;phone:string;website:string;
  locale:string;payout_method:string;payout_contact:string;status:string;code:string;default_bps:number;
  revision:number;created_at:number;updated_at:number
};
export function accountDto(a:AccountRow) {
  return {id:a.id,claimed:a.user_id!==null,email:a.email,name:a.name,role:a.role,company:a.company,phone:a.phone,
    website:a.website,locale:a.locale,payoutMethod:a.payout_method,payoutContact:a.payout_contact,status:a.status,code:a.code,
    defaultBps:a.default_bps,revision:a.revision,createdAt:a.created_at,updatedAt:a.updated_at};
}
export const ownAccount=(db:D1Database,user:ChatGPTUser)=>db.prepare('SELECT * FROM partner_accounts WHERE user_id=?').bind(user.userId).first<AccountRow>();
export const invitation=(db:D1Database,user:ChatGPTUser)=>db.prepare('SELECT * FROM partner_accounts WHERE email_key=? AND user_id IS NULL').bind(user.email.trim().toLowerCase()).first<AccountRow>();
export async function accountById(db:D1Database,id:string) {
  const a=await db.prepare('SELECT * FROM partner_accounts WHERE id=?').bind(id).first<AccountRow>();
  return a||reject('not_found',404);
}
export function profileFields(d:Input) {
  const name=stringField(d.name,'name',120),company=stringField(d.company,'company',160,false),
    phone=stringField(d.phone,'phone',40,false),website=stringField(d.website,'website',500,false);
  if(website){
    let parsed:URL;try{parsed=new URL(website);}catch{return reject('invalid_field',400,'website');}
    if(!['https:','http:'].includes(parsed.protocol)||parsed.username||parsed.password)return reject('invalid_field',400,'website');
  }
  const locale=choice(d.locale??'en','locale',['en','ar']);
  const payoutMethod=choice(d.payoutMethod??'contact','payoutMethod',['contact','bank_transfer','wallet']);
  const payoutContact=stringField(d.payoutContact,'payoutContact',254,false);
  if(payoutContact)emailOf(payoutContact,'payoutContact');
  return {name,company,phone,website,locale,payoutMethod,payoutContact};
}

export async function createPartner(db:D1Database,raw:Input,user:ChatGPTUser|null) {
  const profile=user?object(raw.profile,'profile'):raw;
  const role=roleOf(profile.role),p=profileFields(profile),email=emailOf(user?.email??raw.email);
  const defaultBps=user?0:integer(raw.defaultBps??0,'defaultBps',10000);
  const now=Date.now(),key=email.toLowerCase(),id=crypto.randomUUID();
  if(user && await invitation(db,user))return reject('claim_invitation',409);
  // Never bind an identity from user-supplied profile fields. Only a verified sign-in can claim the email.
  for(let attempt=0;attempt<3;attempt++){
    const code='DUK-'+crypto.randomUUID().replace(/-/g,'').slice(0,10).toUpperCase();
    const result=await db.prepare('INSERT OR IGNORE INTO partner_accounts (id,user_id,email,email_key,name,role,company,phone,website,locale,payout_method,payout_contact,status,code,default_bps,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)')
      .bind(id,user?.userId??null,email,key,p.name,role,p.company,p.phone,p.website,p.locale,p.payoutMethod,p.payoutContact,user?'pending':'active',code,defaultBps,now,now).run();
    if(result.meta.changes)return {id,created:true};
    const own=user && await ownAccount(db,user);
    if(own)return {id:own.id,created:false};
    if(await db.prepare('SELECT 1 FROM partner_accounts WHERE email_key=?').bind(key).first())return reject('duplicate_email',409,'email');
  }
  return reject('storage_unavailable',503);
}
export async function claimPartner(db:D1Database,user:ChatGPTUser) {
  const already=await ownAccount(db,user);
  if(already)return already.id;
  const key=user.email.trim().toLowerCase(),now=Date.now();
  const result=await db.prepare('UPDATE OR IGNORE partner_accounts SET user_id=?,revision=revision+1,updated_at=? WHERE email_key=? AND user_id IS NULL')
    .bind(user.userId,now,key).run();
  const claimed=await ownAccount(db,user);
  if(claimed)return claimed.id;
  return reject(result.meta.changes?'revision_conflict':'not_found',result.meta.changes?409:404);
}
export async function editProfile(db:D1Database,user:ChatGPTUser,raw:Input) {
  const account=await ownAccount(db,user);
  if(!account)return reject('not_found',404);
  const profile=object(raw.profile,'profile'),p=profileFields(profile);
  if(profile.role!==undefined && profile.role!==account.role)return reject('invalid_field',400,'role');
  const result=await db.prepare('UPDATE partner_accounts SET name=?,company=?,phone=?,website=?,locale=?,payout_method=?,payout_contact=?,revision=revision+1,updated_at=? WHERE id=? AND user_id=? AND revision=?')
    .bind(p.name,p.company,p.phone,p.website,p.locale,p.payoutMethod,p.payoutContact,Date.now(),account.id,user.userId,revisionOf(raw.expectedRevision)).run();
  if(!result.meta.changes)return reject('revision_conflict',409);
  return account.id;
}
export async function editTerms(db:D1Database,id:string,d:Input) {
  const role=roleOf(d.role),status=statusOf(d.status),bps=integer(d.defaultBps,'defaultBps',10000);
  const result=await db.prepare('UPDATE partner_accounts SET role=?,status=?,default_bps=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?')
    .bind(role,status,bps,Date.now(),id,revisionOf(d.expectedRevision)).run();
  if(!result.meta.changes){await accountById(db,id);return reject('revision_conflict',409);}
}
function partnerFilter(url:URL){
  const search=stringField(url.searchParams.get('search')||'','search',200,false);
  const role=url.searchParams.get('role'),status=url.searchParams.get('status');
  const clauses:string[]=[],bindings:string[]=[];
  if(role){clauses.push('role=?');bindings.push(roleOf(role));}
  if(status){clauses.push('status=?');bindings.push(statusOf(status));}
  if(search){
    clauses.push("instr(lower(name||' '||email||' '||company||' '||code),lower(?))>0");
    bindings.push(search);
  }
  const from=' FROM partner_accounts'+(clauses.length?' WHERE '+clauses.join(' AND '):'');
  return {from,bindings};
}
export async function partnerDirectory(db:D1Database,url:URL){
  const {from,bindings}=partnerFilter(url);
  const rows=await db.prepare('SELECT name,email,company,phone,website,role,status,code,created_at'+from+' ORDER BY name,email,id LIMIT 10001').bind(...bindings).all();
  if(rows.results.length>10000)return reject('export_too_large');
  return {accounts:rows.results};
}
export async function listPartners(db:D1Database,url:URL){
  const page=pageNumber(url,'page'),{from,bindings}=partnerFilter(url);
  const [total,list,counts]=await db.batch([
    db.prepare('SELECT count(*) AS total'+from).bind(...bindings),
    db.prepare('SELECT *'+from+' ORDER BY created_at DESC,id LIMIT ? OFFSET ?').bind(...bindings,pageSize,page*pageSize),
    db.prepare('SELECT status,role,COUNT(*) AS total FROM partner_accounts GROUP BY status,role')
  ]);
  const summary:Record<string,number>={},roleSummary:Record<string,number>={};
  const summaryRole=url.searchParams.get('role')||'';
  for(const row of counts.results as {status:string;role:string;total:number}[]){
    summary[row.status]=(summary[row.status]||0)+row.total;
    if(row.role===summaryRole)roleSummary[row.status]=row.total;
  }
  return {accounts:(list.results as AccountRow[]).map(accountDto),total:Number((total.results[0] as {total:number}).total),page,pageSize,
    summary,summaryRole,roleSummary};
}
