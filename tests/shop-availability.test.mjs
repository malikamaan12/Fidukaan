import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';
import {shopProductOpen,shopServiceOpen} from '../lib/shop-availability.js';

const bundle=await build({stdin:{
  contents:"export * from './lib/shop-availability-store'; export * from './lib/catalogue-store';",
  resolveDir:fileURLToPath(new URL('..',import.meta.url))
},platform:'node',bundle:true,write:false,format:'esm',logLevel:'silent'});
const {readAvailability,saveAvailability,currentCatalogue,resolveShopSubmission,availabilityGuard}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const dir=new URL('../drizzle/',import.meta.url);
const migrations=await Promise.all((await readdir(dir)).filter(f=>f.endsWith('.sql')).sort().map(f=>readFile(new URL(f,dir),'utf8')));
function database(t) {
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  for(const migration of migrations)sql.exec(migration);
  return {prepare(text){
    const statement=sql.prepare(text);
    function prepare(...args){
      return {bind:prepare,first:async()=>statement.get(...args),all:async()=>({results:statement.all(...args)}),
        run:async()=>({meta:statement.run(...args)})};
    }
    return prepare();
  }};
}
const change=(db,policy,scope,key,enabled)=>saveAvailability(db,{scope,key,enabled,expectedRevision:policy.revision});

test('the release uses shop collections, including cross-listed 3D pieces, independently of the underlying template',async t=>{
  const db=database(t),policy=await readAvailability(db),products=await currentCatalogue(db);
  assert.deepEqual(policy,{revision:1,enabled:['print'],paused:[]});
  const open=products.get('hoodie-name-pen-cup'),closed=products.get('award-acrylic-arch');
  assert.equal(open.template,closed.template);
  assert.equal(shopProductOpen(open,policy),true);
  assert.equal(shopProductOpen(closed,policy),false);
  assert.equal(shopProductOpen({...open,active:false},policy),false);
  assert.equal(shopProductOpen({...closed,printDetails:{collections:['qatar','print']}},policy),true);
  assert.equal(shopServiceOpen('3d-printing',policy),true);
  for(const service of ['gifts','decor','uv-printing','other'])assert.equal(shopServiceOpen(service,policy),false);
  assert.equal(shopServiceOpen('gifts',policy,'name-necklace'),false);
});

test('switches persist, item pauses outlast reopening and a stale admin edit cannot overwrite another change',async t=>{
  const db=database(t),original=await readAvailability(db);
  const product=(await currentCatalogue(db)).get('award-acrylic-arch');
  let policy=await change(db,original,'collection','awards',true);
  assert.equal(shopProductOpen(product,policy),true);
  await assert.rejects(change(db,original,'collection','uv',true),{code:'availability_changed',status:409});
  assert.equal((await db.prepare('SELECT 1 WHERE '+availabilityGuard).bind(original.revision).first()),undefined);
  policy=await change(db,policy,'product',product.sku.toUpperCase(),false);
  policy=await change(db,policy,'collection','awards',false);
  policy=await change(db,policy,'collection','awards',true);
  assert.equal(shopProductOpen(product,policy),false);
  policy=await change(db,policy,'product',product.sku,true);
  assert.equal(shopProductOpen(product,policy),true);
  assert.deepEqual(await readAvailability(db),policy);
  assert.deepEqual((await currentCatalogue(db)).get(product.sku),product);
  for(const [scope,key,value] of [['product','no-such-sku',false],['collection','__proto__',true],['collection','uv','false'],['invalid','print',true]])
    await assert.rejects(change(db,policy,scope,key,value),{code:'invalid_field'});
  assert.deepEqual(await readAvailability(db),policy);
});

test('order validation uses authoritative current products and can suspend every collection',async t=>{
  const db=database(t),policy=await readAvailability(db),products=await currentCatalogue(db);
  const order=async settings=>resolveShopSubmission(db,['hoodie-name-pen-cup','award-acrylic-arch'].map(key=>{
    const {template,sku,quoteRevision}=products.get(key);
    return {sku:template,product:{sku,revision:quoteRevision,group:'print',comingSoon:false}};
  }),settings);
  assert.deepEqual((await order(policy)).closed,['award-acrylic-arch']);
  const suspended=await change(db,policy,'collection','print',false);
  assert.deepEqual((await order(suspended)).closed,['hoodie-name-pen-cup','award-acrylic-arch']);
  assert.equal(shopServiceOpen('3d-printing',suspended),false);
  const reopened=await change(db,suspended,'collection','print',true);
  const paused=await change(db,reopened,'product','hoodie-name-pen-cup',false);
  assert.equal((await order(paused)).closed.length,2);
});
