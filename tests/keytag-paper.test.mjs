import test from 'node:test';
import assert from 'node:assert/strict';
import { makeKeytagProof } from '../experience/keytag-paper.js';
import { paperSheets,overlap } from '../experience/keytag-paper-layout.js';
import { defaultShape } from '../lib/print-plan.js';
import { PDFDocument } from 'pdf-lib';

test('the downloaded proof has physical A4 dimensions and requests actual-size single-sided printing',async()=>{
  const shape={...defaultShape('keytag'),qr:{url:'https://example.com/',x:80,y:50,size:95}};
  const data=await makeKeytagProof(shape,{},{colour:'ivory',scale:87.5,locale:'en'});
  const doc=await PDFDocument.load(data),p=doc.getPages()[0],mm=25.4/72;
  assert.equal(doc.getPageCount(),1);
  assert.ok(Math.abs(p.getWidth()*mm-210)<1e-6&&Math.abs(p.getHeight()*mm-297)<1e-6);
  const settings=doc.catalog.getOrCreateViewerPreferences();
  assert.equal(settings.getPrintScaling(),'None');assert.equal(settings.getDuplex(),'Simplex');
  assert.equal(doc.getTitle(),'Key tag print proof');
});

test('A4 sheets cover every supported size and keep each entire QR with its quiet zone on one sheet',()=>{
  for(const width of [35,60,95])for(const depth of [18,34,42])for(const scale of [.01,.9,1,1.7,2.8,4.3,5]){
    const w=width*scale,h=depth*scale,size=Math.min(width-22,depth-8)*scale;
    for(const pos of [0,.28,.61,1]){
      const faces=['front','back'].map((side,i)=>({side,lines:Array(8).fill('wrapped URL'),
        box:{left:(w-size)*(i?1-pos:pos),top:(h-size)*(i?pos:1-pos),size}}));
      const sheets=paperSheets(w,h,faces);
      for(const f of faces){
        const parts=sheets.flatMap(p=>p.sections).filter(x=>x.side===f.side);
        assert.ok(parts.length);
        if(!parts[0].tile){assert.ok(w<=parts[0].frame.w&&h<=parts[0].frame.h);continue;}
        const visible=(x,y,s=0)=>parts.some(({frame,tile})=>x>=tile.x-1e-7&&y>=tile.y-1e-7&&x+s<=tile.x+frame.w+1e-7&&y+s<=tile.y+frame.h+1e-7);
        assert.ok(visible(f.box.left,f.box.top,size),'whole code');
        for(const x of [0,w/5,w/2,w])for(const y of [0,h/2,h])assert.ok(visible(x,y));
        for(let i=1;i<parts.length;i++){
          const a=parts[i-1],b=parts[i];if(a.tile.row===b.tile.row)assert.ok(Math.abs(a.tile.x+a.frame.w-b.tile.x-overlap)<1e-6);
        }
      }
    }
  }
});

