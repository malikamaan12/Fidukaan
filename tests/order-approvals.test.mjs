import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const entry=fileURLToPath(new URL('../lib/order-approvals.ts',import.meta.url));
const bundle=await build({entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'node'});
const {approvalRequest}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const migration=await readFile(new URL('../drizzle/0052_order_approvals.sql',import.meta.url),'utf8');
const origin='https://fidukaan.com';

const pinMigration=await readFile(new URL('../drizzle/0053_approval_pin.sql',import.meta.url),'utf8');
async function setup(autoLogin=true){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(migration);sqlite.exec(pinMigration);
 const sessions=new Map();
 const DB={batch(queries){
  sqlite.exec('BEGIN');
  try{const result=queries.map(q=>q.run());sqlite.exec('COMMIT');return result}
  catch(e){sqlite.exec('ROLLBACK');throw e}
 },prepare(sql){
  const stmt=sqlite.prepare(sql);
  return {bind(...args){return {
   first(){return stmt.get(...args)},
   run(){return {meta:stmt.run(...args)}}
  }},all(){return {results:stmt.all()}}};
 }};
 const files=new Map();
 const multipart=new Map();
 const BUCKET={
  createMultipartUpload(key,options){
   const uploadId=crypto.randomUUID();
   multipart.set(uploadId,{key,options,parts:new Map()});
   return {uploadId};
  },
  resumeMultipartUpload(key,id){
   const state=multipart.get(id);
   if(!state||state.key!==key)throw Error('Upload missing');
   return {
    uploadPart(n,bytes){
     const etag=crypto.randomUUID();
     state.parts.set(n,{etag,bytes});
     return {etag};
    },
    complete(parts){
     const body=Buffer.concat(parts.map(({partNumber,etag})=>{
      const part=state.parts.get(partNumber);
      assert.equal(part.etag,etag);
      return part.bytes;
     }));
     files.set(key,{body,...state.options});multipart.delete(id);
    },
    abort(){multipart.delete(id)}
   };
  },
  put(name,body,metadata){files.set(name,{body,...metadata})},
  head(name){return files.has(name)},get(name){return files.get(name)}
 };
 async function request(action,data={},key='',staff=false,otherHeaders={}){
  const file=data instanceof Uint8Array;
  const headers={'Content-Type':file?'model/gltf-binary':'application/json','X-Dukaan':'proof',Origin:origin,...otherHeaders};
  if(key)headers['X-Order-Key']=key;
  if(sessions.has(key))headers['X-Review-Session']=sessions.get(key);
  if(file)headers['Content-Length']=String(data.length);
  return approvalRequest(new Request(origin+'/api/approvals',{headers,method:'POST',
   body:file?data:JSON.stringify({action,...data})}),{DB,BUCKET},async()=>staff);
 }
 async function ok(...args){
  const res=await request(...args);
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control'),/no-store/);
  return res.json();
 }
 const admin=async(action,data)=>{
  const result=await ok(action,data,'',true);
  if(autoLogin&&result.link){
   const {session}=await ok('unlock',{pin:result.pin},result.link);
   sessions.set(result.link,session);
  }
  return result;
 };
 const {id:customer}=await admin('customer',{name:'Demo',contact:'private@example.com'});
 const {file:model}=await admin('upload',new Uint8Array([103,108,84,70,2,0,0,0,12,0,0,0]));
 const item={model,photo:'',qty:2,width:85,depth:90,height:99,name:'Test',notes:'Finish',price:12550};
 const create=(settings={})=>admin('create',{number:'QA-1',customer,items:[item],...settings});
 return {request,ok,admin,create,customer,item,sqlite,multipart};
}

test('Only staff can manage customers and orders. Guessed IDs and expired keys fail closed',async()=>{
 const {request,create,sqlite}=await setup();
 const {id,link}=await create();
 for(const action of ['list','read','create','customer','share','payment','visibility','lighting','revise','revoke']){
  assert.equal((await request(action,{id})).status,403);
  if(action!=='read')assert.equal((await request(action,{id},link,true)).status,403);
 }
 assert.equal((await request('list',{},'',true,{Origin:'https://example.org'})).status,403);
 assert.equal((await request('read',{},id)).status,404);
 sqlite.prepare('UPDATE approval_orders SET expires=1').run();
 assert.equal((await request('read',{},link)).status,404);
});

test('Lighting is saved per item without changing approval, access, pricing or payments',async()=>{
 const {admin,create,ok,request,item}=await setup();
 const {id,link,pin}=await create({items:[{...item,lighting:65},{...item,lighting:135}]});
 await ok('approve',{version:1,revision:1,confirm:true},link);
 await admin('payment',{id,version:2,paid:100});
 const before=await ok('read',{},link);
 assert.deepEqual(before.items.map(i=>i.lighting),[65,135]);
 const change={id,version:3,index:1,model:item.model,lighting:82};
 assert.equal((await request('lighting',change,link)).status,403);
 assert.deepEqual(await admin('lighting',change),{id,version:4,lighting:82});
 assert.equal((await request('lighting',change,'',true)).status,409);
 assert.equal((await request('lighting',{...change,version:4,model:'different.glb'},'',true)).status,409);
 const after=await ok('read',{},link);
 before.items[1].lighting=82;
 assert.deepEqual(after,{...before,version:4});
 assert.equal(after.state,'approved');
 assert.equal((await admin('read',{id})).paid,100);
 assert.equal((await request('quotation',{version:4},link)).status,403);
 const access=await admin('access',{id,version:4});
 assert.equal(access.pin,pin);assert.equal(access.link,link);
});

test('Legacy proofs use standard lighting and revisions preserve valid item settings',async()=>{
 const {admin,create,ok,request,item,sqlite}=await setup();
 const {id,link}=await create({items:[item,{...item,lighting:175}]});
 sqlite.exec("UPDATE approval_orders SET body=json_remove(body,'$.items[0].lighting')");
 assert.deepEqual((await ok('read',{},link)).items.map(i=>i.lighting),[100,175]);
 const change={id,version:1,index:0,model:item.model,lighting:25};
 for(const lighting of [null,24,176,1.5,'75']){
  assert.equal((await request('lighting',{...change,lighting},'',true)).status,400);
  assert.equal((await request('revise',{id,version:1,items:[{...item,lighting}]},'',true)).status,400);
 }
 for(const index of [-1,2,0.5]){
  assert.equal((await request('lighting',{...change,index},'',true)).status,400);
 }
 await admin('lighting',change);
 await admin('revise',{id,version:2,items:[item,{...item,lighting:123}]});
 assert.deepEqual((await ok('read',{},link)).items.map(i=>i.lighting),[25,123]);
});

test('The staff list supports versioned quick sharing without exposing tokens or PINs',async()=>{
 const {admin,create,request}=await setup();
 const {id,link,pin}=await create();
 const [summary]=(await admin('list')).orders;
 assert.equal(summary.id,id);
 assert.equal(summary.version,1);
 assert.ok(summary.expires>Date.now());
 assert.deepEqual(Object.keys(summary).sort(),['customer','expires','id','name','number','paid','quotation','state','total','updated','version']);
 const input={id,version:summary.version};
 assert.deepEqual(await admin('access',input),{link,pin});
 await admin('revoke',input);
 assert.equal((await admin('list')).orders[0].expires,0);
 assert.equal((await request('access',input,'',true)).status,404);
});

test('Items-only is default. No price, payment, staff contact or customer ID leaks',async()=>{
 const {request,create,admin,ok}=await setup();
 const {id,link}=await create();
 await admin('payment',{id,version:1,paid:5137});
 const review=await ok('read',{},link);
 assert.doesNotMatch(JSON.stringify(review),/QAR|payment|12550|5137|total|price|paid|example.com|customer/i);
 assert.equal(review.quotation,false);
 assert.equal((await request('quotation',{version:2},link)).status,403);
 const staff=await admin('read',{id});
 assert.equal(staff.paid,5137);
 assert.equal(staff.total,25100);
 assert.equal(staff.items[0].price,12550);
});

test('Quotation is a separate, versioned read and staff can turn it off without losing approval',async()=>{
 const {request,create,admin,ok}=await setup();
 const {id,link}=await create({quotation:true});
 await admin('payment',{id,version:1,paid:3500});
 const review=await ok('read',{},link);
 assert.equal(review.quotation,true);
 assert.doesNotMatch(JSON.stringify(review),/QAR|payment|price|3500|12550|total/);
 assert.equal((await request('quotation',{version:1},link)).status,409);
 const quote=await ok('quotation',{version:2},link);
 assert.deepEqual(quote.prices,[12550]);
 assert.equal(quote.total,25100);
 assert.equal(quote.paid,3500);
 assert.equal(quote.payments.length,1);
 await ok('approve',{version:2,revision:1,confirm:true},link);
 await admin('visibility',{id,version:3,quotation:false});
 assert.equal((await request('quotation',{version:4},link)).status,403);
 assert.equal((await ok('read',{},link)).state,'approved');
 assert.equal((await admin('read',{id})).paid,3500);
});

test('Unpriced items are allowed only for private prices. Missing amounts are not free items',async()=>{
 const {item,create,admin,request,customer}=await setup();
 const items=[{...item,price:null}];
 const {id}=await create({items});
 assert.equal((await admin('read',{id})).total,null);
 assert.equal((await request('create',{customer,number:'QA-2',items,quotation:true},'',true)).status,400);
 assert.equal((await request('visibility',{id,version:1,quotation:true},'',true)).status,400);
 assert.equal((await request('payment',{id,version:1,paid:25},'',true)).status,400);
 assert.equal((await request('create',{customer,number:'qa-1',items},'',true)).status,409);
});

test('Approvals cannot be replayed across revisions, replaced links or revoked links',async()=>{
 const {request,create,admin,ok,item}=await setup();
 const {id,link}=await create();
 const decision={version:1,revision:1,confirm:true};
 await ok('changes',{...decision,note:'New width'},link);
 await admin('revise',{id,version:2,items:[{...item,width:125}]});
 assert.equal((await request('approve',decision,link)).status,409);
 assert.equal((await request('approve',{...decision,version:3},link)).status,409);
 const fresh=await admin('share',{id,version:3});
 assert.equal((await request('read',{},link)).status,404);
 await ok('approve',{version:4,revision:2,confirm:true},fresh.link);
 const approved=await admin('read',{id});
 assert.equal(approved.state,'approved');
 assert.equal(approved.paid,0);
 assert.equal((await request('changes',{version:5,revision:2,note:'late'},fresh.link)).status,409);
 await admin('revoke',{id,version:5});
 assert.equal((await request('read',{},fresh.link)).status,404);
});

test('Model reads are restricted to the specific order and the current revision',async()=>{
 const {request,create,admin,item}=await setup();
 const {id,link}=await create();
 assert.equal((await request('file',{file:item.model},link)).status,200);
 const {file}=await admin('upload',new Uint8Array([103,108,84,70,2,0,0,0,12,0,0,0]));
 assert.equal((await request('file',{file},link)).status,404);
 await admin('revise',{id,version:1,items:[{...item,model:file}]});
 assert.equal((await request('file',{file:item.model},link)).status,404);
 assert.equal((await request('file',{file},link)).status,200);
});
test('A QR or customer link alone cannot read, quote, download or make a decision',async()=>{
 const {request,ok,create,item,admin}=await setup(false);
 const {id,link,pin}=await create({quotation:true});
 assert.match(pin,/^[0-9]{6}$/);
 const access=await admin('access',{id,version:1});
 assert.equal(access.pin,pin);assert.equal(access.link,link);
 for(const action of ['read','quotation','file','approve','changes']){
  const res=await request(action,{file:item.model,revision:1,version:1,confirm:true},link);
  assert.equal(res.status,401);
  assert.deepEqual(await res.json(),{error:'pinRequired'});
 }
 for(const action of ['resetPin','access'])assert.equal((await request(action,{id,version:1},link)).status,403);
 const {session}=await ok('unlock',{pin},link);
 const h={'X-Review-Session':session};
 const view=await ok('read',{},link,false,h);
 assert(!('pin' in view||'token' in view||'pin_nonce' in view||'link_nonce' in view));
 const other=await create({number:'QA-2'});
 assert.equal((await request('read',{},other.link,false,h)).status,401);
 assert.equal((await request('read',{},link,false,{'X-Review-Session':'1000000000000.'+session.split('.')[1]})).status,401);
 const reset=await admin('resetPin',{id,version:1});
 assert.equal(reset.link,link);
 assert.equal((await request('read',{},link,false,h)).status,401);
 assert.equal((await request('unlock',{pin},link)).status,401);
 assert.ok((await ok('unlock',{pin:reset.pin},link)).session);
 assert.equal((await admin('read',{id})).revision,1);
});
test('Wrong guesses are limited per order and expire after the cooldown',async()=>{
 const {request,create,sqlite}=await setup(false);
 const {id,link,pin}=await create();
 const wrong=pin==='000000'?'999999':'000000';
 const attempts=await Promise.all(Array.from({length:7},()=>request('unlock',{pin:wrong},link)));
 assert.deepEqual(attempts.map(x=>x.status).sort(),[401,401,401,401,401,429,429]);
 assert.equal((await request('unlock',{pin},link)).status,429);
 sqlite.prepare('UPDATE approval_orders SET reset_at=0 WHERE id=?').run(id);
 assert.equal((await request('unlock',{pin},link)).status,200);
});
test('Existing link is protected with no replacement, including a previously printed QR',async()=>{
 const {ok,request,admin,create,sqlite}=await setup(false);
 const {id,link}=await create();
 sqlite.prepare('UPDATE approval_orders SET link_nonce=NULL,pin_nonce=NULL WHERE id=?').run(id);
 const legacy=await admin('access',{id,version:1});
 assert.equal(legacy.link,'');
 assert.equal((await request('read',{},link)).status,401);
 assert.equal((await request('access',{id,original:'wrong',version:1},'',true)).status,400);
 assert.equal((await admin('access',{id,version:1,original:link})).link,link);
 const {session}=await ok('unlock',{pin:legacy.pin},link);
 assert.equal((await ok('read',{},link,false,{'X-Review-Session':session})).number,'QA-1');
});

const {whatsappDraft,whatsappNumber}=await import('../public/site/approval-messages.js');
test('WhatsApp recipients accept Qatar and international contacts, including Arabic digits',()=>{
 for(const contact of ['5555 1234','+974 (5555) 1234','00974 5555-1234','٥٥٥٥١٢٣٤','۵۵۵۵۱۲۳۴']){
  assert.equal(whatsappNumber(contact),'97455551234');
 }
 assert.equal(whatsappNumber('+44 7700 900123'),'447700900123');
 for(const invalid of [null,'','123456','test@example.com','+97412345678','+9745555123','55551234 ext 5','55551234?text=123','001234567890123456']){
  assert.equal(whatsappNumber(invalid),'');
  assert.throws(()=>whatsappDraft(invalid,'pin','012345',false));
 }
});
test('WhatsApp drafts preserve the private fragment and keep PIN and link separate in both languages',()=>{
 for(const ar of [false,true]){
  const url=origin+'/site/approvals?lang='+(ar?'ar':'en')+'#test-token_123';
  const link=new URL(whatsappDraft('55551234','link',url,ar));
  const pin=new URL(whatsappDraft('55551234','pin','012345',ar));
  for(const draft of [link,pin]){
   assert.equal(draft.origin,'https://wa.me');
   assert.equal(draft.pathname,'/97455551234');
   assert.equal(draft.hash,'');
   assert.deepEqual([...draft.searchParams.keys()],['text']);
   assert.equal(/[\u0600-\u06ff]/u.test(draft.searchParams.get('text')),ar);
  }
  assert.ok(link.searchParams.get('text').endsWith(url));
  assert.ok(!link.searchParams.get('text').includes('012345'));
  assert.match(pin.searchParams.get('text'),/012345/);
  assert.doesNotMatch(pin.searchParams.get('text'),/https?:|test-token|fidukaan\.com/);
  assert.throws(()=>whatsappDraft('55551234','link','012345',ar));
  assert.throws(()=>whatsappDraft('55551234','pin',url,ar));
 }
});

test('inline customer creation is atomic and never defaults to an existing customer',async()=>{
 const {item,request,admin,ok}=await setup();
 const base={number:'SAMPLE',items:[item]};
 for(const input of [{},{newCustomer:{name:'   ',contact:''}},{newCustomer:{name:'Example',contact:''},customer:'other'}]){
  assert.equal((await request('create',{...base,...input},'',true)).status,400);
 }
 const fresh={name:'  نور  ',contact:'  +974 5555 1234  '};
 const {id,link}=await admin('create',{...base,newCustomer:fresh});
 const list=await admin('list');
 assert.equal(list.customers.length,2);
 const saved=list.customers.find(c=>c.name==='نور');
 assert.equal(saved.contact,'+974 5555 1234');
 assert.equal(list.orders[0].customer,saved.id);
 assert.equal((await admin('read',{id})).customer,saved.id);
 const publicView=await ok('read',{},link);
 assert.equal(publicView.name,'نور');
 assert.doesNotMatch(JSON.stringify(publicView),/5555|contact|canReassign/);
 assert.equal((await request('create',{...base,number:'sample',newCustomer:fresh},'',true)).status,409);
 assert.equal((await admin('list')).customers.length,2);
});
test('customer corrections update linked names, preserve approvals and reject stale drafts and non-staff edits',async()=>{
 const {admin,ok,request,create,customer,item}=await setup();
 const a=await create({quotation:true}),b=await create({number:'QA-2'});
 const saved={name:'Demo',contact:'private@example.com'};
 await ok('approve',{version:1,revision:1,confirm:true},a.link);
 await admin('payment',{id:a.id,version:2,paid:100});
 const edit={id:customer,previous:saved,name:'Updated name',contact:'55551234'};
 for(const action of ['updateCustomer','reassign']){
  assert.equal((await request(action,edit,a.link,true)).status,403);
  assert.equal((await request(action,edit)).status,403);
 }
 assert.equal((await request('updateCustomer',{...edit,name:''},'',true)).status,400);
 await admin('updateCustomer',edit);
 assert.equal((await request('updateCustomer',edit,'',true)).status,409);
 const list=await admin('list');
 assert.equal(list.customers.length,1);
 assert.ok(list.orders.every(order=>order.name===edit.name));
 for(const {link,pin,id} of [a,b]){
  const view=await ok('read',{},link);
  assert.equal(view.name,edit.name);
  assert.doesNotMatch(JSON.stringify(view),/55551234|contact|example.com/);
  const issued=await admin('access',{id,version:view.version});
  assert.equal(issued.link,link);assert.equal(issued.pin,pin);
  assert.equal(view.revision,1);
 }
 const row=await admin('read',{id:a.id});
 assert.equal(row.state,'approved');assert.equal(row.paid,100);assert.equal(row.quotation,true);
 assert.equal((await request('access',{id:b.id,version:1},'',true)).status,409);
 assert.equal((await request('create',{number:'STALE',items:[item],customer,customerSnapshot:saved},'',true)).status,409);
});
test('a confirmed reassignment changes one order and retires the old private access',async()=>{
 const {admin,request,ok,create,customer}=await setup();
 const a=await create(),b=await create({number:'B'});
 const update={id:a.id,version:1,newCustomer:{name:'New recipient',contact:'private phone'}};
 assert.equal((await request('reassign',update,'',true)).status,400);
 const next=await admin('reassign',{...update,confirm:true});
 assert.notEqual(next.link,a.link);
 assert.equal((await request('read',{},a.link)).status,404);
 const read=await ok('read',{},next.link);
 assert.equal(read.name,'New recipient');assert.equal(read.state,'pending');
 assert.doesNotMatch(JSON.stringify(read),/Demo|private phone|reassign/);
 assert.equal((await ok('read',{},b.link)).name,'Demo');
 assert.equal((await request('reassign',{...update,confirm:true},'',true)).status,409);
 assert.equal((await admin('list')).customers.length,2);
 const back=await admin('reassign',{id:a.id,version:2,customer,confirm:true});
 assert.equal((await ok('read',{},back.link)).name,'Demo');
 assert.equal((await request('read',{},next.link)).status,404);
});
test('an order with payments or customer decisions cannot silently be moved to another person',async()=>{
 const {admin,request,ok,create}=await setup();
 for(const action of ['approve','changes','payment']){
  const {link,id}=await create({number:action});
  if(action==='payment')await admin(action,{id,version:1,paid:10});
  else await ok(action,{version:1,revision:1,confirm:true,note:'Please revise.'},link);
  const row=await admin('read',{id});
  assert.equal(row.canReassign,false);
  assert.equal((await request('reassign',{id,version:row.version,confirm:true,newCustomer:{name:'Other',contact:''}},'',true)).status,400);
  assert.equal((await ok('read',{},link)).name,'Demo');
 }
 assert.equal((await admin('list')).customers.length,1);
});

const MiB=1024*1024;
function testModel(size){
 const bytes=new Uint8Array(size);
 bytes.set([103,108,84,70,2]);
 new DataView(bytes.buffer).setUint32(8,size,true);
 return bytes;
}
const partHeader=(ticket,part)=>({'X-Model-Upload':JSON.stringify({ticket,part})});

test('large GLBs assemble in order and keep the same PIN and file protections',async()=>{
 const {admin,request,ok,create,item,multipart}=await setup();
 const model=testModel(23*MiB+12);
 const {ticket,partSize}=await admin('beginModel',{size:model.length});
 const tags=[];
 for(let start=0;start<model.length;start+=partSize){
  const part=tags.length+1;
  model[start+14]=part;
  const {etag}=await ok('upload',model.subarray(start,start+partSize),'',true,partHeader(ticket,part));
  tags.push(etag);
 }
 assert.equal((await request('finishModel',{ticket,tags:tags.slice(1)},'',true)).status,400);
 const {file}=await admin('finishModel',{ticket,tags});
 assert.equal(multipart.size,0);
 const {link}=await create({items:[{...item,model:file}]});
 const result=await request('file',{file},link);
 assert.equal(result.headers.get('content-type'),'model/gltf-binary');
 assert.equal(Buffer.compare(new Uint8Array(await result.arrayBuffer()),model),0);
 assert.equal((await request('file',{file})).status,403);
 for(const action of ['beginModel','finishModel','abortModel']){
  assert.equal((await request(action,{size:32*MiB,ticket,tags},link,true)).status,403);
 }
});

test('model parts require staff, an intact ticket, matching lengths and a valid header',async()=>{
 const {admin,request,multipart}=await setup();
 const size=256*MiB;
 const {ticket,partSize}=await admin('beginModel',{size});
 assert.equal(partSize,8*MiB);
 const part=testModel(partSize);
 const send=(t,n,body=part,staff=true)=>request('upload',body,'',staff,partHeader(t,n));
 assert.equal((await send(ticket,1,part,false)).status,403);
 assert.equal((await send({...ticket,size:size-4},1)).status,403);
 assert.equal((await send({...ticket,file:crypto.randomUUID()+'.glb'},1)).status,403);
 assert.equal((await send({...ticket,expires:0},1)).status,400);
 assert.equal((await send(ticket,1)).status,400);
 assert.equal((await send(ticket,0)).status,400);
 assert.equal((await send(ticket,33)).status,400);
 assert.equal((await send(ticket,2,part.subarray(0,24))).status,400);
 new DataView(part.buffer).setUint32(8,size,true);
 assert.equal((await send(ticket,1)).status,200);
 assert.equal((await send(ticket,32)).status,200);
 await admin('abortModel',{ticket});
 assert.equal(multipart.size,0);
 for(const invalid of [size+4,0,-1,'123',12.5]){
  assert.equal((await request('beginModel',{size:invalid},'',true)).status,400);
 }
});

test('photos retain their 20 MB limit and oversized single requests are rejected',async()=>{
 const {request}=await setup();
 const pic=new Uint8Array(20*MiB+1);
 pic.set([255,216]);
 const send=bytes=>request('upload',bytes,'',true,{'Content-Type':'image/jpeg'});
 assert.equal((await send(pic)).status,413);
 assert.equal((await send(pic.subarray(0,20*MiB))).status,200);
 assert.equal((await request('upload',testModel(33*MiB),'',true)).status,413);
 assert.equal((await request('upload',testModel(21*MiB),'',true)).status,200);
});
