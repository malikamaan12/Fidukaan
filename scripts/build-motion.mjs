import { build } from 'vite';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const fromRoot = path => fileURLToPath(new URL('../' + path, import.meta.url));
await build({
  configFile: false,
  publicDir: false,
  base: './',
  build: {
    target: 'es2020',
    outDir: fromRoot('public/site/interactive'),
    emptyOutDir: true,
    rolldownOptions: {
      preserveEntrySignatures: 'strict',
      input: {
        studio: fromRoot('experience/studio.js'),
        viewer: fromRoot('experience/viewer.js'),
        gift: fromRoot('experience/gift-studio.js'),
        jewellery: fromRoot('experience/jewellery-studio.js')
      },
      output: { entryFileNames: '[name].js', chunkFileNames: '[name]-[hash].js' }
    }
  }
});

// The classic router and the lazy editor modules must come from the same release.
// Keep the human-readable entry paths and revalidate only assets whose bytes changed.
const site = new URL('../public/site/', import.meta.url);
function withRevision(file) {
  const digest = createHash('sha256').update(readFileSync(new URL(file,site))).digest('hex').slice(0,14);
  return file+'?v='+digest;
}
const imports = Object.fromEntries(['gift','jewellery','viewer'].map(name => {
  const file='./interactive/'+name+'.js';
  return [file,withRevision(file)];
}));
const entry = new URL('index.html',site), html = readFileSync(entry,'utf8');
const versioned = html.replace(/((?:src|href)=")([\w./-]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"/g,
  (_,prefix,file) => prefix+withRevision(file)+'"')
  .replace(/(<script type="importmap" id="studio-entries">)[\s\S]*?(<\/script>)/,
    (_,start,end) => start+JSON.stringify({imports})+end);
if (versioned !== html) writeFileSync(entry,versioned);
