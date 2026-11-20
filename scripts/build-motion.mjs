import { build } from 'vite';
import { fileURLToPath } from 'node:url';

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
