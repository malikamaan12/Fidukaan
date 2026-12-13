import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';

const modules=await Promise.all(['admin-csv','admin-csv-import','catalogue-store','partner-data'].map(async name=>{
  const compiled=await build({entryPoints:[fileURLToPath(new URL('../lib/'+name+'.ts',import.meta.url))],bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent'});
  return import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
}));
const [csv,imports,catalogue,partners]=modules;
const migrations=await Promise.all((await readdir(new URL('../drizzle/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort().map(f=>readFile(new URL('../drizzle/'+f,import.meta.url),'utf8')));
function database(t){
  const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());for(const migration of migrations)sql.exec(migration);
  const db={prepare(statement){
    function prepared(values=[]){
      const p=sql.prepare(statement),named=[...new Set(statement.match(/\?\d+/g)||[])];
      const args=named.length?[Object.fromEntries(named.map(key=>[key,values[Number(key.slice(1))-1]]))]:values;
      return {bind:(...v)=>prepared(v),all:async()=>{const results=p.all(...args);return {results,meta:{changes:sql.prepare('SELECT changes() AS n').get().n}};},first:async field=>{const row=p.get(...args);return row?(field?row[field]:row):null;},run:async()=>({meta:{changes:p.run(...args).changes}})};
    }
    return prepared();
  },async batch(statements){sql.exec('BEGIN');try{const result=[];for(const p of statements)result.push(await p.all());sql.exec('COMMIT');return result;}catch(error){sql.exec('ROLLBACK');throw error;}}};
  return {db,sql};
}
const quote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
const file=(kind,rows)=>csv.templateCsv(kind)+rows.map(row=>row.map(quote).join(',')).join('\r\n');
const stockRow=(quantity=12,extra={})=>['name-necklace','Cable','45','Silver','Polished',quantity,'3',''].map((v,i)=>extra[i]??v);
const contactRow=(email='owner@example.invalid',extra={})=>['Test owner','Doha, Studio',email,'+974 1234 5678','supplier','','English',''].map((v,i)=>extra[i]??v);
const preview=(db,kind,text)=>imports.csvImport(db,{action:'preview',kind,csv:text});
const submission=(kind,text,review)=>({action:'import',kind,csv:text,fingerprint:review.fingerprint,requestId:crypto.randomUUID()});

test('templates, BOM, quoted commas/newlines and physical row numbers are parsed without silent columns',()=>{
  const text=file('partners',[contactRow('one@example.invalid',{0:'A "quoted" name',1:'First\nSecond'})]);
  const parsed=csv.readImportCsv(text,'partners');assert.equal(parsed[0].row,2);assert.equal(parsed[0].values.company,'First\nSecond');assert.equal(parsed[0].values.name,'A "quoted" name');
  assert.throws(()=>csv.readImportCsv('Email,Email,Contact name,Type\na@b.com,a@b.com,A,supplier','partners'),/invalid_header/);
  assert.throws(()=>csv.readImportCsv(csv.templateCsv('inventory'),'inventory'),/empty_csv/);
  assert.throws(()=>csv.readImportCsv('name,email,type\n"unclosed,email,supplier','partners'),/invalid_csv/);
  assert.throws(()=>csv.readImportCsv('name,email,type\na,b@c.com','partners'),error=>error.issues[0].row===2);
  assert.throws(()=>csv.readImportCsv(file('inventory',Array.from({length:101},()=>stockRow())),'inventory'),/too_many_rows/);
});

test('stock preview is read-only; first import starts tracking, preserves offers and fees, and records opening balances',async t=>{
  const {db,sql}=database(t);
  const products=await catalogue.currentCatalogue(db,true),base=products.get('name-necklace');
  assert.ok(base);
  const beforeVersions=sql.prepare('SELECT COUNT(*) AS n FROM shop_product_versions').get().n;
  const text=file('inventory',[stockRow('١٢')]),review=await preview(db,'inventory',text);
  assert.deepEqual(review.issues,[]);assert.equal(review.canImport,true);assert.equal(review.created,1);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM shop_chain_stock').get().n,0);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM shop_product_versions').get().n,beforeVersions);
  const request=submission('inventory',text,review),saved=await imports.csvImport(db,request);
  assert.equal(saved.created,1);assert.equal(saved.replayed,false);
  const stock=sql.prepare('SELECT * FROM shop_chain_stock WHERE sku_key=?').get('name-necklace');
  assert.equal(stock.quantity,12);assert.equal(stock.low_threshold,3);
  const product=(await catalogue.currentCatalogue(db,true)).get('name-necklace');
  assert.equal(product.unit,base.unit);assert.equal(product.active,base.active);
  const combinations=product.necklaceOptions.chainStyle.cable.combinations;
  assert.equal(combinations.length,18);assert.ok(combinations.every(c=>c.priceMinor===(base.necklaceRatesMinor?.chainStyle?.cable??0)));
  assert.equal(combinations.filter(c=>c.stock!==undefined).length,1);
  assert.equal(sql.prepare('SELECT kind FROM shop_chain_movements').get().kind,'opening');
  // A lost-response retry must not restore stock that has since been sold.
  sql.prepare('UPDATE shop_chain_stock SET quantity=10').run();
  assert.equal((await imports.csvImport(db,request)).replayed,true);
  assert.equal(sql.prepare('SELECT quantity FROM shop_chain_stock').get().quantity,10);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM admin_csv_imports').get().n,1);
});

test('invalid and duplicate stock rows block all writes, including shared pools and unavailable combinations',async t=>{
  const {db,sql}=database(t);
  for(const rows of [[stockRow(),stockRow(4)],[stockRow(),stockRow('')],[stockRow(4,{7:'Used by Arabic and English necklaces'})],[stockRow(4,{2:'75'})],[stockRow(4,{0:'missing-product'})]]){
    const text=file('inventory',rows),review=await preview(db,'inventory',text);
    assert.equal(review.canImport,false);assert.ok(review.issues.length);
  }
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM shop_chain_stock').get().n,0);
  const duplicate=await preview(db,'inventory',file('inventory',[stockRow(),stockRow()]));
  assert.deepEqual(duplicate.rows.map(r=>r.action),['invalid','invalid']);
});

test('stock corrections set exact balances, keep blank thresholds and reject stale previews atomically',async t=>{
  const {db,sql}=database(t),initial=file('inventory',[stockRow()]);
  await imports.csvImport(db,submission('inventory',initial,await preview(db,'inventory',initial)));
  const text=file('inventory',[stockRow(4,{6:''})]),review=await preview(db,'inventory',text);
  const request=submission('inventory',text,review);
  await imports.csvImport(db,request);
  assert.equal(sql.prepare('SELECT quantity FROM shop_chain_stock').get().quantity,4);
  assert.equal(sql.prepare('SELECT low_threshold FROM shop_chain_stock').get().low_threshold,3);
  assert.equal(sql.prepare("SELECT change FROM shop_chain_movements WHERE kind='correction'").get().change,-8);
  const next=file('inventory',[stockRow(9),stockRow(7,{2:'50'})]);
  const stale=await preview(db,'inventory',next);
  sql.prepare('UPDATE shop_chain_stock SET quantity=2').run();
  await assert.rejects(()=>imports.csvImport(db,submission('inventory',next,stale)),/import_conflict/);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM shop_chain_stock').get().n,1);
  const fresh=await preview(db,'inventory',next),raceDb={...db,async batch(statements){
    if(statements.length>2)sql.prepare('UPDATE shop_chain_stock SET quantity=1').run();
    return db.batch(statements);
  }};
  await assert.rejects(()=>imports.csvImport(raceDb,submission('inventory',next,fresh)),/import_conflict/);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM shop_chain_stock').get().n,1);
  assert.equal(sql.prepare('SELECT quantity FROM shop_chain_stock').get().quantity,1);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM admin_csv_imports').get().n,2);
});

test('partners import pending contacts, match email, preserve account ownership/status/payouts and ignore blank optional edits',async t=>{
  const {db,sql}=database(t),text=file('partners',[contactRow('Owner@example.invalid',{7:'5.5'})]);
  const review=await preview(db,'partners',text);assert.equal(review.canImport,true);assert.equal(review.created,1);
  const request=submission('partners',text,review);
  await imports.csvImport(db,request);
  const first=sql.prepare('SELECT * FROM partner_accounts').get();assert.equal(first.status,'pending');assert.equal(first.default_bps,550);assert.equal(first.company,'Doha, Studio');
  sql.prepare("UPDATE partner_accounts SET user_id='verified-owner',status='paused',payout_method='bank_transfer',payout_contact='bank@example.invalid',revision=revision+1").run();
  assert.equal((await imports.csvImport(db,request)).replayed,true);
  const update=file('partners',[contactRow('OWNER@example.invalid',{0:'Updated owner',1:'',3:'',6:'',7:''})]);
  const updatedReview=await preview(db,'partners',update);assert.equal(updatedReview.updated,1);
  await imports.csvImport(db,submission('partners',update,updatedReview));
  const updated=sql.prepare('SELECT * FROM partner_accounts').get();
  assert.equal(updated.id,first.id);assert.equal(updated.code,first.code);assert.equal(updated.user_id,'verified-owner');assert.equal(updated.status,'paused');
  assert.equal(updated.payout_method,'bank_transfer');assert.equal(updated.payout_contact,'bank@example.invalid');assert.equal(updated.company,first.company);assert.equal(updated.phone,first.phone);assert.equal(updated.default_bps,550);
  assert.equal(updated.name,'Updated owner');assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM partner_entries').get().n,0);
  const unchanged=await preview(db,'partners',update);assert.equal(unchanged.unchanged,1);
});

test('partner validation is all-or-nothing; concurrent account changes and conflicting retry payloads cannot overwrite',async t=>{
  const {db,sql}=database(t);
  for(const rows of [[contactRow(),contactRow('OWNER@example.invalid')],[contactRow('bad-email')],[contactRow('a@b.invalid',{4:'administrator'})],[contactRow('a@b.invalid',{7:'101'})],[contactRow('a@b.invalid',{5:'javascript:alert(1)'})]]){
    const review=await preview(db,'partners',file('partners',rows));assert.equal(review.canImport,false);
  }
  const text=file('partners',[contactRow(),contactRow('second@example.invalid')]),review=await preview(db,'partners',text);
  const request=submission('partners',text,review);
  const raceDb={...db,async batch(statements){await partners.createPartner(db,{name:'Another admin entry',email:'owner@example.invalid',role:'vendor'},null);return db.batch(statements);}};
  await assert.rejects(()=>imports.csvImport(raceDb,request),/import_conflict/);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM partner_accounts').get().n,1);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM admin_csv_imports').get().n,0);
  const next=await preview(db,'partners',text),nextRequest=submission('partners',text,next);
  await imports.csvImport(db,nextRequest);
  await assert.rejects(()=>imports.csvImport(db,{...nextRequest,csv:file('partners',[contactRow('changed@example.invalid')])}),/request_conflict/);
});

test('upload reader rejects unsupported content and oversized streamed bodies',async()=>{
  await assert.rejects(()=>csv.readImportRequest(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'text/plain'},body:'text'})),/invalid_request/);
  await assert.rejects(()=>csv.readImportRequest(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:'[]'})),/invalid_request/);
  const tooLarge='x'.repeat(2*1024*1024+5000);
  await assert.rejects(()=>csv.readImportRequest(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:tooLarge})),/file_too_large/);
  const data=await csv.readImportRequest(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'preview',kind:'partners',csv:'a'})}));
  assert.equal(data.kind,'partners');
});
