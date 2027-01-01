import {glbHeader,modelUpload} from './approval-model';
import {lightingRange} from './approval-lighting';
import {approvalKey,linkFor,pinFor,validSession,unlock,type Gate} from './approval-pin';
type Item={name:string,qty:number,price:number|null,width:number,height:number,depth:number,notes:string,model:string,photo:string,lighting?:number};
type Proof={items:Item[],quotation?:boolean,revision:number,state:string,history:{event:string,date:number,revision:number,note:string}[],paid:number};
type Row=Gate&{number:string,customer:string,name:string,body:string,version:number,expires:number,updated:number};
const uuid=()=>crypto.randomUUID();
const hash=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const send=(data:unknown,status=200)=>Response.json(data,{status,headers});
const fail=(error:string,status=400):never=>{throw send({error},status)};
function field(s:unknown,n=100,optional=false){
 if(typeof s!=='string'||s.trim().length>n||(!optional&&!s.trim()))return fail('invalid');
 return s.trim();
}
function num(n:number,max:number,min=1){
 if(!Number.isSafeInteger(n)||n<min||n>max)return fail('invalid');
 return n;
}
const total=(p:Proof)=>p.items.reduce((sum,i)=>sum+i.qty*(i.price??0),0);
const lightingLevel=(value:number)=>num(value,lightingRange.max,lightingRange.min);
const priced=(p:Proof)=>p.items.every(i=>i.price!==null);
function customerView(row:Row,p:Proof){
 // Send an allowlist. A hidden quotation must never reach the browser,
 // including through the payment history or the admin's customer record.
 return {
  name:row.name,number:row.number,version:row.version,revision:p.revision,state:p.state,
  quotation:p.quotation===true&&priced(p),
  items:p.items.map(({name,notes,qty,width,height,depth,model,photo,lighting})=>
    ({name,notes,qty,width,height,depth,model,photo,lighting:lighting??lightingRange.standard})),
  history:p.history.filter(h=>h.event!=='payment'&&h.event!=='reassign')
 };
}

function canReassign(p:Proof){
 return p.state==='pending'&&p.paid===0&&!p.history.some(h=>['payment','approve','changes'].includes(h.event));
}
function view(r:Row){
 const p:Proof=JSON.parse(r.body);
 return {id:r.id,number:r.number,canReassign:canReassign(p),customer:r.customer,name:r.name,version:r.version,expires:r.expires,updated:r.updated,...p,total:priced(p)?total(p):null};
}
const query='SELECT o.id,o.token,o.link_nonce,o.pin_nonce,o.number,o.customer,o.version,o.expires,o.body,o.updated,c.name FROM approval_orders o JOIN approval_customers c ON c.id=o.customer';
export async function approvalRequest(req:Request,env:{DB:D1Database,BUCKET:R2Bucket},admin:()=>Promise<boolean>){
 try{
 const db=env.DB,bucket=env.BUCKET;
 if(req.method!=='POST'||req.headers.get('X-Dukaan')!=='proof'||(req.headers.has('origin')&&req.headers.get('origin')!==new URL(req.url).origin))return fail('denied',403);
 const key=req.headers.get('X-Order-Key');
 const staff=!key&&await admin();
 if(!key&&!staff)return fail('denied',403);
 const now=Date.now();
 const type=req.headers.get('content-type')||'';
 if(type!=='application/json'){
  if(!staff)return fail('denied',403);
  const upload=req.headers.get('X-Model-Upload');
  if(upload){
   if(upload.length>4096)return fail('file');
   const {ticket,part}=JSON.parse(upload)||{};
   return send(await modelUpload(req,db,bucket,{action:'modelPart',ticket,part},fail));
  }
  const ext=({'model/gltf-binary':'glb','image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as Record<string,string>)[type];
  const length=Number(req.headers.get('content-length'));
  // Retain single-request support for photos and older order forms.
  // Larger designs use bounded multipart requests, never a full model buffer.
  if(!ext||!Number.isSafeInteger(length)||length<1)return fail('file');
  if(length>(ext==='glb'?32:20)*1024*1024)return fail(ext==='glb'?'modelParts':'photoSize',413);
  const bytes=new Uint8Array(await req.arrayBuffer());
  const tag=String.fromCharCode(...bytes.slice(0,12));
  if(bytes.length!==length||!(ext==='glb'?glbHeader(bytes,length):ext==='jpg'?bytes[0]===255&&bytes[1]===216:ext==='png'?tag.startsWith('\x89PNG'):tag.slice(8)==='WEBP'))return fail('file');
  const file=uuid()+'.'+ext;
  await bucket.put('proofs/'+file,bytes,{httpMetadata:{contentType:type}});
  return send({file});
 }
 if(Number(req.headers.get('content-length'))>100000)return fail('invalid');
 const d=await req.json<Record<string,any>>();
 const action=d?.action;
 if(!d||typeof action!=='string')return fail('invalid');
 if(!staff&&!['read','unlock','quotation','file','approve','changes'].includes(action))return fail('denied',403);
 if(['beginModel','finishModel','abortModel'].includes(action)){
  return send(await modelUpload(req,db,bucket,d,fail));
 }
 if(action==='list'){
  const customers=(await db.prepare('SELECT * FROM approval_customers ORDER BY created DESC').all()).results;
  const orders=(await db.prepare(query+' ORDER BY o.updated DESC').all<Row>()).results.map(r=>{
   const {id,customer,number,name,paid,total,state,updated,quotation,expires,version}=view(r);
   return {id,customer,number,name,paid,total,state,updated,quotation,expires,version};
  });
  return send({customers,orders});
 }
 if(action==='customer'){
  const id=uuid();
  await db.prepare('INSERT INTO approval_customers VALUES (?,?,?,?)').bind(id,field(d.name),field(d.contact,150,true),now).run();
  return send({id});
 }
 if(action==='updateCustomer'){
  const id=field(d.id),name=field(d.name),contact=field(d.contact,150,true);
  const before=[id,field(d.previous?.name),field(d.previous?.contact,150,true)];
  // Do not let a stale tab overwrite another editor or share with a stale contact.
  const [,saved]=await db.batch([
   db.prepare('UPDATE approval_orders SET version=version+1 WHERE customer=? AND EXISTS (SELECT 1 FROM approval_customers WHERE id=? AND name=? AND contact=?)').bind(id,...before),
   db.prepare('UPDATE approval_customers SET name=?,contact=? WHERE id=? AND name=? AND contact=?').bind(name,contact,...before)
  ]);
  if(!saved.meta.changes)return fail('stale',409);
  return send({id,name,contact});
 }
 const digest=key?await hash(key):'';
 const row=action==='create'?null:await db.prepare(query+(staff?' WHERE o.id=?':' WHERE o.token=? AND o.expires>?')).bind(...(staff?[field(d.id)]:[digest,now])).first<Row>();
 if(!row&&action!=='create')return fail('missing',404);
 if(row&&!staff){
  const secret=await approvalKey(db);
  if(action==='unlock'){
   const result=await unlock(db,secret,row,d.pin,now);
   return send(result,result.error==='locked'?429:result.error?401:200);
  }
  if(!await validSession(secret,row,req.headers.get('X-Review-Session')||'',now))return fail('pinRequired',401);
 }
 if(row&&staff&&(action==='access'||action==='resetPin')){
  if(!row.token||row.expires<=now)return fail('missing',404);
  if(d.version!==row.version)return fail('stale',409);
  const secret=await approvalKey(db);
  // Pre-PIN links only stored their digest. An admin can restore the QR
  // from the original link without changing the link already sent.
  let link=row.link_nonce?await linkFor(secret,row.link_nonce):'';
  if(!link&&d.original){
   const token=field(d.original,120);
   if(await hash(token)!==row.token)return fail('mismatch');
   link=token;
  }
  if(action==='resetPin'){
   row.pin_nonce=uuid();
   const result=await db.prepare('UPDATE approval_orders SET pin_nonce=?, attempts=0, reset_at=0, version=version+1, updated=? WHERE id=? AND version=?')
    .bind(row.pin_nonce,now,row.id,row.version).run();
   if(!result.meta.changes)return fail('stale',409);
  }
  return send({link,pin:await pinFor(secret,row)});
 }
 const p:Proof=row?JSON.parse(row.body):{items:[],revision:0,state:'pending',paid:0,history:[]};
 if(row&&action==='read')return send(staff?view(row):customerView(row,p));
 if(row&&action==='quotation'){
  if(!p.quotation||!priced(p))return fail('denied',403);
  if(d.version!==row.version)return fail('stale',409);
  return send({prices:p.items.map(i=>i.price),total:total(p),paid:p.paid,
   payments:p.history.filter(h=>h.event==='payment')});
 }
 if(action==='file'){
  const file=field(d.file);
  if(!p.items.some(i=>i.photo===file||i.model===file))return fail('missing',404);
  const obj=await bucket.get('proofs/'+file);
  if(!obj)return fail('missing',404);
  return new Response(obj.body,{headers:{...headers,'Content-Type':obj.httpMetadata?.contentType||'application/octet-stream'}});
 }
 if(row&&d.version!==row.version)return fail('stale',409);
 if(action==='lighting'&&row&&staff){
  // A presentation change must not replace the proof or reopen an approved design.
  const item=p.items[num(d.index,p.items.length-1,0)];
  if(item.model!==d.model)return fail('stale',409);
  item.lighting=lightingLevel(d.lighting);
  const saved=await db.prepare('UPDATE approval_orders SET body=?,updated=?,version=version+1 WHERE id=? AND version=?')
   .bind(JSON.stringify(p),now,row.id,row.version).run();
  if(!saved.meta.changes)return fail('stale',409);
  return send({id:row.id,version:row.version+1,lighting:item.lighting});
 }
 const id=row?.id||uuid();
 let note='',link='';
 if(action==='create'||action==='revise'){
  p.quotation=d.quotation===true;
  if(!Array.isArray(d.items)||!d.items.length||d.items.length>25)return fail('invalid');
  const file=async (x:unknown,model:boolean)=>{
   const f=field(x,50,!model);
   if(!f)return '';
   if(!/^[a-f0-9-]{36}\.(glb|jpg|png|webp)$/.test(f)||model!==f.endsWith('.glb')||!await bucket.head('proofs/'+f))return fail('file');
   return f;
  };
  p.items=await Promise.all(d.items.map(async(i:Item,index:number)=>{
   const previous=p.items[index];
   const retained=previous?.model===i.model?previous?.lighting:undefined;
   return {name:field(i.name),notes:field(i.notes,1000,true),
    price:i.price===null&&!p.quotation?null:num(i.price as number,100000000,0),
    qty:num(i.qty,1000),width:num(i.width,100000),height:num(i.height,100000),depth:num(i.depth,100000),
    lighting:i.lighting===undefined?retained??lightingRange.standard:lightingLevel(i.lighting),
    model:await file(i.model,true),photo:await file(i.photo,false)};
  }));
  if((!priced(p)&&p.paid>0)||total(p)<p.paid)return fail('amount');
  p.revision++;p.state='pending';
 }else if(action==='approve'||action==='changes'){
  if(staff||p.state!=='pending'||d.revision!==p.revision)return fail('stale',409);
  if(action==='approve'&&d.confirm!==true)return fail('invalid');
  if(action==='changes')note=field(d.note,1000);
  p.state=action==='approve'?'approved':'changes';
 }else if(action==='reassign'){
  if(!row||d.confirm!==true||!canReassign(p))return fail('invalid');
 }else if(action==='visibility'){
  if(typeof d.quotation!=='boolean'||(d.quotation&&!priced(p)))return fail('amount');
  p.quotation=d.quotation;
 }else if(action==='payment'){
  if(!priced(p))return fail('amount');
  const amount=num(d.paid,total(p),0);
  if(amount===p.paid)return fail('amount');
  p.paid=amount;note=(amount/100).toFixed(2)+' QAR';
 }else if(!['share','revoke'].includes(action))return fail('invalid');
 const issue=action==='share'||action==='create'||action==='reassign';
 const nonce=issue?uuid():null;
 const secret=nonce?await approvalKey(db):null;
 if(nonce&&secret)link=await linkFor(secret,nonce);
 const token=link?await hash(link):null;
 const pinNonce=issue?uuid():null;
 if(!['share','revoke','visibility'].includes(action))p.history.push({event:action,date:now,revision:p.revision,note});
 const expires=link?now+30*86400000:action==='revoke'?0:row?.expires||0;
 if(!row||action==='reassign'){
  if(d.newCustomer&&d.customer!=null)return fail('invalid');
  const customer=d.newCustomer?uuid():field(d.customer);
  if(customer===row?.customer)return fail('invalid');
  const statements:D1PreparedStatement[]=[];
  if(d.newCustomer){
   const name=field(d.newCustomer.name),contact=field(d.newCustomer.contact,150,true);
   // Only create an inline customer when the associated order can also be saved.
   const guard=row?'EXISTS (SELECT 1 FROM approval_orders WHERE id=? AND version=?)':
    'NOT EXISTS (SELECT 1 FROM approval_orders WHERE number=?)';
   statements.push(db.prepare('INSERT INTO approval_customers(id,name,contact,created) SELECT ?,?,?,? WHERE '+guard)
    .bind(customer,name,contact,now,...(row?[id,row.version]:[field(d.number,50)])));
  }
  const match=d.customerSnapshot&&!d.newCustomer;
  const condition='SELECT id FROM approval_customers WHERE id=?'+(match?' AND name=? AND contact=?':'');
  const values=match?[customer,field(d.customerSnapshot.name),field(d.customerSnapshot.contact,150,true)]:[customer];
  if(!row){
   statements.push(db.prepare('INSERT OR IGNORE INTO approval_orders(id,number,customer,token,expires,version,body,updated,link_nonce,pin_nonce) SELECT ?,?,?,?,?,1,?,?,?,? WHERE EXISTS ('+condition+')')
    .bind(id,field(d.number,50),customer,token,expires,JSON.stringify(p),now,nonce,pinNonce,...values));
  }else{
   statements.push(db.prepare('UPDATE approval_orders SET customer=?,body=?,updated=?,version=version+1,expires=?,token=?,link_nonce=?,pin_nonce=?,attempts=0,reset_at=0 WHERE id=? AND version=? AND EXISTS ('+condition+')')
    .bind(customer,JSON.stringify(p),now,expires,token,nonce,pinNonce,id,row.version,...values));
  }
  const results=await db.batch(statements);
  if(!results[results.length-1].meta.changes){
   if(!row&&await db.prepare('SELECT 1 FROM approval_orders WHERE number=?').bind(field(d.number,50)).first())return fail('duplicate',409);
   return fail('stale',409);
  }
 }else{
  const result=await db.prepare('UPDATE approval_orders SET body=?,updated=?,version=version+1,expires=?'+(link||!expires?',token=?,link_nonce=?,pin_nonce=?,attempts=0,reset_at=0':'')+' WHERE id=? AND version=?').bind(JSON.stringify(p),now,expires,...(link||!expires?[token,nonce,pinNonce]:[]),id,row.version).run();
  if(!result.meta.changes)return fail('stale',409);
 }
 return send({id,link,...(secret?{pin:await pinFor(secret,{id,token,pin_nonce:pinNonce,link_nonce:nonce})}:{})});
 }catch(e){if(e instanceof Response)return e;if(e instanceof SyntaxError)return send({error:'invalid'},400);return send({error:'unavailable'},503)}
}
