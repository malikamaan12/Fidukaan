import { readdirSync, readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadGuides, guideLanguages, guideManifest } from '../lib/guide-library.mjs';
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
const manifest=guideManifest(guides).map(row=>JSON.stringify(row));
for(const lang of guideLanguages){
  const destination=new URL(lang+'/',output);
  mkdirSync(destination,{recursive:true});
  writeFileSync(new URL('index.txt',destination),libraryPage(guides,version,lang));
  for(const guide of guides) {
    if(!existsSync(new URL(guide.image.slice('/site/'.length),site)))throw Error('Missing catalogue image for '+guide.slug);
    writeFileSync(new URL(guide.slug+'.txt',destination),articlePage(guide,guides,version,lang));
  }
}
writeFileSync(new URL('../guide-index.json',source),'[\n'+manifest.join(',\n')+'\n]\n');
console.log('Bilingual guide pairs in build',guides.length);
