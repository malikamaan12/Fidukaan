import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';
import '../public/site/admin-daily.js';

const modules=await Promise.all(['enquiry-workflow','enquiry-search','activity-report','chain-alerts','partner-data'].map(async name=>{
  const result=await build({entryPoints:[fileURLToPath(new URL('../lib/'+name+'.ts',import.meta.url))],bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}));
const [workflow,search,activity,inventory,partners]=modules;
const migrations=await Promise.all((await readdir(new URL('../drizzle/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort().map(f=>readFile(new URL('../drizzle/'+f,import.meta.url),'utf8')));
function database(t){
  const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
  for(const migration of migrations)sql.exec(migration);
  const db={prepare(statement){
    function prepared(values=[]){
      const p=sql.prepare(statement),named=[...new Set(statement.match(/\?\d+/g)||[])];
      const args=named.length?[Object.fromEntries(named.map(key=>[key,values[Number(key.slice(1))-1]]))]:values;
      return {bind:(...v)=>prepared(v),all:async()=>({results:p.all(...args)}),first:async field=>{const row=p.get(...args);return row?(field?row[field]:row):null;},run:async()=>({meta:{changes:p.run(...args).changes}})};
    }
    return prepared();
  },async batch(statements){sql.exec('BEGIN');try{const result=[];for(const p of statements)result.push(await p.all());sql.exec('COMMIT');return result;}catch(error){sql.exec('ROLLBACK');throw error;}}};
  const enquiry=(id,time=Date.now(),status='new',language='en')=>sql.prepare('INSERT INTO enquiries(id,name,email,service,details,language,status,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id,'Customer '+id,id+'@example.invalid','storefront','Test fixture',language,status,time);
  const approval=(id,enquiryId,time)=>{
    sql.prepare('INSERT INTO quotes(id,enquiry_id,items,status,created_at) VALUES(?,?,?,?,?)').run(id,enquiryId,'[]','accepted',time);
    sql.prepare('INSERT INTO quote_deliveries(id,quote_id,token_hash,status,created_at,expires_at,responded_at) VALUES(?,?,?,?,?,?,?)').run(id,id,id,'accepted',time,time+86400000,time);
  };
  return {sql,db,enquiry,approval};
}
const plan=(changes={})=>({priority:'normal',followUpOn:'',assignedTo:'',nextAction:'',isTest:false,expectedRevision:0,...changes});

test('all migrations apply; follow-up changes persist and reject stale or invalid writes',async t=>{
  const {db,enquiry}=database(t);enquiry('one');
  assert.equal((await workflow.readEnquiryWorkflow(db,'one')).revision,0);
  assert.equal((await workflow.saveEnquiryWorkflow(db,'missing',plan())).status,404);
  for(const change of [{priority:'critical'},{followUpOn:'2026-02-30'},{assignedTo:'x'.repeat(121)},{nextAction:'x'.repeat(501)},{isTest:1},{expectedRevision:-1}])
    assert.equal((await workflow.saveEnquiryWorkflow(db,'one',plan(change))).status,400);
  const saved=await workflow.saveEnquiryWorkflow(db,'one',plan({priority:'urgent',followUpOn:'2026-12-12',assignedTo:' Amaan ',nextAction:'Confirm artwork',isTest:true}));
  assert.equal(saved.status,200);assert.equal(saved.workflow.assigned_to,'Amaan');assert.equal(saved.workflow.is_test,1);
  assert.equal((await workflow.saveEnquiryWorkflow(db,'one',plan())).status,409);
  assert.equal((await workflow.saveEnquiryWorkflow(db,'one',plan({expectedRevision:1}))).status,200);
  assert.equal((await workflow.saveEnquiryWorkflow(db,'one',plan({expectedRevision:1,priority:'high'}))).status,409);
  const final=await workflow.readEnquiryWorkflow(db,'one');assert.equal(final.follow_up_on,'');assert.equal(final.is_test,0);assert.equal(final.revision,2);
});

test('enquiry queue combines business/test, priority, assignee and date filters with stable pagination',async t=>{
  const {db,enquiry}=database(t),now=Date.now(),today=DukaanOperations.today();
  for(let n=0;n<56;n++)enquiry('row-'+String(n).padStart(3,'0'),now-n);
  await workflow.saveEnquiryWorkflow(db,'row-000',plan({followUpOn:today,assignedTo:'Amaan',priority:'urgent'}));
  await workflow.saveEnquiryWorkflow(db,'row-001',plan({followUpOn:today,priority:'urgent',isTest:true}));
  await workflow.saveEnquiryWorkflow(db,'row-002',plan({followUpOn:'2099-12-31',priority:'high'}));
  const query=values=>search.enquirySearch(db,new URLSearchParams({view:'enquiries',tests:'live',limit:'20',...values}));
  const due=await query({queue:'due'});assert.deepEqual(due.enquiries.map(e=>e.id),['row-000']);assert.equal(due.summary.total,55);assert.equal(due.summary.unplanned,53);
  assert.equal((await query({queue:'urgent',q:'amaan'})).matched,1);
  assert.equal((await query({tests:'test'})).matched,1);
  assert.equal((await query({q:"' OR 1=1 --"})).matched,0);
  assert.equal(await query({queue:'bad'}),null);
  const first=await query({});enquiry('new-arrival',now+1);
  const second=await query({cursor:first.nextCursor}),third=await query({cursor:second.nextCursor});
  const ids=[...first.enquiries,...second.enquiries,...third.enquiries].map(e=>e.id);
  assert.equal(ids.length,55);assert.equal(new Set(ids).size,55);assert.ok(!ids.includes('new-arrival'));
  assert.equal(await query({cursor:first.nextCursor,tests:'all'}),null);
});

test('activity uses inclusive Doha dates, excludes marked tests and counts the first approval once',async t=>{
  const {db,sql,enquiry,approval}=database(t),start=Date.parse('2026-12-11T21:00:00Z');
  enquiry('before',start-1);enquiry('live',start, 'accepted');enquiry('test',start+10,'accepted','ar');enquiry('last',start+86400000-1);enquiry('next',start+86400000);
  await workflow.saveEnquiryWorkflow(db,'test',plan({isTest:true}));
  approval('approval-1','live',start+100);approval('approval-2','live',start+86400000+100);approval('approval-test','test',start+100);
  sql.prepare('INSERT INTO shop_activity VALUES(?,?,?,?)').run('2026-12-12','en','design',3);
  const params=new URLSearchParams({from:'2026-12-12',to:'2026-12-12'}),report=await activity.shopActivityReport(db,params);
  const total=(data,key)=>data.rows.filter(r=>r.metric===key).reduce((sum,r)=>sum+r.total,0);
  assert.equal(total(report,'enquiries'),2);assert.equal(total(report,'approved'),1);assert.equal(total(report,'design'),3);
  assert.ok(report.daily.every(r=>r.day==='2026-12-12'));
  params.set('tests','include');const withTests=await activity.shopActivityReport(db,params);assert.equal(total(withTests,'enquiries'),3);assert.equal(total(withTests,'approved'),2);
  params.set('to','2026-12-13');assert.equal(total(await activity.shopActivityReport(db,params),'approved'),2);
  for(const values of [{from:'2026-02-30',to:'2026-03-01'},{from:'2026-12-12',to:'2026-12-11'},{from:'2025-01-01',to:'2026-12-12'},{tests:'bad'}])assert.equal(await activity.shopActivityReport(db,new URLSearchParams(values)),null);
});

test('restock worksheet contains every active shortage and no healthy or retired combinations',async t=>{
  const {sql,db}=database(t);
  const product=sql.prepare('SELECT sku_key FROM shop_product_versions LIMIT 1').get().sku_key;
  for(const [key,quantity,threshold,state] of [['cable|40|gold|polished',0,null,1],['cable|45|gold|polished',2,3,1],['cable|50|gold|polished',5,3,1],['cable|55|gold|polished',0,3,0],['cable|60|gold|polished',0,3,-1]])
    sql.prepare('INSERT INTO shop_chain_stock(sku_key,combination_key,quantity,low_threshold,state) VALUES(?,?,?,?,?)').run(product,key,quantity,threshold,state);
  const result=await inventory.restockWorksheet(db);assert.equal(result.rows.length,2);
  assert.deepEqual(result.rows.map(DukaanOperations.restockMinimum),[null,2]);
  assert.equal(DukaanOperations.restockMinimum({state:'sold_out',quantity:0,threshold:0}),1);
  assert.equal(DukaanOperations.restockMinimum({state:'low',quantity:1,threshold:1000000}),null);
  assert.equal(sql.prepare('SELECT SUM(quantity) AS total FROM shop_chain_stock').get().total,7);
});

test('partner totals cover all accounts while the directory follows current filters and omits payout fields',async t=>{
  const {db}=database(t);
  await partners.createPartner(db,{email:'alpha@example.invalid',name:'Alpha',role:'vendor',company:'Doha Studio'},null);
  await partners.createPartner(db,{email:'beta@example.invalid',name:'Beta',role:'supplier',company:'Al Wakrah'},null);
  const url=new URL('https://example.invalid/?role=vendor&search=Doha');
  const list=await partners.listPartners(db,url),directory=await partners.partnerDirectory(db,url);
  assert.equal(list.total,1);assert.equal(list.summary.active,2);assert.equal(directory.accounts.length,1);
  assert.equal(directory.accounts[0].name,'Alpha');assert.ok(!('payout_contact' in directory.accounts[0]));
  await assert.rejects(()=>partners.partnerDirectory(db,new URL('https://example.invalid/?status=bogus')));
});

test('readiness checks, CSV escaping and Doha day presets handle operational edge cases',()=>{
  assert.deepEqual(DukaanOperations.readiness({image:'/photo.webp',unit:20,name:['Name','اسم'],description:['Details','تفاصيل'],categoryId:'gifts'}),[]);
  assert.deepEqual(DukaanOperations.readiness({image:'',unit:0,name:['Name',''],description:['Details',''],categoryId:null}),['image','price','arabic','category']);
  const csv=DukaanOperations.csv([['اسم','text'],['=SUM(1,2)','say "hello"'],[' +cmd','line\nbreak']]);
  assert.ok(csv.startsWith('\ufeff'));assert.ok(csv.includes('"\'=SUM(1,2)"'));assert.ok(csv.includes('"say ""hello"""'));assert.ok(csv.includes('"\' +cmd"'));
  assert.deepEqual(DukaanOperations.range(7,new Date('2026-12-11T21:30:00Z')),{from:'2026-12-06',to:'2026-12-12'});
});
