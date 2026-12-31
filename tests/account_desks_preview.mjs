// Isolated integration fixture. Run from the project root after building for Cloudflare.
// Synthetic data only. The interactive --demo retains local database and image edits. No outbound network, deliveries or payouts.
import {Miniflare} from 'miniflare';
import fs from 'node:fs';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
// Exercise the real Worker verification on loopback, with a synthetic issuer.
const {privateKey,publicKey}=await generateKeyPair('RS256');
const issuer='https://fixture.cloudflareaccess.com',audience='a'.repeat(64);
const jwk={...await exportJWK(publicKey),kid:'fixture',alg:'RS256',use:'sig'};
const assertions={};
for(const who of ['vendor','second','supplier','newcomer','affiliate','invited','pending']){
  assertions[who]=await new SignJWT({email:who+'@example.invalid',type:'app'})
    .setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuer(issuer).setAudience(audience)
    .setSubject(who).setIssuedAt().setExpirationTime('6h').sign(privateKey);
}
import QRCode from 'qrcode-generator';
const qr=QRCode(0,'M');
qr.addData('DUKAAN QA ONLY - NO PAYMENT');
qr.make();
const sampleQr=qr.createDataURL(6,24).split(',')[1];
// All outbound Worker calls end here. Never forward a request.
const charges=new Map();
const mailCheck=process.argv.includes('--mail-check');
const sent=new Map();
async function localGateway(req){
  const u=new URL(req.url);
  if(mailCheck&&u.href==='https://api.resend.com/emails'){
    const m=await req.json(),id=req.headers.get('idempotency-key');
    const staff=id?.endsWith('/requested');
    const route=staff?'/dashboard/partners?view=payouts':'/partners#/partners/payouts';
    if(!id?.startsWith('payout/')||m.from!=='info@fidukaan.com'||m.to.length!==1||
       m.to[0]!== (staff?'admin@example.invalid':'second@example.invalid')||
       !m.text.includes('https://fidukaan.com'+route)||sent.has(id))return new Response('Bad envelope',{status:422});
    sent.set(id,true);
    return Response.json({id:'mock-'+sent.size});
  }
  if(u.href===issuer+'/cdn-cgi/access/certs')return Response.json({keys:[jwk]});
  if(u.origin!=='https://api.tap.company'||!u.pathname.startsWith('/v2/charges/'))return new Response('Offline',{status:503});
  if(req.method==='POST'){
    const body=await req.json(),id='chg_'+body.reference.idempotent.replaceAll('-','');
    if(!charges.has(id))charges.set(id,{...body,id,live_mode:true,status:'INITIATED',transaction:{url:'https://checkout.tap.company/fixture/'+id}});
    return Response.json(charges.get(id));
  }
  const charge=charges.get(u.pathname.split('/').at(-1));
  if(!charge)return new Response('Unknown',{status:404});
  const captured={...charge,status:'CAPTURED'};
  if(charge.amount===1.01)captured.amount=1.02;
  if(charge.amount===1.02)captured.merchant={id:'different'};
  if(charge.amount===1.03)captured.live_mode=false;
  if(charge.amount===1.04)captured.status='INITIATED';
  if(charge.amount===1.05)captured.currency='USD';
  if(charge.amount===1.06)captured.reference={...charge.reference,order:'other'};
  return Response.json(captured);
}
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const demo=process.argv.includes('--demo');
const restartTest=process.argv.includes('--restart-test');
if(restartTest && (!demo || !path.isAbsolute(process.env.DUKAAN_RESTART_DIR || '')))
  throw Error('Restart checks need --demo and an isolated absolute DUKAAN_RESTART_DIR');
const sql=JSON.parse(execFileSync("python",["-B","-c",`import sqlite3,glob,json,uuid,time,hashlib
db=sqlite3.connect(':memory:')
for path in sorted(glob.glob('drizzle/*.sql')):
 db.executescript(open(path,encoding='utf-8-sig').read())
now=int(time.time()*1000)
db.execute("INSERT INTO studio_logins VALUES ('admin@example.invalid','admin','','','fixture',?)",(now,))
db.execute("INSERT INTO studio_sessions VALUES (?,'admin@example.invalid','fixture',?)",(hashlib.sha256(('b'*64).encode()).hexdigest(),now+86400000))
def uid(i): return str(uuid.UUID(int=i,version=4))
for i,(tag,role) in enumerate([('vendor','vendor'),('second','vendor'),('supplier','supplier')],1):
 email=tag+'@example.invalid'
 db.execute("INSERT INTO partner_accounts(id,user_id,email,email_key,name,role,status,code,default_bps,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",(uid(i),'cloudflare:'+tag,email,email,'Demo '+tag,role,'active','DUK-'+str(i).zfill(10),500,now-i,now))
for i in range(32):
 address='demo'+str(i)+'@example.invalid'
 if i<2:address='member@example.invalid'
 db.execute("INSERT INTO enquiries(id,name,email,service,details,language,status,created_at,partner_id,partner_terms,partner_estimate_minor) VALUES(?,?,?,?,?,?,?,?,?,?,?)",(uid(100+i),'Sample customer '+str(i),address,'3d-printing','Local example','en','reviewing' if i<2 else 'declined' if i<5 else 'new',now-i,uid(1 if i<30 else 2),'[]',0))
db.execute("INSERT INTO enquiry_workflow(enquiry_id,priority,follow_up_on,assigned_to,next_action,is_test,revision,updated_at) VALUES(?,?,?,?,?,?,?,?)",(uid(131),'normal','','','',1,1,now))
for i,address in enumerate(['member@example.invalid','empty@example.invalid']):
 db.execute("INSERT INTO shop_members(email_key,address,display_name,invite,joined_at) VALUES(?,?,?,?,?)",(address,address,'Demo member '+str(i),'DEMO'+str(i),now-i))
db.execute("INSERT INTO shop_signins(id,email_key,email,client,created_at,expires_at,session) VALUES(?,?,?,?,?,?,?)",
 (uid(900),'member@example.invalid','member@example.invalid','fixture',now,now+86400000,hashlib.sha256(('1'*64).encode()).hexdigest()))
# An already accepted local print fixture, never sent or submitted.
if ${demo?'False':'True'}:
 db.execute("INSERT INTO quotes(id,enquiry_id,currency,items,status,created_at,language,delivery_minor,print_stage) VALUES(?,?,'QAR',?,'accepted',?,'en',500,'ready')",
    (uid(920),uid(131),json.dumps([dict(description='Local sample',price=20,quantity=2)]),now))
 db.execute("INSERT INTO quote_deliveries(id,quote_id,token_hash,status,created_at,expires_at,responded_at) VALUES(?,?,?,'accepted',?,?,?)",
    (uid(921),uid(920),hashlib.sha256(('9'*64).encode()).hexdigest(),now,now+86400000,now))
# Legacy paid order with the whole commission held in a pending payout.
if ${demo?'False':'True'}:
 db.execute("""INSERT INTO vendor_orders(id,request_key,source,partner_id,sku,title,quantity,unit,setup,rule,earning,customer,email,email_key,instructions,state,payment_ref,revision,created_at,updated_at)
 VALUES(?,?,'resale',?,'OLD-1',?,1,10000,0,?,1000,'Sample customer 2','demo2@example.invalid','demo2@example.invalid','Fixture','completed','LOCAL-HELD',1,?,?)""",
 (uid(910),uid(911),uid(2),json.dumps(['Legacy item','منتج سابق']),json.dumps(dict(kind='percent',value=1000)),now-3000,now-3000))
 db.execute("INSERT INTO partner_entries(id,partner_id,kind,amount_minor,reference,request_key,created_at) VALUES(?,?,'earning',1000,?,?,?)",(uid(912),uid(2),uid(910),'order:'+uid(910),now-2000))
 db.execute("INSERT INTO partner_payout_requests(id,partner_id,request_key,amount_minor,status,payout_method,payout_contact,requested_at) VALUES(?,?,?,1000,'requested','contact','second@example.invalid',?)",(uid(913),uid(2),uid(914),now-1000))
db.commit()
print(json.dumps([q for q in db.iterdump() if not q.startswith(('BEGIN TRANSACTION','COMMIT')) and '_cf_METADATA' not in q and 'sqlite_sequence' not in q]))`],{maxBuffer:16000000,encoding:'utf8'}));
const root=path.resolve("dist/server");

const files=['index.js',...fs.readdirSync(root,{recursive:true}).filter(p=>p!=='index.js' && /\.m?js$/.test(p) && !p.startsWith('.'))];
process.execArgv.length=0; const opts={host:"127.0.0.1",port:Number(process.env.DUKAAN_QA_PORT||5176),bindings:{CF_ACCESS_TEAM_DOMAIN:issuer,CF_ACCESS_AUD:audience,ADMIN_EMAIL:"admin@example.invalid",TAP_SECRET_KEY:"sk_live_fixture_only",TAP_MERCHANT_ID:"mock-only",TAP_RETURN_ORIGIN:"https://example.invalid",DUKAAN_BENEFICIARY:"DUKAAN · TEST ONLY",DUKAAN_FAWRAN:"DEMO-ONLY",DUKAAN_IBAN:"QA10TEST000000000000000000000",DUKAAN_QR_PATH:"/qa-code.gif"},modulesRoot:root,modules:files.map(p=>({type:"ESModule",path:path.resolve(root,p)})),compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],assets:{binding:'ASSETS',routerConfig:{has_user_worker:true},directory:path.resolve('dist/client')},cf:false,d1Databases:['DB'],r2Buckets:['BUCKET'],d1Persist:false,r2Persist:false,outboundService:localGateway};
if(mailCheck){
  if(demo)throw Error('Use a disposable fixture for the mail checks.');
  for(const k of Object.keys(opts.bindings))if(/^(TAP_|DUKAAN_)/.test(k))delete opts.bindings[k];
  Object.assign(opts.bindings,{RESEND_API_KEY:'fixture-only',PAYOUT_DELIVERY_ENABLED:'true'});
}
const key=crypto.randomUUID();
const wrapper={type:'ESModule',path:path.join(root,'qa-init.js'),contents:`import app from './index.js';
export default {async fetch(req,env,ctx){if(req.headers.get('init')==='${key}'){
   // The entire initial schema and sample data are committed in one batch.
   // Reopening a demo must never reseed over saved settings, images or history.
   if(${demo} && await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='payment_settings'").first()){
     await env.DB.prepare("INSERT OR IGNORE INTO studio_logins VALUES ('admin@example.invalid','admin','','','fixture',?)").bind(Date.now()).run();
     await env.DB.prepare("INSERT OR REPLACE INTO studio_sessions VALUES (?,'admin@example.invalid','fixture',?)")
       .bind('${createHash("sha256").update("b".repeat(64)).digest("hex")}',Date.now()+86400000).run();
     await env.DB.prepare("UPDATE shop_signins SET expires_at=? WHERE client='fixture' AND email_key='member@example.invalid'")
       .bind(Date.now()+86400000).run();
   }else{
     const sql=await req.json();
     await env.DB.batch(sql.map(q=>env.DB.prepare(q)));
   }
   return new Response('ready');
 }
 const path=new URL(req.url).pathname;
 if(path==='/qa-code.gif')return new Response(Uint8Array.from(atob('${sampleQr}'),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/gif'}});
 if(path==='/api/sales'&&req.headers.get('oai-authenticated-user-id')==='member'){
   const headers=new Headers(req.headers);headers.set('Cookie','dukaan_member='+'1'.repeat(64));req=new Request(req,{headers});
 }
 if(req.method!=='GET'){
   const photo=path==='/api/sales'&&req.headers.get('content-type')?.startsWith('multipart/form-data');
   const settings=path==='/api/admin/payment-settings'&&req.headers.get('content-type')?.startsWith('multipart/form-data');
   const body=settings?{action:'save'}:photo?{action:'product'}:await req.clone().json().catch(()=>null);
   const actions={'/api/partners/auth':['login','logout'],'/api/admin/payment-settings':['save'],'/api/quote-access':['view','checkout'],'/api/admin':['customers','workflow','print-job'],'/api/partners':['credentials','profile','apply','claim','requestPayout','readPayoutNotice'],'/api/admin/partners':['credentials','terms','offer','invite','approvePayout','declinePayout','readPayoutNotice','payPayout'],
     '/api/sales':['product','stock','archive','terms','review','order','contact','transition','refund','checkout','reviewTransfer']};
   if(req.method!=='POST'||!actions[path]?.includes(body?.action))return new Response('Blocked in QA',{status:405});
 }
 // Optional loopback demonstration of the two synthetic accounts. Never included
 // in the application bundle. The integration checks use separate identities.
 if(${demo}){
   const who=path.startsWith('/dashboard')||path==='/api/team'||path.startsWith('/api/admin')||path==='/api/payment-qr'||new URL(req.url).searchParams.get('scope')==='admin'?'admin':'vendor';
   const headers=new Headers(req.headers);
   if(path==='/api/sales')headers.set('Cookie','dukaan_member='+'1'.repeat(64));
   headers.set('oai-authenticated-user-id',who);
   headers.set('oai-authenticated-user-email',who+'@example.invalid');
   req=new Request(req,{headers});
 }
 const user=req.headers.get('oai-authenticated-user-id');
 const assertions=${JSON.stringify(assertions)};
 const headers=new Headers(req.headers);
 if(user==='admin')headers.set('cookie','__Host-dukaan-staff='+'b'.repeat(64));
 else if(Object.hasOwn(assertions,user))headers.set('cf-access-jwt-assertion',assertions[user]);
 req=new Request(req,{headers});
 // This URL is dispatched directly to the local Worker. Every outbound request
 // is intercepted by localGateway, which has no network pass-through.
 if(${mailCheck}&&path.startsWith('/api/')){
   const url=new URL(req.url);
   url.host=path==='/api/partners'?'fidukaan.fidukaan.workers.dev':'fidukaan.com';
   url.protocol='https:';url.port='';
   const local=new Request(url,req);
   local.headers.set('Host',url.host);
   if(local.headers.has('origin'))local.headers.set('origin',url.origin);
   req=local;
 }
 const result=await app.fetch(req,env,ctx);
 if(path==='/api/sales'&&req.method==='POST'&&result.ok){
   const payload=await result.clone().json();
   if(payload.url?.startsWith('https://checkout.tap.company/fixture/'))return Response.json({submitted:true,simulated:true});
 }
 if(${demo}&&result.headers.get('Content-Type')?.includes('text/html')){
   return new HTMLRewriter().on('body',{element(el){
     el.prepend('<aside style="padding:10px;text-align:center;background:#fff1bf;color:#252016;font:14px system-ui">Local demo · Sample data only / معاينة محلية · بيانات تجريبية</aside>',{html:true});
   }}).transform(result);
 }
 return result;
}}`};
if(demo){
  const state=restartTest ? process.env.DUKAAN_RESTART_DIR : path.resolve('.wrangler/state/dukaan-account-demo');
  opts.port=restartTest ? 0 : Number(process.env.DUKAAN_QA_PORT||5177);
  opts.d1Persist=path.join(state,'d1');
  opts.r2Persist=path.join(state,'r2');
  for(const i of [1,2]){
    const id='00000000-0000-4000-8000-00000000070'+i;
    const name=JSON.stringify(i===1?['Sample case','حافظة تجريبية']:['Sample frame','إطار تجريبي']);
    sql.push(`INSERT INTO vendor_orders
      (id,request_key,source,partner_id,sku,title,quantity,unit,setup,rule,earning,customer,email,email_key,instructions,state,revision,created_at,updated_at)
      VALUES ('${id}','${crypto.randomUUID()}','resale','00000000-0000-4000-8000-000000000001','QA-0${i}','${name}',1,5000,0,
        '{"kind":"percent","value":500}',250,'Demo member','member@example.invalid','member@example.invalid','QA','approved',2,${Date.now()-1000*i},${Date.now()})`);
    if(i===2)sql.push(`INSERT INTO dukaan_checkout (purchase,attempt,total,merchant,method,submitted_ref,started_at)
      VALUES ('order-${id}','${crypto.randomUUID()}',5000,'DUKAAN','fawran','SAMPLE-ONLY-002',${Date.now()})`);
  }
  sql.push("INSERT INTO vendor_terms VALUES ('00000000-0000-4000-8000-000000000001',1200,1)",
    "INSERT INTO vendor_products VALUES ('04000001-0000-4000-8000-000000000990','00000000-0000-4000-8000-000000000001','DEMO-01','Sample desk tray','صينية مكتب تجريبية','Sample listing for local testing.','منتج تجريبي للاختبار المحلي.',8500,12,'approved','',NULL,1,"+Date.now()+",'[]',1)",
    "INSERT INTO vendor_products VALUES ('04000002-0000-4000-8000-000000000991','00000000-0000-4000-8000-000000000001','DEMO-02','Sample pen holder','حامل أقلام تجريبي','Sample listing for local testing.','منتج تجريبي للاختبار المحلي.',4000,9,'approved','',NULL,1,"+Date.now()+",'[]',1)");
}
const mf=new Miniflare({...opts,modules:[wrapper,...opts.modules]});
try {
const result=await mf.dispatchFetch('http://localhost/',{method:'POST',headers:{init:key},body:JSON.stringify(['PRAGMA defer_foreign_keys = ON',...sql])});
if(!result.ok)throw Error(await result.text());
console.log('QA ready',String(await mf.ready),process.pid);
if(restartTest)process.stdin.once('end',async()=>{await mf.dispose();process.exit(0)}).resume();
} catch(e){console.error(e);await mf.dispose();process.exit(1)}
