import {readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadGuides, topics, directory, relatedTo, site, guideManifest} from '../lib/guide-library.mjs';
import {articlePage,libraryPage} from '../scripts/guide-pages.mjs';
import {tools,guideTool,searchKey,guideValue} from '../public/site/guide-tools.mjs';

const root=new URL('../content/guides/',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path,root),'utf8'));
const editions=readdirSync(root).filter(f=>f.endsWith('.json')).sort().map(read);
const articles=loadGuides(editions);
const index=read('../guide-index.json');
const library=libraryPage(articles,'test');
const graph=html=>JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1])['@graph'];

test('all published guides appear once in discovery data with working internal links',()=>{
  assert.ok(articles.length>=100);
  assert.deepEqual(index,guideManifest(articles));
  for(const [i,a] of articles.entries()){
    assert.equal(index[i].ar.title,a.ar.title);
    assert.equal(index[i].title,a.title);
    assert.equal(index[i].product,a.product);
  }
  assert.equal(new Set(articles.map(a=>a.description)).size,articles.length);
  assert.equal(graph(library).at(-1).mainEntity.numberOfItems,articles.length);
  assert.ok(library.includes('href="'+site+directory+'"'));
  for(const topic of Object.keys(topics))assert.ok(library.includes('id="'+topic+'"'));
  for(const a of articles){
    assert.ok(library.includes('href="'+a.path+'"'));
    const html=articlePage(a,articles,'test');
    assert.equal(html.match(/<h1>/g)?.length,1);
    assert.equal(html.match(/rel="canonical"/g)?.length,1);
    assert.ok(html.includes('rel="canonical" href="'+site+a.path+'"'));
    assert.ok(html.includes('href="/en/products/'+a.product+'"'));
    assert.ok(html.includes('src="'+a.image+'"'));
    const article=graph(html).at(-1);
    assert.equal(article['@type'],'Article');
    assert.equal(article.headline,a.title);
    assert.equal(article.datePublished,a.date);
    assert.ok(article.wordCount>=155);
    assert.equal(new Set(relatedTo(a,articles).map(other=>other.slug)).size,3);
    if(a.slug==='wall-projection-lamp-qatar'){
      for(const pattern of ['palm','moon','skyline'])assert.ok(html.includes('shadow-'+pattern+'.webp'));
    }
    assert.equal(html.match(/type="checkbox"/g).length,3);
    assert.equal(html.includes('Copy template'),!!a.brief);
    if(a.example)assert.deepEqual([...html.matchAll(/type="number"[^>]*value="([^"]+)"/g)].map(m=>Number(m[1])),a.example);
    assert.doesNotMatch(html,/noindex|undefined|\[object Object\]/);
  }
});
test('every topic is a reciprocal, indexable pair with Arabic content and local navigation',()=>{
  const arabic=libraryPage(articles,'test','ar');
  const localLinks=graph(arabic).at(-1).mainEntity.itemListElement;
  assert.equal(localLinks.length,articles.length);
  assert.equal(new Set(articles.map(a=>a.ar.title)).size,articles.length);
  for(const a of [null,...articles]){
    const suffix='/guides'+(a?'/'+a.slug:'');
    for(const lang of ['en','ar']){
      const alt=lang==='en'?'ar':'en',url=site+'/'+lang+suffix;
      const html=a?articlePage(a,articles,'test',lang):lang==='ar'?arabic:library;
      const current=graph(html).at(-1);
      assert.equal(current.url,url);
      assert.equal(current.inLanguage,lang);
      assert.equal((html.match(/rel="canonical"/g)||[]).length,1);
      assert.ok(html.includes('rel="canonical" href="'+url+'"'));
      assert.ok(html.includes('<html lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'"'));
      assert.ok(html.includes('class="switch" href="/'+alt+suffix+'"'));
      assert.doesNotMatch(html,/noindex|undefined|\[object Object\]/);
      for(const l of ['en','ar','x-default']){
        const path=site+'/'+(l==='x-default'?'en':l)+suffix;
        assert.ok(html.includes('rel="alternate" hreflang="'+l+'" href="'+path+'"'));
      }
      if(!a)continue;
      assert.ok(html.includes('href="/'+lang+'/products/'+a.product+'"'));
      assert.ok(html.includes('href="/'+lang+'/contact"'));
      for(const other of relatedTo(a,articles))assert.ok(html.includes('href="/'+lang+'/guides/'+other.slug+'"'));
      assert.equal(current[lang==='ar'?'translationOfWork':'workTranslation'].url,site+'/'+alt+suffix);
      if(lang==='ar'){
        assert.equal(current.headline,a.ar.title);
        assert.equal(current.description,a.ar.description);
        assert.ok(current.wordCount>=95,a.slug);
        assert.ok(localLinks.some(row=>row.url===url&&row.name===a.ar.title));
        assert.equal((html.match(/type="checkbox"/g)||[]).length,3);
        assert.equal(html.includes('نسخ النموذج'),!!a.brief);
        assert.doesNotMatch(html,/Copy template|Your checklist|Read more|Get a quote|Find a guide|Further reading/);
      }
    }
  }
});
test('a supplier’s lower unit price can lose on total spend until fixed fees are covered',()=>{
  const compare=tools.compare.result;
  assert.match(compare([80,42,440,46,0]),/B saves QAR 120\. A costs less from 111/);
  assert.match(compare([110,42,440,46,0]),/equal here/);
  assert.match(compare([111,42,440,46,0]),/A saves QAR 4\./);
  assert.match(compare([80,46,0,42,440],true),/أ هو 120.*111 هدية.*ب أوفر/);
  assert.match(compare([1,20,5,20,10]),/A costs less at every quantity/);
  assert.match(compare([1,20,5,20,5]),/same at every quantity/);
  assert.match(compare([7,20.1,0,20,0.7]),/equal here.*from 8/);
  assert.match(compare([2,1.25,1.4,1.5,0]),/A costs less from 6 gifts/);
  const box=articles.find(a=>a.slug==='gift-box-sizing-3d-prints');
  assert.match(articlePage(box,articles,'test','ar'),/<bdi dir="ltr">95 × 75 × 145<\/bdi>/);
});
test('Arabic and English tools agree on example results, numbers and search work in Arabic',()=>{
  assert.equal(searchKey('إِضَـاءَة ٢٠۲٦'),searchKey('اضاءه 2026'));
  const field=['حجم',0,0];
  assert.equal(guideValue('١٢٫٥',field),12.5);
  assert.equal(guideValue('١٬٢٠٠',field),1200);
  assert.equal(guideValue('۱۲۳',field),123);
  assert.ok(Number.isNaN(guideValue('',field)));
  assert.ok(Number.isNaN(guideValue('٣٫٤',['',0,0,true])));
  const numbers=s=>s.match(/\d+(?:[.,]\d+)*/g);
  for(const a of articles.filter(a=>a.tool)){
    const tool=guideTool(a.tool,'ar');
    const values=a.example??tool.fields.map(f=>f[1]);
    assert.ok(tool.fields.every(f=>/\p{Script=Arabic}/u.test(f[0])));
    assert.deepEqual(numbers(tool.result(values)),numbers(tools[a.tool].result(values)),a.slug);
  }
});
test('guide production rejects duplicate content, malformed slugs and unknown sources',()=>{
  const sample=editions[0].articles[0];
  const check=(changed)=>loadGuides([{...editions[0],articles:[sample,{...sample,...changed}]}]);
  assert.throws(()=>check({}),/URL/);
  assert.throws(()=>check({slug:'../test'}),/URL/);
  assert.throws(()=>check({slug:'different-slug',title:'Other',ref:'unknown'}),/source/);
  assert.throws(()=>check({slug:'different-slug',title:'Other'}),/paragraph/);
  const incomplete=ar=>loadGuides([{...editions[0],articles:[{...sample,ar}]}]);
  assert.throws(()=>incomplete(undefined),/Arabic/);
  assert.throws(()=>incomplete({...sample.ar,sections:sample.sections}),/Arabic/);
  assert.throws(()=>incomplete({...sample.ar,steps:[]}),/Arabic/);
  if(sample.brief)assert.throws(()=>incomplete({...sample.ar,brief:null}),/Arabic/);
});
test('planning examples calculate delivered cost, space, scale and projection correctly',()=>{
  for(const [key,tool] of Object.entries(tools)){
    assert.ok(articles.some(a=>a.tool===key));
    assert.doesNotMatch(tool.result(tool.fields.map(f=>f[1])),/NaN|undefined|Infinity/);
  }
  assert.match(tools.box.result([95,75,145,10]),/115 × 95 × 165/);
  assert.match(tools.layer.result([400,300,102]),/6 packs/);
  assert.match(tools.layer.result([400,300,97]),/12 packs/);
  assert.match(tools.score.result([4,3,5]),/78 out of 100/);
  assert.match(tools.score.result([4,3,6]),/0 to 5/);
  assert.match(tools.cost.result([80,42,440,0]),/3,800/);
  assert.match(tools.budget.result([6000,120,480,4]),/QAR 42 /);
  assert.match(tools.batch.result([16,60,60,60,60]),/16 separate runs · 15/);
  assert.match(tools.cartons.result([20,75,45]),/^4 \+ 3 = 7/);
  assert.match(tools.days.result([300,60,2]),/^5 production days · 7/);
  assert.match(tools.spares.result([180,8,3]),/^191 gifts/);
  assert.match(tools.scale.result([38.1,1.5]),/25.4×/);
  assert.match(tools.clearance.result([40.6,40]),/0.3 mm per side/);
  assert.match(tools.clearance.result([40,40.6]),/Too wide/);
  assert.match(tools.shadow.result([60,80,400]),/300 mm/);
  assert.match(tools.shadow.result([60,80,20]),/beyond/);
});
