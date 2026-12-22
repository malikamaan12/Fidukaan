import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {api,database,get,send} from './offer-fixture.mjs';
import {printPhotos,printMedia,shadowSku} from '../lib/print-media.js';
import {shopCardDescription,suggestedPieces} from '../lib/shop-catalogue.js';
function start(t){
  const {sql,db}=database({launch:true}),out=[];
  t.after(()=>sql.close());
  api.bindings.RESEND_API_KEY='mock';
  t.mock.method(globalThis,'fetch',async (endpoint,init)=>{
    assert.equal(endpoint,'https://api.resend.com/emails');
    out.push(JSON.parse(init.body));return Response.json({id:'mock-'+out.length});
  });
  async function request(email,newsletter=true,language='en'){
    const reply=await send(api.feed,{action:'join',name:'سارة',email,language,newsletter});
    assert.equal(reply.status,200);
    const {challenge}=await reply.json(),msg=out.at(-1);
    const link=msg.text.match(/confirm\.html\?lang=..#[a-f0-9-]+\.([a-f0-9]{64})/)[1];
    assert.ok(msg.html.includes(link));
    return {action:'verify',challenge,link};
  }
  async function register(...args){
    const result=await send(api.feed,await request(...args));
    assert.equal(result.status,200);
    return result.headers.get('set-cookie').split(';')[0];
  }
  return {sql,db,out,request,register};
}
const content={title:'Test',subject:'Hello {{name}}',headline:'Welcome',body:'A <test> product',button:'Choose',image:'shadow-skyline',path:'/en/shop',locale:'en',segment:'prospects'};
test('name, one-use verification, duplicate aliases and separate opt-in',async t=>{
  const {sql,register,request}=start(t);
  const email='n.oor+store@gmail.com';
  assert.equal((await send(api.feed,{action:'join',email})).status,400);
  assert.equal((await send(api.feed,{action:'join',email:'hello..@example.com',name:'Test'})).status,400);
  const data=await request(email,false);
  assert.equal(sql.prepare('SELECT count(*) n FROM shop_members').get().n,0);
  assert.notEqual(sql.prepare('SELECT link_hash FROM shop_signins').get().link_hash,data.link);
  const verified=await send(api.feed,data);
  assert.equal(verified.status,200);
  assert.equal((await send(api.feed,data)).status,400);
  const member=(await(await get(api.feed,verified.headers.get('set-cookie').split(';')[0])).json()).member;
  assert.equal(member.marketing,'none');assert.equal(member.name,'سارة');
  sql.exec('UPDATE shop_signins SET created_at=created_at-61000');
  const cookie=await register('noor@googlemail.com',true);
  assert.equal(sql.prepare('SELECT count(*) n FROM shop_members').get().n,1);
  assert.equal(sql.prepare('SELECT marketing FROM shop_members').get().marketing,'subscribed');
  assert.equal((await send(api.feed,{action:'newsletter',enabled:false},cookie)).status,200);
  assert.equal(sql.prepare('SELECT marketing FROM shop_members').get().marketing,'unsubscribed');
  const expired=await request('stale@example.test');
  sql.exec('UPDATE shop_signins SET expires_at=1');assert.equal((await send(api.feed,expired)).status,400);
});
test('mail desk checks staff, filters audience, escapes preview and honours queued unsubscribe',async t=>{
  const {sql,db,out,register}=start(t);
  api.bindings.staff=false;
  assert.equal((await get(api.mail)).status,403);
  assert.equal((await send(api.mail,{action:'save',content})).status,403);
  api.bindings.staff=true;
  await register('a@example.test');await register('b@example.test');await register('c@example.test',false);await register('d@example.test',true,'ar');
  assert.equal((await send(api.mail,{action:'save',content:{...content,path:'//other.domain'}})).status,400);
  const preview=await (await send(api.mail,{action:'preview',content})).json();assert.equal(preview.count,2);assert.match(preview.html,/&lt;test&gt;/);
  const {id}=await(await send(api.mail,{action:'save',content})).json();
  assert.equal((await send(api.mail,{action:'schedule',id,revision:1,confirm:true,due:0})).status,200);
  assert.equal((await send(api.mail,{action:'schedule',id,revision:1,confirm:true,due:0})).status,409);
  out.length=0;await api.dispatchMail(db,api.bindings,1);
  assert.equal(out.length,1);assert.equal(out[0].to[0],'a@example.test');
  assert.equal(out[0].headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
  const key=sql.prepare("SELECT stop_key FROM shop_members WHERE email_key='b@example.test'").get().stop_key;
  const url='https://example.test/api/unsubscribe?key='+key;
  await api.remove.GET(new Request(url));
  assert.equal(sql.prepare("SELECT count(*) n FROM mail_queue WHERE state='pending'").get().n,1);
  await api.remove.POST(new Request(url,{method:'POST'}));
  await api.dispatchMail(db,api.bindings);await api.dispatchMail(db,api.bindings);
  assert.equal(out.length,1);
  const result=await (await get(api.mail)).json();
  assert.equal(result.count,4);assert.equal(result.projects[0].state,'complete');
  assert.equal(result.log.find(r=>r.state==='skipped').n,1);
  assert.equal(sql.prepare('SELECT count(*) n FROM mail_history').get().n,4);
});
test('reusable drafts, scheduled cancellation, pause, resume and permanent suppression',async t=>{
  const {sql,db,out,register}=start(t);
  const first=await register('a@example.test');
  const second=await register('b@example.test');
  await register('c@example.test');
  sql.exec("UPDATE shop_members SET stop_key=NULL,address=NULL,marketing='none' WHERE email_key='a@example.test'");
  assert.equal((await send(api.feed,{action:'newsletter',enabled:true},first)).status,200);
  assert.equal(sql.prepare("SELECT length(stop_key) n FROM shop_members WHERE email_key='a@example.test'").get().n,64);
  const edit=async (action,id,revision,extra={})=>{
    const res=await send(api.mail,{action,id,revision,...extra});
    assert.equal(res.status,200,action);return res.json();
  };
  const template=await edit('save',undefined,undefined,{template:true,content});
  await edit('save',template.id,1,{content:{...content,title:'Updated'}});
  assert.equal((await send(api.mail,{action:'schedule',id:template.id,revision:2,confirm:true,due:0})).status,409);
  await edit('delete',template.id,2);
  const draft=await edit('save',undefined,undefined,{content}),id=draft.id;
  await edit('schedule',id,1,{confirm:true,due:Date.now()+120000});
  out.length=0;await api.dispatchMail(db,api.bindings,1);assert.equal(out.length,0);
  await edit('cancel',id,2);await edit('schedule',id,3,{confirm:true,due:0});
  await api.dispatchMail(db,api.bindings,1);
  await edit('pause',id,5);
  await api.dispatchMail(db,api.bindings,1);assert.equal(out.length,1);
  const m=sql.prepare("SELECT invite FROM shop_members WHERE email_key='b@example.test'").get();
  await edit('suppress',m.invite);
  assert.equal((await send(api.feed,{action:'newsletter',enabled:true},second)).status,403);
  await edit('resume',id,6);
  await api.dispatchMail(db,api.bindings);
  assert.deepEqual(out.map(m=>m.to[0]),['a@example.test','c@example.test']);
  assert.equal(sql.prepare("SELECT state FROM mail_projects WHERE id=?").get(id).state,'complete');
});
test('private dashboard measures repeat visits, purchase intent, bounces and privacy filters',async t=>{
  const {sql,db}=start(t);
  const now=Date.now(),first=now-864000000;
  const data={stage:'view',page:'home',language:'en',visitor:'c'.repeat(32),visit:'a'.repeat(32),source:'email',device:'phone'};
  assert.equal((await send(api.activity,{...data,email:'private'})).status,400);
  assert.equal(await api.recordVisit(db,{...data,page:undefined,other:'home'}),false);
  for(const [i,stage] of ['view','view','bag','quote'].entries()){
    assert.equal(await api.recordVisit(db,{...data,stage,page:i?'spiral-vase':'home'},first+i),true);
  }
  await api.recordVisit(db,{...data,visit:'b'.repeat(32),page:'arbitrary-text'},first+86400000);
  assert.equal(sql.prepare("SELECT count(*) n FROM visit_events WHERE page='arbitrary-text'").get().n,0);
  const j=await api.visitReport(db,first-500,now);
  assert.deepEqual([j.visitors,j.sessions,j.products,j.bags,j.bagQuotes,j.returning_users,j.retained,j.eligible,j.bounces],[1,2,1,1,1,1,1,1,1]);
  assert.equal(j.top[0].key,'spiral-vase');assert.equal(j.channels.find(c=>c.kind==='source').conversions,1);
  api.bindings.staff=false;assert.equal((await get(api.activity)).status,403);
});
test('localized catalogue, answers, active sitemap, video and product schema agree',async t=>{
  const {db}=start(t),base='https://fidukaan.com';
  const items=(await(await get(api.catalogue)).json()).products.filter(p=>!p.comingSoon);
  const sitemap=await (await api.sitemap.GET(new Request(base+'/sitemap.xml'))).text();
  assert.match(sitemap,/image:loc/);assert.doesNotMatch(sitemap,/award-acrylic-arch|collection\/awards/);
  const graph=s=>JSON.parse(s.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph'];
  for(const locale of ['ar','en']){
    const homepage=await(await api.shopIndex(new Request(base+'/'+locale),db,locale,[])).text();
    const faqs=graph(homepage).find(x=>x['@type']==='FAQPage').mainEntity;
    for(const faq of faqs)assert.ok(homepage.includes(faq.acceptedAnswer.text));
    for(const sku of [shadowSku,'spiral-vase','cookie-coaster','award-acrylic-arch']){
      const html=await(await api.product.GET(new Request(base+'/p/'+sku+'?lang='+locale),{params:Promise.resolve({sku})})).text();
      const p=graph(html).find(x=>x['@type']==='Product');
      if(sku==='award-acrylic-arch'){assert.equal(p,undefined);assert.match(html,/noindex/);continue;}
      assert.equal(p.sku,sku);assert.ok(p.image.length>=2);assert.ok(html.includes('data-product-preview'));
      assert.ok(html.indexOf('<base href="/site/">')<html.indexOf('href="fonts/'));
      if(sku===shadowSku){assert.equal(p.offers,undefined);assert.equal(p.additionalProperty.length,4);}
      else assert.ok(Number(p.offers.price)>0);
    }
  }
  let films=0;
  for(const item of items){
    assert.ok(suggestedPieces(item,items).every(v=>v.sku!==item.sku&&!v.comingSoon));
    assert.ok(shopCardDescription(item,'en').length<=145);
    for(const extra of printPhotos(item,'en'))assert.ok((await readFile('public/site/'+extra.src)).length>3000);
    if(printMedia(item,'en'))films++;
  }
  assert.equal(films,99);
});
