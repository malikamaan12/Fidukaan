import { build } from 'vite';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const fromRoot = path => fileURLToPath(new URL('../' + path, import.meta.url));
const visionPackage='node_modules/@mediapipe/tasks-vision/';
const visionVersion=JSON.parse(readFileSync(fromRoot(visionPackage+'package.json'),'utf8')).version;
const visionDir='interactive/pose-'+visionVersion;
await build({
  configFile: false,
  publicDir: false,
  base: './',
  define: {__POSE_ASSET_DIR__:JSON.stringify(visionDir)},
  build: {
    target: 'es2020',
    outDir: fromRoot('public/site/interactive'),
    emptyOutDir: true,
    rolldownOptions: {
      preserveEntrySignatures: 'strict',
      input: {
        'approval-qr': fromRoot('experience/approval-qr.js'),
        'approval-viewer': fromRoot('experience/approval-viewer.js'),
        studio: fromRoot('experience/studio.js'),
        'uv-output': fromRoot('experience/uv-output.js'),
        viewer: fromRoot('experience/viewer.js'),
        'print-object': fromRoot('experience/print-object.js'),
        gift: fromRoot('experience/gift-studio.js'),
        'gift-packing': fromRoot('experience/gift-packing-stage.js'),
        jewellery: fromRoot('experience/jewellery-studio.js'),
        camera: fromRoot('experience/necklace-camera.js')
      },
      output: { entryFileNames: '[name].js', chunkFileNames: '[name]-[hash].js' }
    }
  }
});
await build({
  configFile:false, publicDir:false,
  build:{
    target:'es2020', outDir:fromRoot('public/site/interactive'), emptyOutDir:false,
    lib:{entry:fromRoot('lib/service-quotes.js'),name:'ServiceQuotes',formats:['iife'],fileName:()=>'service-quotes.js'}
  }
});
// The camera loads one matching JS/WASM pair according to the phone's SIMD support.
mkdirSync(fromRoot('public/site/'+visionDir),{recursive:true});
for (const variant of ['vision_wasm_internal','vision_wasm_nosimd_internal']) {
  for (const extension of ['js','wasm']) {
    const file=variant+'.'+extension;
    copyFileSync(fromRoot(visionPackage+'wasm/'+file),fromRoot('public/site/'+visionDir+'/'+file));
  }
}

// The classic router and the lazy editor modules must come from the same release.
// Keep the human-readable entry paths and revalidate only assets whose bytes changed.
const site = new URL('../public/site/', import.meta.url);
function withRevision(file,base=site) {
  const digest = createHash('sha256').update(readFileSync(new URL(file,base))).digest('hex').slice(0,14);
  return file+'?v='+digest;
}
const imports = Object.fromEntries(['approval-qr','approval-viewer','gift','jewellery','viewer','camera','uv-output','gift-packing','print-object'].map(name => {
  const file='./interactive/'+name+'.js';
  return [file,withRevision(file)];
}));
for (const page of ['index.html','quote.html','print-status.html','approvals.html','../dashboard.html']) {
  const entry = new URL(page,site), html = readFileSync(entry,'utf8');
  const versioned = html.replace(/((?:src|href)=")([\w./-]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"/g,
    (_,prefix,file) => prefix+withRevision(file,entry)+'"')
    .replace(/(<script type="importmap" id="studio-entries">)[\s\S]*?(<\/script>)/,
      (_,start,end) => start+JSON.stringify({imports:page==='approvals.html'?{'./approval-messages.js':withRevision('./approval-messages.js'),...imports}:imports})+end);
  if (versioned !== html) writeFileSync(entry,versioned);
}
await import('./build-guides.mjs');
