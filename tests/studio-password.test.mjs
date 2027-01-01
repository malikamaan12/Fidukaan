import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const bundle=await build({entryPoints:[fileURLToPath(new URL('../lib/dashboard-page.ts',import.meta.url)),fileURLToPath(new URL('../lib/studio-password.ts',import.meta.url))],outdir:'test-build',bundle:true,write:false,format:'esm',platform:'node'});
const [{staffRedirect,dashboardPage},{passwordRequest,staffIdentity}]=await Promise.all(bundle.outputFiles.map(file=>import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))));
const sql=await Promise.all(['0054_studio_team','0055_studio_logins'].map(name=>readFile(new URL('../drizzle/'+name+'.sql',import.meta.url),'utf8')));
const origin='https://fidukaan.com',owner='owner@example.com',staff='member@example.com';
const setup={action:'setup',username:'Studio.User',password:'unique test passphrase 32849'};
const login={...setup,action:'login',username:'studio.user'};
function harness(t){
 const sqlite=new DatabaseSync(':memory:');
 for(const source of sql)sqlite.exec(source);
 sqlite.prepare("INSERT INTO studio_team(email,name,role,changed_at,changed_by) VALUES (?,?,'orders',1,?)").run(staff,'Test',owner);
 const db={prepare(s){
  const statement=sqlite.prepare(s);
  return {bind(...args){return {first:()=>statement.get(...args),run:()=>({meta:statement.run(...args)})}}};
 },batch:queries=>queries.map(stmt=>stmt.run())};
 const jobs=[],messages=[];
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(url,'https://api.resend.com/emails');
  messages.push(JSON.parse(init.body));return Response.json({id:'fixture'});
 });
 const call=(data,cookie='',headers={})=>passwordRequest(new Request(origin+'/api/team/auth',{
  method:'POST',headers:{'Content-Type':'application/json','X-Dukaan':'team',origin,cookie,...headers},body:JSON.stringify(data)
 }),{DB:db,ADMIN_EMAIL:owner,RESEND_API_KEY:'fixture'},job=>jobs.push(job));
 async function issue(email=owner,inviter=''){
  const before=messages.length;
  const response=await call({action:inviter?'invite':'request',email},inviter);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  await Promise.all(jobs);
  if(before===messages.length)return null;
  const msg=messages.at(-1);
  assert.deepEqual(msg.to,[email]);assert.doesNotMatch(msg.text,/unique test passphrase/);
  return msg.text.match(/https:\/\/fidukaan\.com\/dashboard#setup=([a-f0-9]{64})/)[1];
 }
 const identity=c=>staffIdentity(db,c);
  const page=(path,cookie='')=>dashboardPage(new Request(origin+'/dashboard'+path,{headers:{cookie}}),{
  DB:db,ADMIN_EMAIL:owner,ASSETS:{fetch:async()=>new Response('<html lang="en"><head></head></html>')}
 });
 async function ownerLogin(){
  await call({...setup,token:await issue(),username:'shop.owner'});
  return (await call({...login,username:'shop.owner'})).headers.get('set-cookie').split(';')[0];
 }
 return {call,issue,identity,sqlite,page,ownerLogin,messages};
}

test('only registered active emails can set a username, links are private, single-use and expire',async t=>{
 const {call,issue,sqlite}=harness(t);
 assert.equal(await issue('unknown@example.com'),null);
 const token=await issue();
 assert.ok(token);
 assert.notEqual(sqlite.prepare('SELECT token FROM studio_password_links').get().token,token);
 assert.equal((await call({...setup,token,password:'short'})).status,400);
 assert.equal((await call({...setup,token})).status,200);
 assert.equal((await call({...setup,token})).status,400);
 const adminCookie=(await call(login)).headers.get('set-cookie').split(';')[0];
 const other=await issue(staff,adminCookie);
 assert.equal((await call({...setup,token:other})).status,409);
 sqlite.exec('UPDATE studio_password_links SET expires=0');
 assert.equal((await call({...setup,token:other,username:'member'})).status,400);
 sqlite.exec('UPDATE studio_team SET enabled=0');
 assert.equal(await issue(staff),null);
});
test('password sign-in, session rotation, reset and sign-out invalidate previous access',async t=>{
 const {call,issue,sqlite,identity}=harness(t);
 const token=await issue();
 await call({...setup,token});
 const row=sqlite.prepare('SELECT * FROM studio_logins').get();
 assert.equal(row.username,login.username);assert.ok(row.digest&&!JSON.stringify(row).includes(setup.password));
 const first=await call(login);
 assert.equal(first.status,200);
 const raw=first.headers.get('set-cookie');
 assert.match(raw,/__Host-dukaan-staff=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=43200/);
 const one=raw.split(';')[0];
 assert.equal((await identity(one)).email,owner);
 const two=(await call(login,one)).headers.get('set-cookie').split(';')[0];
 assert.equal(await identity(one),null);
 assert.equal((await identity(two)).username,login.username);
 const password='a much different test password';
 await call({...setup,token:await issue(),password});
 assert.equal(await identity(two),null);
 assert.equal((await call(login)).status,401);
 const three=(await call({...login,password})).headers.get('set-cookie').split(';')[0];
 assert.equal((await identity(three)).email,owner);
 assert.match((await call({action:'logout'},three)).headers.get('set-cookie'),/Max-Age=0/);
 assert.equal(await identity(three),null);
});
test('changing a role or disabling access revokes sessions and setup tokens',async t=>{
 const {call,issue,sqlite,identity,ownerLogin}=harness(t);
 await call({...setup,token:await issue(staff,await ownerLogin())});
 const cookie=(await call(login)).headers.get('set-cookie').split(';')[0];
 assert.equal((await identity(cookie)).email,staff);
 const replacement=await issue(staff);
 sqlite.exec("UPDATE studio_team SET role='inventory'");
 assert.equal(await identity(cookie),null);
 assert.equal((await call({...setup,token:replacement})).status,400);
 const second=(await call(login)).headers.get('set-cookie').split(';')[0];
 sqlite.exec("UPDATE studio_team SET enabled=0");
 assert.equal(await identity(second),null);
 assert.equal((await call(login)).status,401);
 sqlite.exec("UPDATE studio_team SET enabled=1");
 assert.equal(await identity(second),null);
});
test('reject cross-origin and malformed writes, apply sign-in limits and expire sessions',async t=>{
 const {call,issue,sqlite,identity}=harness(t);
 for(const headers of [{origin:'https://other.example'},{'X-Dukaan':'no'},{'Content-Type':'text/plain'}]){
  assert.equal((await call(login,'',headers)).status,403);
 }
 await call({...setup,token:await issue()});
 const cookie=(await call(login)).headers.get('set-cookie').split(';')[0];
 sqlite.exec('UPDATE studio_sessions SET expires=0');
 assert.equal(await identity(cookie),null);
 sqlite.exec("INSERT INTO studio_login_limits VALUES('unused',1,1)");
 for(let i=0;i<8;i++)assert.equal((await call({...login,password:'not the password'})).status,401);
 assert.equal((await call(login)).status,429);
});
test('legacy order admin links move to the main domain while private customer URLs stay untouched',()=>{
 const redirect=href=>staffRedirect(new URL(href))?.headers.get('Location');
 assert.equal(redirect('https://fidukaan.fidukaan.workers.dev/site/approvals?admin=1&lang='),origin+'/dashboard/orders');
 assert.equal(redirect(origin+'/site/approvals?admin=1&lang=ar&enquiry=abc'),origin+'/dashboard/orders?lang=ar&enquiry=abc');
 assert.equal(redirect('https://fidukaan.fidukaan.workers.dev/dashboard?lang=en'),origin+'/dashboard');
 assert.equal(redirect(origin+'/site/approvals?lang=en#review'),undefined);
 assert.equal(redirect(origin+'/dashboard/orders'),undefined);
});

test('only an owner can initiate a pending login and only an active invite can open setup',async t=>{
 const {call,issue,ownerLogin,sqlite,messages}=harness(t);
 const invite={action:'invite',email:staff};
 assert.equal(await issue(staff),null);
 assert.equal((await call(invite)).status,403);
 assert.equal((await call({action:'register',email:staff})).status,400);
 assert.equal((await call({action:'checkSetup',token:'0'.repeat(64)})).status,400);
 assert.equal((await call({...setup,token:'0'.repeat(64)})).status,400);
 assert.equal(sqlite.prepare('SELECT count(*) AS n FROM studio_logins').get().n,0);
 assert.equal(messages.length,0);
 const cookie=await ownerLogin();
 assert.equal((await call({...invite,email:'outside@example.com'},cookie)).status,409);
 assert.equal((await call(invite,cookie,{origin:'https://outside.example'})).status,403);
 assert.equal(messages.length,1);
 const token=await issue(staff,cookie);
 assert.equal((await call({action:'checkSetup',token})).status,200);
 assert.equal((await call({...setup,token})).status,200);
 assert.equal((await call({action:'checkSetup',token})).status,400);
 assert.equal((await call(invite,cookie)).status,409);
 assert.ok(await issue(staff));
 sqlite.exec("UPDATE studio_team SET role='admin'");
 const admin=(await call(login)).headers.get('set-cookie').split(';')[0];
 assert.equal((await call(invite,admin)).status,403);
 assert.equal(messages.length,3);
});

test('dashboard sections require a current role and keep sensitive responses private',async t=>{
 const {page,ownerLogin,call,issue,sqlite}=harness(t);
 for(const section of ['orders','customers','enquiries','catalogue','inventory','offers','marketing','partners','activity']){
  const gate=await page('/'+section+'?lang=ar','shop=guest');
  assert.equal(gate.status,302);
  assert.equal(gate.headers.get('Location'),origin+'/dashboard?lang=ar&next='+section);
 }
 const ownerSession=await ownerLogin();
 const landing=await page('');
 assert.equal(landing.headers.get('x-frame-options'),'DENY');
 assert.match(landing.headers.get('cache-control'),/no-store/);
 const catalogue=await page('/catalogue',ownerSession);
 assert.equal(catalogue.status,200);
 assert.match(catalogue.headers.get('cache-control'),/no-store/);
 await call({...setup,token:await issue(staff,ownerSession)});
 const limited=(await call(login)).headers.get('set-cookie').split(';')[0];
 assert.equal((await page('/orders',limited)).status,200);
 assert.equal((await page('/customers',limited)).status,200);
 const history=await page('/customers?customer=abc-123&payment=due&state=pending&lang=ar','shop=guest');
 assert.equal(history.headers.get('Location'),origin+'/dashboard?lang=ar&next=customers&customer=abc-123&state=pending&payment=due');
 assert.equal((await page('/catalogue',limited)).status,302);
 sqlite.exec("UPDATE studio_team SET role='inventory'");
 assert.equal((await page('/customers',limited)).status,302);
 sqlite.exec('UPDATE studio_team SET enabled=0');
 assert.equal((await page('/customers',limited)).status,302);
 assert.equal((await page('/orders',limited)).status,302);
});
