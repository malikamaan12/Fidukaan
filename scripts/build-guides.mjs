import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadGuides } from '../lib/guide-library.mjs';
import { articlePage, libraryPage } from './guide-pages.mjs';

const source = new URL('../content/guides/', import.meta.url);
const site = new URL('../public/site/', import.meta.url);
const output = new URL('interactive/guides/', site);
const editions = readdirSync(source).filter(name=>name.endsWith('.json')).sort()
  .map(name=>JSON.parse(readFileSync(new URL(name,source),'utf8')));
const guides=loadGuides(editions);
const hash=createHash('sha256');
for (const file of ['guides.css','guides.mjs','guide-tools.mjs']) hash.update(readFileSync(new URL(file,site)));
const version=hash.digest('hex').slice(0,12);

// Store pre-rendered articles with the other build assets. The Worker only
// needs the small directory for URL validation, the sitemap and llms.txt.
mkdirSync(output,{recursive:true});
const manifest=guides.map(({slug,title,date,image})=>JSON.stringify({slug,title,date,image}));
writeFileSync(new URL('../guide-index.json',source),'[\n'+manifest.join(',\n')+'\n]\n');
writeFileSync(new URL('index.txt',output),libraryPage(guides,version));
for(const guide of guides)writeFileSync(new URL(guide.slug+'.txt',output),articlePage(guide,guides,version));
console.log('Published guide files in build',guides.length);
