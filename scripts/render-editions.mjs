// Render from the same geometry used by the customer viewer. See studio.md.
import {spawnSync} from 'node:child_process';
import {mkdirSync,copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {editions} from '../lib/print-editions.js';

const sku=process.argv[2],id=editions.indexOf(sku),sample=process.argv.includes('--sample');
if(id<0)throw Error('Expected a print SKU');
const run=(program,args,plus={})=>{
  const task=spawnSync(program,args,{stdio:'inherit',env:{...process.env,...plus}});
  if(task.error)throw task.error;
  if(task.status!==0)throw Error(program+' exited with '+task.status);
};
run(process.execPath,['scripts/export-editions.mjs',String(id)]);
run(process.env.PYTHON||'python',['scripts/studio-film.py',String(id)],{PROOF:sample?'1':'0'});
if(sample){
  mkdirSync('outputs/turn',{recursive:true});
  for(const suffix of ['','-angle','-back']){
    const file=sku+suffix+'.webp';
    copyFileSync('outputs/meshes/'+file,'outputs/turn/'+file);
  }
}else{
  const home=resolve('outputs/blender-home');
  run(process.env.BLENDER||'blender',['--background','--factory-startup','-t','5','--python-exit-code','3','--python','scripts/studio-stills.py','--',String(id)],{
    BLENDER_USER_RESOURCES:home,BLENDER_USER_CONFIG:resolve(home,'config'),
    BLENDER_USER_SCRIPTS:resolve(home,'scripts'),BLENDER_USER_EXTENSIONS:resolve(home,'extensions')
  });
}
