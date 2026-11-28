import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';

// Exercise the actual claim SQL and gateway protocol against an isolated SQLite database and inbox.
test('chain alerts pin bilingual staff mail across concurrent sends, retries and receipt reconciliation',async t=>{
  const base='http://127.0.0.1:48111',owner='inventory@example.invalid';
  const settings={ADMIN_EMAIL:owner,QUOTE_DELIVERY_ENABLED:'false',QUOTE_FROM_EMAIL:'studio@example.invalid',
    QUOTE_DELIVERY_TEST_MODE:'true',QUOTE_EMAIL_GATEWAY_URL:base+'/test-mail',QUOTE_CUSTOMER_BASE_URL:base,QUOTE_EMAIL_GATEWAY_KEY:'fixture'};
  globalThis.chainAlertTestSettings=settings;
  t.after(()=>delete globalThis.chainAlertTestSettings);
  const bundle=await build({entryPoints:[fileURLToPath(new URL('../lib/chain-alert-mail.ts',import.meta.url))],write:false,
    bundle:true,platform:'node',format:'esm',logLevel:'silent',plugins:[{name:'test-worker',setup(context){
      context.onResolve({filter:/^cloudflare:workers$/},()=>({path:'worker',namespace:'test'}));
      context.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const env=globalThis.chainAlertTestSettings;'}));
    }}]});
  const {processChainAlertMail,chainAlertEmailReady}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
  sql.exec('CREATE TABLE shop_chain_stock(sku_key TEXT); CREATE TABLE shop_product_versions(sku_key TEXT, revision INTEGER,sku TEXT,name_en TEXT,name_ar TEXT,necklace_options TEXT);');
  sql.exec(await readFile(new URL('../drizzle/0017_chain_stock_alerts.sql',import.meta.url),'utf8'));
  sql.exec("INSERT INTO shop_product_versions VALUES('name-necklace',3,'Name-Necklace','Name necklace','قلادة الاسم',NULL)");
  const db={prepare(statement){const p=sql.prepare(statement);return {bind(...values){
    const args=statement.includes('?1')?[Object.fromEntries(values.map((v,i)=>['?'+(i+1),v]))]:values;
    return {all:async()=>({results:p.all(...args)}),run:async()=>({meta:{changes:p.run(...args).changes}})};
  }};}};
  const request=new Request(base+'/api/quote-reminders'),posts=new Map(),lookups=new Map(),accepted=new Map(),behaviour=new Map();
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
  globalThis.fetch=async(url,init)=>{
    assert.equal(new URL(url).pathname,'/test-mail');
    const key=init.headers['Idempotency-Key'],outcome=behaviour.get(key);
    if(init.method==='GET'){
      lookups.set(key,(lookups.get(key)??0)+1);
      if(outcome==='unknown')return Response.json({status:'unknown',idempotency_key:key});
      return accepted.has(key)?Response.json({status:'accepted',message_id:key,idempotency_key:key}):Response.json({status:'not_accepted',idempotency_key:key});
    }
    assert.equal(init.method,'POST');const envelope=JSON.parse(init.body),attempts=posts.get(key)??[];
    if(attempts.length)assert.deepEqual(envelope,attempts[0]);
    posts.set(key,[...attempts,envelope]);
    if(outcome==='reject')return Response.json({status:'not_accepted',idempotency_key:key},{status:422});
    accepted.set(key,envelope);
    return outcome==='accepted_lost'?Response.json({status:'unknown'},{status:502}):Response.json({status:'accepted',message_id:key,idempotency_key:key});
  };
  const add=(digit,kind)=>{
    const id=digit.repeat(32),source='test/'+id;
    sql.prepare('INSERT INTO shop_chain_alerts(id,source,sku_key,combination_key,kind,quantity,low_threshold,catalogue_revision,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id,source,'name-necklace','cable|45|gold|polished',kind,kind==='low'?2:0,3,3,Date.now());
    return {id,source,key:'chain-stock/'+id};
  };
  const status=event=>sql.prepare('SELECT * FROM shop_chain_alerts WHERE id=?').get(event.id);
  const due=event=>sql.prepare('UPDATE shop_chain_alerts SET next_attempt_at=0 WHERE id=?').run(event.id);
  const run=event=>processChainAlertMail(db,request,event?.source);

  const low=add('a','low'),sold=add('b','sold_out');
  assert.equal(chainAlertEmailReady(request),false);await run();assert.equal(status(low).mail_state,'pending');
  settings.QUOTE_DELIVERY_ENABLED='true';assert.equal(chainAlertEmailReady(request),true);
  await Promise.all([run(low),run(),run(sold)]);
  for(const ev of [low,sold]){
    const [message]=posts.get(ev.key);assert.equal(posts.get(ev.key).length,1);assert.equal(message.to,owner);
    assert.equal(message.idempotency_key,ev.key);assert.equal(status(ev).mail_state,'sent');
    for(const term of ['Name-Necklace','Remaining pieces','الكمية المتبقية','Low-stock threshold','حد تنبيه','45 cm','٤٥ سم','Yellow gold','لامع مصقول',base+'/site/#/admin/inventory'])assert.ok(message.text.includes(term),term);
  }
  assert.match(accepted.get(sold.key).subject,/sold out.*نفدت/);

  const lost=add('c','low');behaviour.set(lost.key,'accepted_lost');assert.equal((await run(lost)).uncertain,1);
  const firstDue=status(lost).next_attempt_at;assert.ok(firstDue>Date.now());await run(lost);assert.equal(lookups.get(lost.key),undefined);
  due(lost);behaviour.set(lost.key,'unknown');await run(lost);assert.equal(status(lost).mail_state,'uncertain');assert.equal(posts.get(lost.key).length,1);
  due(lost);settings.ADMIN_EMAIL='new-staff@example.invalid';settings.QUOTE_EMAIL_GATEWAY_KEY='different';
  await run(lost);assert.equal(lookups.get(lost.key),1);
  settings.QUOTE_EMAIL_GATEWAY_KEY='fixture';behaviour.delete(lost.key);await run(lost);
  assert.equal(status(lost).mail_state,'sent');assert.equal(lookups.get(lost.key),2);assert.equal(posts.get(lost.key).length,1);

  settings.ADMIN_EMAIL=owner;const failed=add('d','low');behaviour.set(failed.key,'reject');assert.equal((await run(failed)).failed,1);
  await run(failed);assert.equal(posts.get(failed.key).length,1);
  due(failed);settings.ADMIN_EMAIL='new-staff@example.invalid';behaviour.delete(failed.key);await run(failed);
  assert.equal(posts.get(failed.key).length,1);assert.equal(status(failed).mail_state,'failed');
  settings.ADMIN_EMAIL=owner;settings.QUOTE_BUSINESS_NAME='Changed studio';await Promise.all([run(failed),run(failed)]);
  assert.equal(status(failed).mail_state,'sent');assert.equal(posts.get(failed.key).length,2);
});
