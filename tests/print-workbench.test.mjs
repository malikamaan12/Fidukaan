import test from 'node:test';
import assert from 'node:assert/strict';
import { planPlate, platePositions, inspectBases, compareBases, fitScale } from '../lib/print-layout.js';
import { designTriangles, inspectTriangles, preparePrintVertices } from '../experience/print-geometry.js';
import { defaultShape, validShape, normalizePrintPlan, printMetrics, printRows } from '../lib/print-plan.js';
import { plateSTL, platePreview } from '../experience/print-plate.js';
import { makePrintProject, readPrintProject } from '../experience/print-project.js';
import { readPrintFile } from '../experience/print-import.js';
const bed=[220,220,250], shape=defaultShape('keytag'), raw=designTriangles(shape), mesh=inspectTriangles(raw);
const settings={item:'prototype',material:'pla',finish:'raw',colour:'sage',units:'mm',axis:'z',layer:.2,infill:15,support:'auto',scale:100,plateGap:4,quantity:99,designNote:'تجربة'};

test('straight and turned rows maintain spacing and bed limits, including partial and very large orders',()=>{
  for(const [w,d,gap,q] of [[65,30,2,100000],[61,28,4,30],[72,52,10,11],[110,110,2,5],[220,220,6,2],[1,1,4,100000]]){
    const layout=planPlate([w,d,8],bed,q,gap);
    assert.equal(layout.capacity*(layout.builds-1)+layout.last,q);
    for(const last of [false,true]){
      const places=platePositions(layout,last),rects=places.map(p=>({...p,w:p.turn?d:w,h:p.turn?w:d}));
      assert.equal(places.length,last?layout.last:layout.first);
      for(let i=0;i<rects.length;i++){
        const a=rects[i];assert.ok(a.x-a.w/2>=-.0001&&a.y-a.h/2>=-.0001&&a.x+a.w/2<=220.0001&&a.y+a.h/2<=220.0001);
        // Neighbour separation is exhaustive for ordinary orders.
        if(rects.length<100)for(const b of rects.slice(i+1)) assert.ok(Math.abs(a.x-b.x)+1e-5>=(a.w+b.w)/2+gap || Math.abs(a.y-b.y)+1e-5>=(a.h+b.h)/2+gap);
      }
    }
  }
  assert.equal(planPlate([10,10,260],bed,2),null);assert.equal(planPlate([10,10,20],bed,0),null);
});
test('exported plates contain real closed, correctly oriented geometry for every represented copy',async()=>{
  const dims=mesh.size, layout=planPlate(dims,bed,49,4),points=preparePrintVertices(raw,'z',1);
  for(const last of [false,true]){
    const copies=last?layout.last:layout.first;
    const file=await plateSTL(points,layout,last).arrayBuffer(),data=await readPrintFile('build.stl',file);
    const preview=platePreview(points,layout,last);
    for(let i=0;i<preview.length;i+=3){
      assert.ok(Math.abs(data.vertices[i]-bed[0]/2-preview[i])<.00003);
      assert.ok(Math.abs(data.vertices[i+1]-bed[1]/2-preview[i+1])<.00003);
      assert.equal(preview[i+2],data.vertices[i+2]);
    }
    assert.equal(data.mesh.triangles,mesh.triangles*copies);assert.equal(data.mesh.boundary,0);assert.equal(data.mesh.winding,0);
    assert.ok(Math.abs(data.mesh.volume/(mesh.volume*copies)-1)<1e-5);
    for(let i=0;i<data.vertices.length;i+=3)assert.ok(data.vertices[i]>=-1e-4&&data.vertices[i]<=220.0001&&data.vertices[i+1]>=-1e-4&&data.vertices[i+1]<=220.0001&&data.vertices[i+2]>=-1e-4);
  }
  assert.throws(()=>plateSTL(points,{first:1000000},false),/plateLimit/);
});
test('orientation uses real downward surfaces, ignores the build face and handles reversed winding',()=>{
  const organiser=designTriangles(defaultShape('organiser')), info=inspectTriangles(organiser), bases=inspectBases(organiser,info);
  assert.ok(bases.z.contact>0);assert.ok(bases.flip.downward>bases.z.downward);
  assert.equal(compareBases(info,1,bed,bases).suggested,'z');
  const reverse=organiser.slice();
  for(let i=0;i<reverse.length;i+=9)for(let j=0;j<3;j++)[reverse[i+3+j],reverse[i+6+j]]=[reverse[i+6+j],reverse[i+3+j]];
  const other=inspectBases(reverse,inspectTriangles(reverse));
  for(const axis of Object.keys(bases))assert.ok(Math.abs(other[axis].downward-bases[axis].downward)<1e-6);
  assert.equal(inspectBases(raw,{...mesh,boundary:1}),null);
  assert.equal(fitScale([1,1,1],1000,'z',bed),22);
  assert.equal(fitScale([100000,1,1],1,'z',bed),null);
});
test('editable projects restore both artwork faces, print settings and the original uploaded bytes',async()=>{
  const custom={...shape,text:'دكان',back:{text:'Doha',relief:1,lettering:'engraved'}};
  const opened=await readPrintProject(makePrintProject({mode:'design',shape:custom,side:'back',settings}));
  assert.deepEqual(opened,{mode:'design',shape:validShape(custom),side:'back',settings});
  const file=new File([new Uint8Array([0,1,23,255,13])],'قطعة.glb');
  const saved=makePrintProject({mode:'upload',file,settings:{...settings,units:'m'}});
  const restored=await readPrintProject(saved);assert.equal(restored.file.name,file.name);assert.equal(restored.settings.units,'m');
  assert.deepEqual(await restored.file.arrayBuffer(),await file.arrayBuffer());
  await assert.rejects(readPrintProject(new Blob(['unrecognised file'])));
  assert.throws(()=>makePrintProject({mode:'upload',file,settings}));
});
test('quotes retain validated batch options and derive localized order figures while historic quotes still read',()=>{
  const old={units:'mm',scale:100,axis:'z',layer:.2,infill:15,support:'auto',mesh,shape};
  assert.ok(normalizePrintPlan(old,'pla','dukaan-keytag.stl'));
  assert.equal(normalizePrintPlan({...old,plateGap:100},'pla','dukaan-keytag.stl'),null);
  const plan=normalizePrintPlan({...old,plateGap:6},'pla','dukaan-keytag.stl');
  for(const locale of ['en','ar'])assert.equal(printRows(plan,'pla',locale,40).length,printRows(old,'pla',locale,40).length+2);
});

test('a rectangular resin plate preserves full size by turning the part and its STL together',()=>{
  const resin=[130,82,160], plaque=designTriangles(defaultShape('nameplate'));
  const sideways=preparePrintVertices(plaque,'z',1,true), inspected=inspectTriangles(sideways);
  const source={mesh:inspected,units:'mm',scale:100,axis:'z',layer:.05,infill:100,support:'auto'};
  assert.equal(printMetrics(source,'resin').fits,false);
  const m=printMetrics({...source,plateGap:4},'resin');
  assert.ok(m.fits&&m.turned);assert.deepEqual(m.dims,[108,36,5]);
  assert.deepEqual(inspectTriangles(preparePrintVertices(sideways,'z',1,m.turned)).size,m.dims);
  assert.equal(fitScale(inspected.size,1,'z',resin),120.37);
  const layout=planPlate(inspected.size,resin,3);assert.equal(layout.capacity,2);
  assert.ok(platePositions(layout).every(copy=>copy.turn));
  assert.ok(compareBases(inspected,1,resin,null).candidates.find(c=>c.axis==='z').fits);
});
