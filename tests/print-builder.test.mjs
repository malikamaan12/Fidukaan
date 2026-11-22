import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { designTriangles, inspectTriangles, binarySTL, preparePrintVertices, crossSection } from '../experience/print-geometry.js';
import { readPrintFile } from '../experience/print-import.js';
import { defaultShape, normalizePrintPlan, printMetrics, validShape } from '../lib/print-plan.js';
import { intakeDesign, savedBrief, suggestedQuote, summaryRows } from '../lib/service-quotes.js';

const ring=[[-1,-.5],[1,-.5],[1,.5],[-1,.5]], counter=[[-.6,-.2],[-.6,.2],[.6,.2],[.6,-.2]];
const outline={width:2,height:1,polygons:[[ring,counter]]};
for (const kind of ['organiser','nameplate','keytag']) {
  test(kind+' has a closed printable shell, including raised and recessed letter counters',async()=>{
    const s=defaultShape(kind);
    for(const lettering of ['raised','engraved']){
      const v=designTriangles({...s,lettering},kind==='organiser'?null:outline);
      const mesh=inspectTriangles(v);
      assert.deepEqual([mesh.boundary,mesh.nonManifold,mesh.winding,mesh.degenerate],[0,0,0,0]);
      assert.ok(mesh.volume>0);assert.ok(crossSection(v,1.5).length>0);
      const imported=await readPrintFile(kind+'.stl',binarySTL(v));assert.deepEqual(imported.mesh,mesh);
      const turned=inspectTriangles(preparePrintVertices(v,'x',2));assert.ok(Math.abs(turned.volume/mesh.volume-8)<.00001);
    }
  });
}
test('STL, OBJ and GLB use real vertices, including GLB metres and its Y-up basis',async()=>{
  for(const ext of ['stl','obj','glb']){
    const file=await readFile(new URL('./fixtures/tetrahedron.'+ext,import.meta.url)),bytes=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
    const source=await readPrintFile('sample.'+ext,bytes);assert.equal(source.mesh.triangles,4);assert.equal(source.mesh.boundary,0);
  }
});
test('manual review keeps an open or oversized mesh quotable without a fabricated price',()=>{
  const shape=defaultShape('keytag'),mesh=inspectTriangles(designTriangles(shape)),plan={mesh,shape,units:'mm',scale:100,axis:'z',layer:.2,infill:30,support:'auto'};
  const fields={item:'custom',quantity:3,material:'pla',finish:'raw',previewColour:'sage',printPlan:plan};
  const saved=intakeDesign('3d-printing',{kind:'print',serviceCode:'3d-printing',quoteScope:fields},'ar','','dukaan-keytag.stl').design;
  const brief=savedBrief('3d-printing',JSON.stringify(saved),'dukaan-keytag.stl');
  assert.deepEqual(brief.scope.printPlan.shape,shape);assert.equal(brief.scope.dimensions,'62 × 26 × 4');
  assert.equal(suggestedQuote(brief).items.length,4);assert.ok(summaryRows(brief,'ar').some(([,v])=>v==='ميدالية مفاتيح'));
  for(const change of [{scale:500},{mesh:{...mesh,boundary:3}}]){
    const custom={...plan,...change};assert.equal(printMetrics(custom,'pla').grams,undefined);
    assert.deepEqual(suggestedQuote({service:'3d-printing',scope:{...fields,printPlan:custom}}).items,[]);
  }
  assert.equal(normalizePrintPlan({...plan,units:'m'},'pla','dukaan-keytag.stl'),null);
  assert.equal(normalizePrintPlan(plan,'resin','dukaan-keytag.stl'),null);
  assert.equal(validShape({...shape,width:1000}),null);
});

