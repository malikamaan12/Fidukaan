import {readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadGuides, topics, directory, relatedTo, site} from '../lib/guide-library.mjs';
import {articlePage,libraryPage} from '../scripts/guide-pages.mjs';
import {tools} from '../public/site/guide-tools.mjs';

const root=new URL('../content/guides/',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path,root),'utf8'));
const editions=readdirSync(root).filter(f=>f.endsWith('.json')).sort().map(read);
const articles=loadGuides(editions);
const index=read('../guide-index.json');
const library=libraryPage(articles,'test');
const graph=html=>JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1])['@graph'];

test('all published guides appear once in discovery data with working internal links',()=>{
  assert.ok(articles.length>=100);
  assert.deepEqual(index,articles.map(({slug,title,image,date})=>({slug,title,image,date})));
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
test('guide production rejects duplicate content, malformed slugs and unknown sources',()=>{
  const sample=editions[0].articles[0];
  const check=(changed)=>loadGuides([{...editions[0],articles:[sample,{...sample,...changed}]}]);
  assert.throws(()=>check({}),/URL/);
  assert.throws(()=>check({slug:'../test'}),/URL/);
  assert.throws(()=>check({slug:'different-slug',title:'Other',ref:'unknown'}),/source/);
  assert.throws(()=>check({slug:'different-slug',title:'Other'}),/paragraph/);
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
