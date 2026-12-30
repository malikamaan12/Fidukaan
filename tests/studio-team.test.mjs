import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {cloudflareRequest} from '../lib/cloudflare-auth.mjs';

const entry=fileURLToPath(new URL('../lib/studio-team.ts',import.meta.url));
const bundle=await build({entryPoints:[entry],write:false,format:'esm',platform:'node'});
const {teamRequest,teamSession,permitted}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const migration=await readFile(new URL('../drizzle/0054_studio_team.sql',import.meta.url),'utf8');
const logins=await readFile(new URL('../drizzle/0055_studio_logins.sql',import.meta.url),'utf8');
const root='owner@example.com', origin='https://shop.example';
const member='team@example.com', invite={action:'add',email:member,name:'Team member',role:'orders'};
const id=email=>email?{userId:'verified',email}:null;
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(migration);sqlite.exec(logins);
 const db={prepare(sql){const stmt=sqlite.prepare(sql);return {bind(...args){
  return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})};
 }}}};
 const session=email=>teamSession(db,root,id(email));
 const request=(email,body,path='',headers={})=>teamRequest(new Request(origin+'/api/team'+path,{
  method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
  headers:{origin,'X-Dukaan':'team','Content-Type':'application/json',...headers}
 }),db,root,id(email));
 return {db,session,request};
}

test('dashboard discloses only the verified user and grants no implicit staff access',async()=>{
 const {request,session,db}=fixture();
 const guest=await request(null);
 assert.match(guest.headers.get('cache-control'),/no-store/);
 assert.deepEqual(await guest.json(),{user:null});
 assert.equal((await session(member)).role,null);
 assert.equal(await teamSession(db,root,{userId:'',email:root}),null);
 assert.equal((await session('Owner@Example.com')).role,'owner');
 assert.equal((await request(null,null,'?members=1')).status,403);
 assert.equal((await request(member,null,'?members=1')).status,403);
 assert.equal((await request(member,invite)).status,403);
 assert.equal((await request(root,invite)).status,201);
 assert.equal((await teamSession(db,undefined,id(member))).role,null);
 assert.equal((await teamSession(undefined,root,id(root))).role,'owner');
 assert.equal((await teamSession(undefined,root,id(member))).role,null);
});
test('only owner maintains accounts, with explicit server permissions for each role',async()=>{
 const {session,request}=fixture();
 for(const role of ['orders','inventory','admin']){
  const email=role+'@example.com';
  assert.equal((await request(root,{...invite,role,email})).status,201);
  const account=await session(email);
  for(const area of ['admin','orders','inventory']){
   assert.equal(permitted(account,area),role==='admin'||role===area);
   assert.equal(permitted(await session(root),area),true);
   assert.equal(permitted(null,area),false);
   assert.equal(permitted(await session('visitor@example.com'),area),false);
  }
  assert.equal((await request(email,null,'?members=1')).status,403);
  assert.equal((await request(email,invite)).status,403);
 }
 const {members}=await (await request(root,null,'?members=1')).json();
 assert.equal(members.length,3);
 assert.deepEqual(Object.keys(members[0]).sort(),['changed_at','email','enabled','name','revision','role','username']);
});
test('case-insensitive membership, concurrent edits, changes and disabling affect the next request',async()=>{
 const {session,request}=fixture();
 assert.equal((await request(root,{...invite,email:member.toUpperCase()})).status,201);
 assert.equal((await request(root,{...invite,role:'admin'})).status,409);
 assert.equal((await session(member)).role,'orders');
 const update={...invite,action:'update',enabled:true,role:'inventory',revision:1};
 assert.ok((await request(root,update)).ok);
 assert.equal((await session(member)).role,'inventory');
 assert.equal((await request(root,{...update,role:'admin'})).status,409);
 assert.ok((await request(root,{...update,revision:2,enabled:false})).ok);
 assert.equal((await session(member)).role,null);
 assert.ok((await request(root,{...update,revision:3})).ok);
 assert.equal((await session(member)).role,'inventory');
});
test('rejects invalid account data and any attempt to edit the configured owner',async()=>{
 const {request}=fixture();
 for(const fields of [{email:'bad'},{name:' '},{name:'a'.repeat(81)},{role:'owner'},{role:'anything'},
  {email:root.toUpperCase()},{action:'update',email:root,revision:1,enabled:false},
  {action:'update',revision:1,enabled:'true'},{action:'update',revision:0,enabled:true}]){
  assert.equal((await request(root,{...invite,...fields})).status,400);
 }
 for(const headers of [{origin:'https://other.example'},{origin:''},{'X-Dukaan':'wrong'},{'Content-Type':'text/plain'}]){
  assert.equal((await request(root,invite,'',headers)).status,403);
 }
 assert.deepEqual(await (await request(root,null,'?members=1')).json(),{members:[]});
});
test('legacy staff sign-ins stay on the shop dashboard without changing partner access',async()=>{
 const login=path=>cloudflareRequest(new Request('https://fidukaan.com/signin-with-chatgpt?return_to='+encodeURIComponent(path)),{});
 for(const target of ['/dashboard?lang=ar','/site/?lang=en#/admin','/site/approvals?admin=1&lang=ar','/site/#/admin/inventory']){
  const result=await login(target);
  assert.equal(result.status,302);
  const url=new URL(result.headers.get('location'));
  assert.equal(url.origin,'https://fidukaan.com');
  assert.equal(url.pathname,'/dashboard');
  assert.equal(url.searchParams.get('lang'),target.includes('lang=ar')?'ar':null);
 }
 for(const path of ['//invalid.example/','/site/#/partners','/site/approvals?lang=en#private']){
  assert.equal((await login(path)).status,503);
 }
});
