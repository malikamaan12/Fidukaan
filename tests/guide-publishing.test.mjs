import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {api,database} from './offer-fixture.mjs';
import {validatePair,assignment} from '../lib/guide-writer.mjs';

const base='https://fidukaan.com';
const start=Date.parse('2026-12-27T04:00:00Z');
const day='2026-12-27';
const catalogue=JSON.parse(readFileSync(new URL('../content/guide-index.json',import.meta.url),'utf8'));
const sample={
  slug:'rehearse-the-gift-handover-before-packing',
  en:{
    title:'Can your reception team find a wrapped gift without opening it?',
    description:'Rehearse the collection process with a substitute host before sealing personalised gifts for your Doha event.',
    h1:'Change the person running the test',
    p1:'The person who packed the gift can remember which end of the table holds the personalised organisers. Your host at a busy reception does not have that advantage. Give a colleague who missed the packing session a blank list, a stack of closed boxes and the instructions intended for the event.',
    h2:'Introduce a plausible mix-up',
    p2:'Write similar fictional names on the rehearsal list. Place the parcels in a different order and ask the colleague to fetch a particular gift while a guest is asking a question. Observe whether the colleague relies on the outside code or starts pulling at the ribbon to check the contents.',
    h3:'Make the decision before printing the labels',
    p3:'If your colleague has to open a parcel, replace the ambiguous labels with short collection codes. Put the code where it is still visible when the boxes are stacked. Repeat the exercise with a different person and keep the names on the host’s private list rather than on the outside.',
    takeaway:'An orderly table can hide an unclear label. Shuffle the boxes before deciding whether the collection process works.',
    s1:'Prepare fictional guest names',s2:'Swap the order of the boxes',s3:'Ask a new host to find a gift'
  },
  ar:{
    title:'هل يستطيع فريق الاستقبال تسليم الهدية الصحيحة من دون فتح العلبة؟',
    description:'اختبر طريقة تسليم الهدايا الشخصية في الدوحة مع شخص لم يحضر التغليف قبل طباعة الملصقات النهائية.',
    h1:'بدّل الشخص المسؤول عن التجربة',
    p1:'يتذكر من غلّف الهدايا أين وضع كل منظم مكتبي على الطاولة. أمّا زميله الذي سيستقبل الضيوف فلا يعرف ترتيب العلب. أعطه قائمة بأسماء افتراضية وعلباً مغلقة وتعليمات التسليم التي سيستخدمها الفريق في يوم الحفل، واتركه يتصرف من دون أي تلميح.',
    h2:'اختبر تشابه الأسماء',
    p2:'اختر اسمين متشابهين في القائمة وغيّر ترتيب العلب قبل أن تطلب من الزميل إحضار هدية محددة. اطرح عليه سؤالاً كما قد يفعل أحد الضيوف. راقب هل يقرأ الرمز الخارجي أم يضطر إلى فك الشريط ليتأكد من الاسم المكتوب على القطعة.',
    h3:'احسم القرار قبل طباعة الملصقات',
    p3:'إذا اضطر زميلك لفتح العلبة فاستبدل الأسماء المتشابهة برموز استلام قصيرة. ضع الرمز في مكان يمكن قراءته حتى حين تتراص العلب فوق بعضها. أعد التجربة مع شخص آخر واترك أسماء الضيوف على قائمة خاصة لدى المضيف بعيداً عن العلب المعروضة.',
    takeaway:'قد يخفي ترتيب الطاولة عيباً في الملصق. بدّل ترتيب العلب لتعرف إن كان الرمز وحده كافياً للتسليم.',
    s1:'استخدم أسماء افتراضية',s2:'غيّر ترتيب العلب',s3:'جرّب التسليم مع مضيف جديد'
  }
};
const {editionAt,publishScheduledGuide:run}=api.publisher;
function setup(t){
  const {db,sql}=database({launch:true});
  t.after(()=>sql.close());
  const calls=[];
  const env={DB:db,ASSETS:{fetch:async()=>new Response(null,{headers:{'Content-Type':'image/webp'}})},
    AI:{async run(model,input){
      calls.push([model,input]);
      return calls.length%2?{choices:[{message:{content:JSON.stringify(sample)}}]}:{response:'{"approved":true}'};
    }}};
  sql.exec("UPDATE guide_schedule SET launch_day='2026-12-23'");
  const status=()=>api.publisher.publicationStatus(db,start);
  const tick=(minute=0)=>run(env,start+minute*60000,()=>start+minute*60000);
  return {db,sql,env,calls,status,tick};
}
const page=async(lang,slug)=>api.publicPages.GET(new Request(base+'/'+lang+'/guides'+(slug?'/'+slug:'')),
  {params:Promise.resolve({locale:lang,sections:['guides',...slug?slug.split('/'):[]]})});

test('Qatar 07:00 to 23:49 with Friday and Saturday off, including a commissioning run',async t=>{
  const {tick,calls,env}=setup(t);
  assert.equal(editionAt(start-1,'').target,0);
  assert.equal(editionAt(start,'').target,20);
  assert.equal(editionAt(start-86400000,'').target,0);
  assert.equal(editionAt(start-2*86400000,'').target,0);
  assert.equal(editionAt(start-3*86400000,'').target,20);
  assert.equal(editionAt(Date.parse('2026-12-23T19:00Z'),'2026-12-23').target,1);
  await tick(-1);await tick(-1440);await tick(1011);
  await run(env,start,()=>start+86400000);
  assert.equal(calls.length,0);
});

test('one lease, two model passes, one pair on both routes and both discovery feeds',async t=>{
  const {tick,calls,status,sql}=setup(t);
  await Promise.all([tick(),tick()]);
  assert.equal(calls.length,2);assert.equal((await status()).published,1);
  assert.equal((await status()).attempts,1);
  for(const lang of ['en','ar']){
    const article=await page(lang,sample.slug);
    assert.equal(article.status,200);
    const html=await article.text();
    assert.ok(html.includes(sample[lang].title));
    assert.ok(html.includes('hreflang="ar" href="'+base+'/ar/guides/'+sample.slug));
    assert.ok(html.includes('hreflang="en" href="'+base+'/en/guides/'+sample.slug));
    assert.ok(html.includes('datePublished":"'+day+'"'));
    const listing=await (await page(lang)).text();
    assert.ok(listing.includes('href="/'+lang+'/guides/'+sample.slug+'"'));
    for(const [feed,path] of [[api.sitemap,'/sitemap.xml'],[api.directory,'/llms.txt']]){
      const body=await(await feed.GET(new Request(base+path))).text();
      assert.ok(body.includes(base+'/'+lang+'/guides/'+sample.slug));
    }
  }
  await tick(1);
  assert.equal((await status()).published,1);
  sql.exec('UPDATE guide_publications SET visible=0');
  assert.equal((await page('ar',sample.slug)).status,404);
  assert.equal((await page('en',sample.slug)).status,404);
  assert.ok(!(await(await api.sitemap.GET(new Request(base+'/sitemap.xml'))).text()).includes(sample.slug));
});

test('a missing translation, repeated topic, untrusted markup or mismatched numbers cannot be published',()=>{
  const plan=assignment(day,0,1,catalogue);
  const apply=raw=>validatePair(raw,plan,day,catalogue);
  assert.equal(apply(sample).ar.title,sample.ar.title);
  assert.throws(()=>apply({...sample,ar:undefined}),/format/);
  assert.throws(()=>apply({...sample,ar:sample.en}),/language/);
  assert.throws(()=>apply({...sample,ar:{...sample.ar,title:sample.ar.title+' ٣'}}),/numbers/);
  assert.throws(()=>apply({...sample,en:{...sample.en,p2:'<script>boo</script>'}}),/format/);
  assert.throws(()=>apply({...sample,en:{...sample.en,p2:sample.en.p1}}),/repeated/);
  assert.throws(()=>apply({...sample,slug:catalogue[0].slug}),/duplicate/);
});

test('an independent review can block the pair and a later retry recovers an expired lease',async t=>{
  const {sql,db,env}=setup(t);
  const launch=Date.parse('2026-12-23T19:00:00Z');
  const tick=(minutes=0)=>run(env,launch+minutes*60000,()=>launch+minutes*60000);
  const status=()=>api.publisher.publicationStatus(db,launch);
  const original=env.AI.run;
  env.AI.run=async(model,input)=>input.max_tokens===120?{response:'{"approved":false,"reason":"translation"}'}:{response:sample};
  await tick();
  assert.equal((await status()).lastResult,'review-translation');
  assert.equal((await page('ar',sample.slug)).status,404);
  assert.equal((await page('en',sample.slug)).status,404);
  sql.prepare("UPDATE guide_publications SET lease='stale',lease_until=?").run(launch+120000);
  env.AI.run=original;
  await tick(1);assert.equal((await status()).attempts,1);
  await tick(3);assert.equal((await status()).published,1);
  assert.equal((await status()).attempts,2);
  await tick(4);assert.equal((await status()).attempts,2);
});

test('pause, exhausted quota, a full day and daily cost cap all stop new AI calls',async t=>{
  const {sql,tick,calls,env}=setup(t);
  sql.exec('UPDATE guide_schedule SET enabled=0');
  await tick();assert.equal(calls.length,0);
  sql.exec('UPDATE guide_schedule SET enabled=1');
  let count=0;
  env.AI.run=async()=>{count++;throw Error('quota exceeded')};
  await tick();await tick(1);assert.equal(count,1);
  sql.exec("UPDATE guide_publications SET result='error',attempt=32");
  await tick(2);assert.equal(count,1);
  sql.exec('DELETE FROM guide_publications');
  const insert=sql.prepare('INSERT INTO guide_publications(day,slot,attempt,updated_at,lease_until) VALUES (?,?,1,0,0)');
  for(let i=0;i<20;i++)insert.run(day,i);
  sql.exec('UPDATE guide_publications SET attempt=5');
  await tick(3);assert.equal(count,1);
});
