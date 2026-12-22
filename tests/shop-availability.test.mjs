import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';
import {printHomepage} from '../lib/print-home.js';
import {printMedia,printMediaButtons,printPhotos} from '../lib/print-media.js';
import {editions} from '../lib/print-editions.js';
import {decodeSurface} from '../experience/product-surface.js';
import {buildPiece,builders} from '../experience/print-models.js';
import {Box3,Vector3} from 'three';
import {catalogueSnapshot} from '../lib/shop-product.js';
import {shopListingSample,readBag} from '../lib/shop-bag.js';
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

test('server HTML and interactive home present only active 3D prints in both languages',async t=>{
  const db=database(t),catalogue=await currentCatalogue(db),policy=await readAvailability(db);
  const html=(config,locale='en',server=false)=>printHomepage({locale,server,enabled:config.enabled,
    products:[...catalogue.values()].map(p=>({...p,comingSoon:!shopProductOpen(p,config)}))});
  const lamp='falcon-wall-projection-lamp';
  const page=html(policy);
  for(const key of ['spiral-vase','orbit-lattice-led-shell','joyful-planter']){
    assert.ok(page.includes('data-market-quick="'+key+'"'));
    assert.ok(html(policy,'ar',true).includes('href="/ar/products/'+key+'"'));
    const paused=html({...policy,paused:[key]});
    assert.doesNotMatch(paused,/print-hero.webp/);
    assert.equal(paused.includes(key),false);
  }
  assert.equal(page.match(/data-market-quick=/g)?.length,3);
  assert.match(page,/Explore Luma/);
  assert.match(html(policy,'ar'),/اكتشف مصباح لوما/);
  assert.ok(page.includes('href="/en/products/luma-wall-projection-lamp"'));
  assert.ok(page.includes('href="/en/contact"'));
  assert.doesNotMatch(html({...policy,paused:[lamp]}),/falcon-wall-projection-lamp|ph-lamp-title/);
  assert.doesNotMatch(html({...policy,enabled:['awards','print','uv','gifts']}),/collection\/(uv|awards|gifts)|award-acrylic-arch/);
  const closed=html({...policy,enabled:['gifts']});
  assert.match(closed,/Coming soon/);
  assert.doesNotMatch(closed,/data-market-quick|shop\/collection|service\/3d-printing|falcon-wall-projection-lamp/);
  const few=printHomepage({locale:'en',enabled:['print','awards'],products:[
    {...catalogue.get('award-acrylic-arch'),comingSoon:false},
    {...catalogue.get('spiral-vase'),active:false,comingSoon:false},
    {...catalogue.get('hoodie-name-pen-cup'),comingSoon:false,name:['A <pen> & "ink"','قلم']}
  ]});
  assert.match(few,/A &lt;pen&gt; &amp; &quot;ink&quot;/);
  assert.doesNotMatch(few,/award-acrylic-arch|spiral-vase/);
});

test('Falcon is a real, pausable lamp listing that cannot be ordered as a zero-price bag line',async t=>{
  const db=database(t),policy=await readAvailability(db),catalogue=await currentCatalogue(db);
  const lamp=catalogue.get('falcon-wall-projection-lamp');
  assert.equal(lamp.subcategoryId,'lighting');
  assert.equal(shopProductOpen(lamp,policy),true);
  const snapshot=catalogueSnapshot(lamp,lamp.template);
  assert.equal(snapshot.printDetails.quoteOnly,true);
  assert.equal(shopListingSample(snapshot),null);
  const line={sku:lamp.template,product:snapshot,quantity:1,note:''};
  assert.equal(readBag([line]),null);
  const manipulated={...snapshot,printDetails:{...snapshot.printDetails,quoteOnly:false}};
  const guard=await resolveShopSubmission(db,[{...line,product:manipulated}],policy);
  assert.deepEqual(guard.closed,[lamp.sku]);
  const paused=await change(db,policy,'product',lamp.sku,false);
  assert.equal(shopProductOpen(lamp,paused),false);
  assert.ok(shopProductOpen(catalogue.get('spiral-vase'),paused));
});

test('each 3D print has matching bilingual media and fast-start HD video, with no actions on paused listings', async t=>{
  const catalogue=await currentCatalogue(database(t));
  assert.equal(new Set(editions).size,99);
  const rooms=[];
  for(const sku of editions){
    assert.ok(catalogue.has(sku),sku);
    const item={...catalogue.get(sku), comingSoon:false};
    const media=printMedia(item,'en');
    const views=printPhotos(item,'en').filter(photo=>photo.render);
    assert.equal(views.length,2);
    assert.equal(new Set(views.map(p=>p.src)).size,2);
    assert.equal(views[0].src,media.poster);
    assert.equal(media.sku,sku);
    assert.notEqual(media.alt,printMedia(item,'ar').alt);
    assert.match(printMediaButtons(item,'ar'),/شاهد الفيديو/);
    assert.match(printMediaButtons(item,'en'),/View in 3D/);
    for(const paused of [{comingSoon:true},{active:false},{sku:'new-design'}]){
      assert.equal(printMediaButtons({...item,...paused},'en'),'');
    }
    const file=path=>readFile(new URL('../public/site/'+path,import.meta.url));
    const [image,video]=await Promise.all([file(media.image),file(media.film)]);
    if(media.scene){
      rooms.push(sku);
      assert.equal((await file(media.scene)).toString('ascii',4,8),'ftyp');
    }
    const stream=video.indexOf('avc1',video.indexOf('stsd'));
    assert.ok(stream>0,sku);
    assert.equal(video.readUInt16BE(stream+28),1080,sku);
    assert.equal(video.readUInt16BE(stream+30),1080,sku);
    assert.equal(image.toString('ascii',8,12),'WEBP');
    assert.equal(video.toString('ascii',4,8),'ftyp');
    assert.ok(video.indexOf('moov')>0 && video.indexOf('moov')<video.indexOf('mdat'),sku+' streams before full download');
  }
  assert.equal(rooms.length,8);
});

test('every interactive piece has finite geometry and is centred for orbiting',async ()=>{
  for(const sku of editions){
    let group;
    if(Object.hasOwn(builders,sku))group=buildPiece(sku);
    else{
      const data=await readFile('public/site/shop-media/models/'+sku+'.bin');
      group=await decodeSurface(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),sku);
      assert.ok(data.length<1024*1024,sku);
      assert.ok(group.children[0].geometry.index.count>15000,sku);
    }
    const box=new Box3().setFromObject(group);
    assert.ok(box.getCenter(new Vector3()).length()<1e-5,sku);
    assert.ok(box.getSize(new Vector3()).toArray().every(d=>Number.isFinite(d)&&d>0),sku);
    group.traverse(node=>{
      if(!node.isMesh)return;
      for(const key of ['position','normal']){
        assert.ok(node.geometry.attributes[key].array.every(Number.isFinite),sku+' '+key);
      }
    });
  }
});
