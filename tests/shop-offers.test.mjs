import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {api,database,rule,send,get} from './offer-fixture.mjs';
import {cleanOffer,offerHours,offerState,priceOffers,offerRows,promotionStamp,validOfferQuote} from '../lib/shop-promotions.js';
import {normalizeBag,savedBrief,suggestedQuote} from '../lib/service-quotes.js';

const row=(unit,quantity=1,sku='box',setup=0)=>({product:{sku,group:'print'},unit,quantity,setup});
const quote=(extra,rows,packing=0)=>priceOffers([{...cleanOffer(rule(extra)),id:'a'}],rows,packing);
const init=t=>{const {db,sql}=database();t.after(()=>sql.close());return {db,sql};};
const save=async (extra={},state='live')=>{
  const res=await send(api.manager,{action:'create',settings:rule(extra),state});
  assert.equal(res.status,200);return (await res.json()).id;
};
const fetchFeed=async cookie=>(await get(api.feed,cookie)).json();
const body=async (cookie='',email='shopper@example.test',qty=2,extras={},sku='spiral-vase')=>{
  const product=(await (await api.catalogue.GET()).json()).products.find(p=>p.sku===sku);
  const lines=[{sku:product.template,quantity:qty,note:'',product:{...product,revision:product.quoteRevision||product.revision}}];
  const {offers}=extras.offerCode?await (await send(api.feed,{action:'apply',code:extras.offerCode},cookie)).json():await fetchFeed(cookie);
  const {promotion}=priceOffers(offers,offerRows(normalizeBag(lines)),0,!!extras.partnerCode);
  lines[0].product.unit=.01; // Client pricing and any injected discount must be discarded.
  const design=JSON.stringify({kind:'shop',serviceCode:'storefront',quoteScope:{lines,promotion:{saving:200000}}});
  const data=new FormData();
  for(const [k,v] of Object.entries({requestKey:crypto.randomUUID(),name:'Fixture',language:'en',service:'storefront',email,design,offerStamp:promotionStamp(promotion),...extras}))data.set(k,v);
  return data;
};
async function requestChallenge(email){
  let code;
  api.bindings.RESEND_API_KEY='local-fixture';
  const original=globalThis.fetch;
  globalThis.fetch=async (_url,init)=>{
    code=JSON.parse(init.body).text.match(/\b[0-9]{8}\b/)[0];
    return Response.json({id:'fixture'});
  };
  let reply;
  try{reply=await send(api.feed,{action:'join',name:'Fixture',email});}finally{globalThis.fetch=original;}
  assert.equal(reply.status,200);
  const {challenge}=await reply.json();
  return {action:'verify',challenge,code};
}
async function join(t,email,invite=''){
  const payload={...await requestChallenge(email),invite};
  const verified=await send(api.feed,payload);
  assert.equal(verified.status,200);
  assert.equal((await send(api.feed,payload)).status,400);
  const cookie=verified.headers.get('set-cookie');
  assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);
  return cookie.split(';')[0];
}
test('the classic storefront and team scripts parse before deployment',async()=>{
  const base=new URL('../public/site/',import.meta.url);
  const html=await readFile(new URL('index.html',base),'utf8');
  const scripts=[...html.matchAll(/<script src="([\w.-]+\.js)(?:\?[^"]*)?"/g)].map(m=>m[1]);
  for(const name of ['admin-offers.js','shop-offers.js','shop.js','catalogue-print-editor.js','storefront.js'])assert.ok(scripts.includes(name));
  for(const filename of scripts)new Script(await readFile(new URL(filename,base),'utf8'),{filename});
});
test('shop launch icons have the declared sizes and all shortcuts stay on the public store',async()=>{
  const base=new URL('../public/',import.meta.url);
  const manifest=JSON.parse(await readFile(new URL('dukaan.webmanifest',base),'utf8'));
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.start_url,'/');
  assert.deepEqual(manifest.shortcuts.map(s=>s.url),['/en/shop/collection/print','/site/#/service/3d-printing/model/upload','/site/#/shop/bag']);
  for(const {src,sizes} of [...manifest.icons,{src:'/site/brand/dukaan-tab.png',sizes:'32x32'},{src:'/site/brand/dukaan-touch.png',sizes:'180x180'}]){
    const bytes=await readFile(new URL(src.slice(1).split('?')[0],base));
    assert.equal(bytes.toString('ascii',1,4),'PNG');
    assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),sizes);
  }
});
test('one-time login rejects expired codes and stops after five incorrect entries',async t=>{
  const {sql}=init(t);
  const pin=await requestChallenge('wrong@example.test');
  const incorrect=pin.code==='00000000'?'11111111':'00000000';
  for(let i=0;i<5;i++)assert.equal((await send(api.feed,{...pin,code:incorrect})).status,400);
  assert.equal((await send(api.feed,pin)).status,400);
  const old=await requestChallenge('expired@example.test');
  sql.prepare('UPDATE shop_signins SET expires_at=0 WHERE id=?').run(old.challenge);
  assert.equal((await send(api.feed,old)).status,400);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM shop_members').get().n,0);
});
test('inclusive QAR thresholds use the highest level, not the sum, and round to dirhams',()=>{
  for(const [amount,saving] of [[9999,0],[10000,1000],[19999,2000],[20000,5000],[20002,5001]]){
    assert.equal(quote({},[row(amount)]).total,amount-saving);
  }
  assert.equal(quote({cap:1000},[row(20000)]).total,19000);
  assert.equal(quote({setup:false},[row(9500,1,'a',500)]).total,10000);
  assert.equal(quote({},[row(9500,1,'a',500)],2000).total,11000);
  assert.equal(quote({method:'fixed',value:50000},[row(9000)]).total,0);
});
test('buy more price breaks group variants by SKU, exclude setup and respect target collections',()=>{
  const v={method:'volume',tiers:[{at:3,bps:2500}],target:'collection',keys:['print']};
  const x=row(1000,2,'x',400),y=row(2000,1,'x'),z=row(400,1,'z');
  assert.equal(quote(v,[x,z]).goals[0].at,3);
  assert.equal(quote(v,[x,y,z]).total,3800);
  assert.equal(quote({...v,keys:['uv']},[x,y,z]).total,4800);
  assert.equal(quote({target:'sku',keys:['x']},[row(10000,1,'x'),row(15000,1,'y')]).total,24000);
});
test('bundle discounts only the cheapest qualifying pieces and can repeat or mix',()=>{
  const bundle={method:'bundle',buy:1,get:1,value:5000,repeat:true,mix:false};
  assert.equal(quote(bundle,[row(1000)]).goals[0].at,2);
  assert.equal(quote(bundle,[row(1000,5)]).total,4000);
  assert.equal(quote({...bundle,repeat:false},[row(1000,5)]).total,4500);
  const rows=[row(3000),row(700,1,'other')];
  assert.equal(quote(bundle,rows).total,3700);
  assert.equal(quote({...bundle,mix:true},rows).total,3350);
  assert.equal(quote({...bundle,mix:true},rows.reverse()).total,3350);
});
test('campaigns compete, stacking is disabled, limits and malformed rules fail safely',()=>{
  const a={...cleanOffer(rule()),id:'a'},b={...cleanOffer(rule({method:'percent',value:2000})),id:'b'};
  assert.equal(priceOffers([a,b],[row(20000)]).total,15000);
  assert.equal(priceOffers([a,b],[row(10000)]).total,8000);
  assert.equal(priceOffers([{...b,locked:'join'}],[row(10000)]).total,10000);
  for(const invalid of [{name:['','']},{days:[]},{days:[7]},{code:'%%'},{limit:-1},{start:1500,end:0},{method:'percent',value:10001},
    {tiers:[{at:1,bps:100},{at:1,bps:300}]},{tiers:[{at:1,bps:400},{at:2,bps:200}]},{target:'sku',keys:[]},{once:true},
    {method:'delivery',delivery:0,audience:'first'},{method:'delivery',delivery:1000}]){
    assert.equal(cleanOffer(rule(invalid)),null);
  }
});
test('Doha Friday nights run into Saturday. End dates are exclusive and a frozen rule stays off',()=>{
  const friday=Date.parse('2026-12-18T23:00:00+03:00');
  const o={...rule({start:23*60,end:60,days:[5],from:friday,until:friday+7200000}),state:'live'};
  assert.equal(offerHours(o,friday-1).next,friday);
  assert.equal(offerState(o,friday-1),'scheduled');
  assert.equal(offerState(o,friday),'live');
  assert.equal(offerState(o,friday+7199999),'live');
  assert.equal(offerState(o,friday+7200000),'ended');
  assert.equal(offerState({...o,state:'frozen'},friday),'frozen');
  assert.equal(offerState({...o,days:[4]},friday),'ended');
  const nextWeek=friday+7*86400000;
  assert.equal(offerHours(rule({until:nextWeek}),friday).next,nextWeek);
  assert.equal(offerHours(rule({days:[5,6]}),friday).next,friday+25*3600000);
  assert.deepEqual(offerHours(rule(),friday),{active:true,next:0});
});
test('delivery-only offers can have a maximum bag value including packing and setup',()=>{
  const free={method:'delivery',audience:'first',delivery:1500,maxOrder:10000};
  assert.equal(quote(free,[row(8000,1,'demo',1000)],1000).total,1500);
  assert.equal(quote(free,[row(8000,1,'demo',1000)],1001).promotion,null);
  assert.equal(cleanOffer(rule({...free,maxOrder:-1})),null);
});
test('staff only, same-origin writes, optimistic revisions, draft, publish, freeze, resume, edit and delete',async t=>{
  init(t);
  api.bindings.staff=false;
  assert.equal((await get(api.manager)).status,403);
  assert.equal((await send(api.manager,{})).status,403);
  api.bindings.staff=true;
  assert.equal((await send(api.manager,{},'','https://foreign.test')).status,403);
  const id=await save({},'draft');
  const change=(revision,state)=>send(api.manager,{id,action:'state',revision,state});
  assert.equal((await fetchFeed()).offers.length,0);
  assert.equal((await change(1,'live')).status,200);
  assert.equal((await change(1,'frozen')).status,409);
  const submission=await body();
  assert.equal((await change(2,'frozen')).status,200);
  assert.equal((await send(api.checkout,submission)).status,409);
  assert.equal((await fetchFeed()).offers.length,0);
  await change(3,'live');
  assert.equal((await send(api.manager,{action:'edit',id,revision:4,state:'live',settings:rule({cap:900})})).status,200);
  assert.equal((await fetchFeed()).offers[0].cap,900);
  assert.equal((await send(api.manager,{action:'delete',id,revision:5})).status,200);
  assert.equal((await fetchFeed()).offers.length,0);
});
test('checkout reprices from the server, snapshots the credit, reserves one use and retries the same receipt',async t=>{
  const {sql}=init(t),id=await save({limit:1});
  const a=await body(),b=await body();
  const first=await send(api.checkout,a);
  assert.equal(first.status,201);
  const receipt=await first.json(),p=receipt.promotion;
  assert.equal(p.id,id);assert.ok(p.subtotal>=19000);
  assert.equal((await send(api.checkout,b)).status,409);
  assert.equal((await fetchFeed()).offers.length,0);
  assert.equal((await (await get(api.manager)).json()).offers[0].uses,1);
  await send(api.manager,{action:'delete',id,revision:1});
  assert.deepEqual(await (await send(api.checkout,a)).json(),receipt);
  const stored=sql.prepare('SELECT * FROM enquiries WHERE id=?').get(receipt.id);
  const brief=savedBrief('storefront',stored.design),items=suggestedQuote(brief).items.map(x=>({...x,description:x.labels.en}));
  assert.equal(items.at(-1).price,-p.saving/100);
  assert.ok(validOfferQuote(items,p,2000));
  assert.equal(validOfferQuote(items,null,0),false);
  const draft={action:'quote',id:receipt.id,items,deliveryMinor:2000,validUntil:''};
  assert.equal((await send(api.admin,draft)).status,201);
  items.at(-1).price--;
  assert.equal((await send(api.admin,draft)).status,400);
  const noOffer=await (await send(api.checkout,await body())).json();
  assert.equal(noOffer.promotion,undefined);
  assert.equal(JSON.parse(sql.prepare('SELECT design FROM enquiries WHERE id=?').get(noOffer.id).design).quoteScope.promotion,undefined);
});
test('only one checkout reserves the final redemption when requests race',async t=>{
  const {sql}=init(t);
  await save({limit:1});
  const submissions=await Promise.all([body(),body()]);
  const statuses=await Promise.all(submissions.map(async data=>(await send(api.checkout,data)).status));
  assert.deepEqual(statuses.sort(),[201,409]);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM enquiries').get().n,1);
});
test('the live welcome gift covers one of five active prints and its setup, never extras or packaging',async t=>{
  const {sql}=database({launch:true});t.after(()=>sql.close());
  const [campaign]=(await fetchFeed()).offers;
  assert.equal(campaign.locked,'join');
  assert.equal(campaign.placement,'both');
  assert.equal(campaign.keys.length,5);
  const {products}=await (await api.catalogue.GET()).json();
  const free={...campaign,locked:''};
  for(const sku of campaign.keys){
    const product=products.find(p=>p.sku===sku);
    assert.equal(product.comingSoon,false);
    const rows=offerRows(normalizeBag([{sku:product.template,quantity:1,product,note:''}]));
    assert.equal(priceOffers([campaign],rows).promotion,null);
    assert.equal(priceOffers([free],rows).total,0);
    assert.equal(priceOffers([free],rows).promotion.giftSku,sku);
    rows[0].quantity=4;
    assert.equal(priceOffers([free],rows,680).total,3*rows[0].unit+680);
  }
  const other=row(9000,2,'spiral-vase',1500);
  assert.equal(priceOffers([free],[other]).promotion,null);
  const bag=[other,row(1800,2,campaign.keys[0],2000),row(2800,2,campaign.keys[2],2000)];
  assert.equal(priceOffers([free],bag).promotion.saving,4800);
  for(const override of [{keys:[]},{zones:[]},{zones:[{km:5,fee:50},{km:5,fee:50}]},{delivery:50},{audience:'all'}]){
    assert.equal(cleanOffer({...free,code:'',limit:0,...override}),null);
  }
});
test('first-print quote enforces stored distance bands, custom fees beyond 20 km, and a single redemption',async t=>{
  const {sql}=database({launch:true});t.after(()=>sql.close());
  const email='first@example.test',cookie=await join(t,email);
  const submission=()=>body(cookie,email,1,{},'cookie-coaster');
  const unstamped=await submission();unstamped.delete('offerStamp');
  assert.equal((await send(api.checkout,unstamped,cookie)).status,409);
  const second=await submission();
  const accepted=await send(api.checkout,await submission(),cookie);
  assert.equal(accepted.status,201);
  const {id,promotion}=await accepted.json();
  assert.equal(promotion.total,0);
  assert.equal(promotion.giftSku,'cookie-coaster');
  assert.equal((await send(api.checkout,second,cookie)).status,409);
  assert.equal((await fetchFeed(cookie)).offers.length,0);
  assert.equal((await send(api.manager,{action:'state',id:promotion.id,revision:1,state:'frozen'})).status,200);
  assert.equal((await fetchFeed()).offers.length,0);
  const {serviceQuote}=await (await api.admin.GET(new Request('https://example.test/api/admin?id='+id))).json();
  const items=serviceQuote.items.map(x=>({...x,description:x.labels.en}));
  const draft={action:'quote',id,items,validUntil:''};
  for(const [deliveryDistanceM,deliveryMinor] of [[null,3000],[-1,3000],[20001,0],[5001,3000],[5000,5000],[20000,6000]]){
    assert.equal((await send(api.admin,{...draft,deliveryDistanceM,deliveryMinor})).status,400);
  }
  for(const [deliveryDistanceM,deliveryMinor] of [[0,3000],[5000,3000],[5001,5000],[20000,5000],[20001,7250]]){
    const quote=await send(api.admin,{...draft,deliveryDistanceM,deliveryMinor});
    assert.equal(quote.status,201);
    const saved=sql.prepare('SELECT * FROM quotes WHERE id=?').get((await quote.json()).id);
    assert.equal(saved.delivery_distance_m,deliveryDistanceM);
    assert.equal(saved.delivery_minor,deliveryMinor);
  }
});
test('a welcome bag containing paid extras keeps the saved item credit when the distance rules change',async t=>{
  const {sql}=database({launch:true});t.after(()=>sql.close());
  const email='extras@example.test',cookie=await join(t,email);
  const pending=await body(cookie,email,3,{},'tyre-initial-keyring');
  const req=await send(api.checkout,await body(cookie,email,3,{},'tyre-initial-keyring'),cookie);
  assert.equal(req.status,201);
  const {id,promotion}=await req.json();
  assert.equal(promotion.total,5600);
  const [o]=(await fetchFeed()).offers;
  const edit={action:'edit',id:o.id,revision:o.revision,state:'live',settings:{...o,code:'',limit:0,keys:['cookie-coaster'],zones:[{km:5,fee:3500},{km:20,fee:5500}]}};
  assert.equal((await send(api.manager,edit)).status,200);
  assert.equal((await send(api.checkout,pending,cookie)).status,409);
  const {serviceQuote}=await (await api.admin.GET(new Request('https://example.test/api/admin?id='+id))).json();
  const items=serviceQuote.items.map(x=>({...x,description:x.labels.en}));
  const draft={action:'quote',id,items,validUntil:'',deliveryMinor:3000,deliveryDistanceM:4700};
  assert.equal((await send(api.admin,{...draft,deliveryMinor:3500})).status,400);
  assert.equal((await send(api.admin,{...draft,items:items.map(x=>({...x,quantity:1}))})).status,400);
  assert.equal((await send(api.admin,draft)).status,201);
});
test('first order requires a verified email, once only, and locks the fee in a delivery-only quote',async t=>{
  const {sql}=init(t),email='one@example.test';
  await save({method:'delivery',audience:'first',delivery:1800});
  assert.equal((await fetchFeed()).offers[0].locked,'join');
  const cookie=await join(t,email);
  const submission=await body(cookie,email),other=await body(cookie,email);
  assert.equal((await send(api.checkout,submission)).status,409);
  const wrong=await body(cookie,'other@example.test');
  assert.equal((await send(api.checkout,wrong,cookie)).status,409);
  const taken=await send(api.checkout,submission,cookie);
  assert.equal(taken.status,201);
  const {promotion:p,id}=await taken.json();
  assert.equal(p.total,1800);assert.equal(p.saving,p.subtotal);
  assert.equal((await send(api.checkout,other,cookie)).status,409);
  assert.equal((await fetchFeed(cookie)).offers.length,0);
  const {serviceQuote}=await (await api.admin.GET(new Request('https://example.test/api/admin?id='+id))).json();
  const items=serviceQuote.items.map(x=>({...x,description:x.labels.ar}));
  const draft={action:'quote',id,items,language:'ar',deliveryMinor:0,validUntil:''};
  assert.equal((await send(api.admin,draft)).status,400);
  const q=await send(api.admin,{...draft,deliveryMinor:1800});assert.equal(q.status,201);
  const quoteId=(await q.json()).id;
  assert.equal((await send(api.admin,{action:'quote-status',status:'accepted',id,quoteId})).status,200);
  assert.equal(sql.prepare('SELECT status FROM enquiries WHERE id=?').get(id).status,'accepted');
  await send(api.feed,{action:'logout'},cookie);
  assert.equal((await fetchFeed(cookie)).member,null);
});
test('legacy approved Gmail aliases block first orders, while anonymous responses disclose no customer history',async t=>{
  const {sql}=init(t);
  await save({audience:'first'});
  const email='person@gmail.com';
  const result=await (await send(api.checkout,await body('','p.erson+old@googlemail.com'))).json();
  sql.prepare("UPDATE enquiries SET status='accepted' WHERE id=?").run(result.id);
  const logged=await join(t,email);
  assert.equal((await fetchFeed(logged)).offers.length,0);
  assert.equal((await fetchFeed()).member,null);
});
test('personal invites bind once. A friend must approve a signed-in order to unlock the referrer discount',async t=>{
  const {sql}=init(t);
  const parent=await join(t,'me@example.test'),invite=(await fetchFeed(parent)).member.invite;
  await save({audience:'referrer',once:true});
  await save({audience:'invited',once:true});
  const customer=await join(t,'friend@example.test',invite);
  assert.equal((await fetchFeed(parent)).member.friends,0);
  const resp=await send(api.checkout,await body(customer,'friend@example.test'),customer);
  assert.equal(resp.status,201);
  const {id,promotion}=await resp.json();
  assert.equal(promotion.audience,'invited');
  assert.equal((await fetchFeed(parent)).member.friends,0);
  sql.prepare("UPDATE enquiries SET status='accepted' WHERE id=?").run(id);
  const feed=await fetchFeed(parent);
  assert.equal(feed.member.friends,1);
  assert.equal(feed.offers.find(o=>o.audience==='referrer').locked,'');
  assert.equal((await fetchFeed(customer)).offers.find(o=>o.audience==='invited'),undefined);
  assert.equal((await send(api.feed,{action:'join',name:'Fixture',email:'me@example.test'})).status,429);
  sql.prepare('UPDATE shop_signins SET created_at=created_at-61000 WHERE email=?').run('me@example.test');
  const relog=await join(t,'me@example.test',invite);
  assert.equal((await fetchFeed(relog)).offers.find(o=>o.audience==='invited').locked,'invitation');
});
test('the editor can require two distinct verified signups instead of approved orders',async t=>{
  init(t);
  const parent=await join(t,'host@example.test'),invite=(await fetchFeed(parent)).member.invite;
  await save({audience:'referrer',referralEvent:'registered',referralGoal:2,once:true});
  await join(t,'friend1@example.test',invite);
  assert.equal((await fetchFeed(parent)).offers[0].locked,'share');
  await join(t,'friend2@example.test',invite);
  const feed=await fetchFeed(parent);
  assert.equal(feed.member.registrations,2);
  assert.equal(feed.member.friends,0);
  assert.equal(feed.offers[0].locked,'');
  assert.equal(cleanOffer(rule({audience:'referrer',referralGoal:0})),null);
});
test('private discounts and affiliate deals require a real code and a claimed active partner',async t=>{
  const {sql}=init(t);
  await save({code:'EID25'});
  const feed=await fetchFeed();assert.equal(feed.hasCodes,true);assert.deepEqual(feed.offers,[]);
  const withCode=await body('','customer@example.test',2,{offerCode:'EID25'});
  assert.equal((await send(api.checkout,withCode)).status,201);
  const id=await save({audience:'affiliate'}),partnerCode='DUK-1234500000';
  const order=await body('','buyer@example.test',2,{partnerCode});
  const partnerFeed=async()=>await (await send(api.feed,{action:'apply',code:'',partnerCode})).json();
  assert.equal((await partnerFeed()).partner,false);
  assert.equal((await send(api.checkout,order)).status,400);
  sql.prepare(`INSERT INTO partner_accounts(id,user_id,email,email_key,name,role,status,code,default_bps,created_at,updated_at)
      VALUES('account','demo','partner@example.test','partner@example.test','Local','affiliate','active',?,1000,1,1)`).run(partnerCode);
  assert.equal((await partnerFeed()).partner,true);
  const confirmed=await send(api.checkout,order);
  assert.equal(confirmed.status,201);
  const receipt=await confirmed.json();
  assert.equal(receipt.promotion.id,id);
  const saved=sql.prepare('SELECT partner_code,partner_estimate_minor FROM enquiries WHERE id=?').get(receipt.id);
  assert.equal(saved.partner_code,partnerCode);assert.ok(saved.partner_estimate_minor>0);
});
