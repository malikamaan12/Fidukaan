import test from 'node:test';
import assert from 'node:assert/strict';
import { designTriangles, inspectTriangles, binarySTL, preparePrintVertices } from '../experience/print-geometry.js';
import { readPrintFile } from '../experience/print-import.js';
import { defaultShape, validShape, restorePrintShape, printRows, normalizePrintPlan } from '../lib/print-plan.js';
import { printFace, reliefPlanes } from '../lib/print-faces.js';
import { faceLayout } from '../lib/print-logo.js';
import { intakeDesign, savedBrief } from '../lib/service-quotes.js';

const base=defaultShape('keytag');
const trapezoid={width:2,height:1,polygons:[[[[-1,-.5],[1,-.5],[-.4,.5],[-1,.5]]]]};
const letters={width:2,height:1,polygons:[[[[-1,-.5],[1,-.5],[1,.5],[-1,.5]],[[-.3,-.2],[-.3,.2],[.3,.2],[.3,-.2]]]]};
const art={name:'شعار.png',pw:10,ph:5,size:52,x:15,y:24,style:'raised',depth:1.4,mask:btoa('1234567')};
const back={text:'نور',relief:1.2,lettering:'engraved',logo:{...art,name:'reverse.svg',size:64,x:71,y:83,depth:1.7}};
const health=m=>[m.boundary,m.nonManifold,m.winding,m.degenerate];
function hasVertex(v,x,y,z){
  for(let i=0;i<v.length;i+=3)if(Math.hypot(v[i]-x,v[i+1]-y,v[i+2]-z)<1e-4)return true;
  return false;
}
test('both real faces share one closed shell and their distinct outlines face the reader',async()=>{
  for(const frontStyle of ['raised','engraved'])for(const backStyle of ['raised','engraved']){
    const shape={...base,wall:5,text:'A',lettering:frontStyle,relief:1.1,logo:{...art,style:frontStyle},back:{...back,lettering:backStyle,logo:{...back.logo,style:backStyle}}};
    const v=designTriangles(shape,letters,trapezoid,{text:letters,logo:trapezoid}),m=inspectTriangles(v);
    assert.deepEqual(health(m),[0,0,0,0]);assert.ok(m.volume>0);
    const lift=backStyle==='raised'?1.7:0,top=lift+shape.wall;
    assert.ok(Math.abs(m.size[2]-(top+(frontStyle==='raised'?1.4:0)))<1e-5);
    assert.deepEqual(preparePrintVertices(v,'z',1),v);
    for(const side of ['front','back']){
      const isBack=side==='back',face=printFace(shape,side),a=faceLayout(face,letters).logo;
      const sign=isBack?-1:1,z=(isBack?lift:top)+sign*(face.logo.style==='raised'?1:-1)*face.logo.depth;
      for(const [x,y] of trapezoid.polygons[0][0]){
        assert.ok(hasVertex(v,a.x+x*a.width/2,sign*(a.y+y*a.height),z));
      }
      // The wide end of the trapezoid has a known handedness and is distinct after the physical flip.
      assert.ok(!hasVertex(v,a.x+a.width/2,sign*(a.y+a.height/2),z));
    }
    const imported=await readPrintFile('tag.stl',binarySTL(v));assert.deepEqual(imported.mesh,m);
    assert.deepEqual(health(inspectTriangles(preparePrintVertices(v,'y',.8))),[0,0,0,0]);
  }
});
test('deep opposing cuts can be offset or nested inside empty logo counters',()=>{
  const stamp={...art,x:50,y:50,depth:2,style:'engraved'};
  const shape={...base,wall:3,logo:stamp,back:{text:'',relief:1,lettering:'engraved',logo:{...stamp}}};
  assert.throws(()=>designTriangles(shape,null,trapezoid,{logo:trapezoid}),/opposingCuts/);
  assert.throws(()=>designTriangles({...shape,wall:4},null,trapezoid,{logo:trapezoid}),/opposingCuts/);
  for(const testShape of [
    {...shape,wall:4.1},
    {...shape,logo:{...stamp,size:10,x:0},back:{...shape.back,logo:{...stamp,size:10,x:100}}}
  ])assert.deepEqual(health(inspectTriangles(designTriangles(testShape,null,trapezoid,{logo:trapezoid}))),[0,0,0,0]);
  const nested={...shape,logo:{...stamp,size:85},back:{...shape.back,logo:{...stamp,size:10}}};
  assert.deepEqual(health(inspectTriangles(designTriangles(nested,null,letters,{logo:trapezoid}))),[0,0,0,0]);
});
test('legacy front-only data and independent back drafts survive restoration and quoting',()=>{
  const shape={...base,text:'Dukaan',logo:art,back},restored=restorePrintShape(shape),metadata=validShape(shape);
  assert.deepEqual(restored,shape);assert.ok(!('back' in validShape(base)));
  assert.equal(printFace({...base,logo:art},'back').logo,undefined);
  assert.equal(reliefPlanes({...base,logo:art},'back').logo,null);
  assert.equal(restorePrintShape({...shape,back:{...back,logo:{...back.logo,mask:'broken'}}}).logo.mask,art.mask);
  assert.ok(!JSON.stringify(metadata).includes('mask'));
  for(const kind of ['organiser','nameplate'])assert.equal(validShape({...defaultShape(kind),back}),null);
  for(const patch of [{text:7},{relief:3},{lettering:'polished'},{logo:{...art,x:-2}}])assert.equal(validShape({...base,back:{...back,...patch}}),null);
  const mesh=inspectTriangles(designTriangles(shape,letters,trapezoid,{text:letters,logo:trapezoid}));
  const plan={shape,mesh,units:'mm',scale:80,support:'auto',axis:'x',infill:15,layer:.2};
  const scope={item:'custom',quantity:2,material:'pla',finish:'raw',previewColour:'sage',printPlan:plan};
  const filename='dukaan-keytag.stl',saved=intakeDesign('3d-printing',{kind:'print',serviceCode:'3d-printing',quoteScope:scope},'ar','',filename).design;
  const brief=savedBrief('3d-printing',JSON.stringify(saved),filename);
  assert.deepEqual(brief.scope.printPlan.shape,metadata);assert.deepEqual(normalizePrintPlan(plan,'pla',filename).shape,metadata);
  for(const locale of ['en','ar']){
    const ar=locale==='ar',rows=new Map(printRows(brief.scope.printPlan,'pla',locale));
    assert.equal(rows.get(ar?'الوجه الأمامي · ملف الشعار':'Front · Logo artwork'),art.name);
    assert.equal(rows.get(ar?'الوجه الخلفي · ملف الشعار':'Back · Logo artwork'),back.logo.name);
    assert.ok(rows.get(ar?'الوجه الخلفي · النص':'Back · Lettering').includes('نور'));
    assert.ok(rows.get(ar?'الوجه الخلفي · النص':'Back · Lettering').includes(ar?'٠٫٩٦':'0.96'));
  }
});

test('either face may contain just text, just a logo, or stay plain',()=>{
  const bare=inspectTriangles(designTriangles(base));
  for(const type of ['text','logo']){
    const backOnly={text:'',relief:1,lettering:'raised'};
    if(type==='text')backOnly.text='نور';else backOnly.logo=art;
    const s={...base,back:backOnly};
    const v=designTriangles(s,null,null,type==='text'?{text:letters}:{logo:trapezoid});
    const mesh=inspectTriangles(v);assert.deepEqual(health(mesh),[0,0,0,0]);
    assert.ok(mesh.volume>bare.volume);
    const plan={mesh,shape:s,units:'mm',scale:100,axis:'z',layer:.2,infill:15,support:'auto'};
    const rows=new Map(printRows(plan,'pla','en'));
    assert.equal(rows.get('Front · Design'),'Plain');
    assert.ok(rows.has(type==='text'?'Back · Lettering':'Back · Logo artwork'));
    assert.ok(!rows.has(type==='text'?'Back · Logo artwork':'Back · Lettering'));
  }
  const split={...base,text:'Front',back:{text:'',lettering:'engraved',relief:1,logo:{...art,style:'engraved'}}};
  assert.deepEqual(health(inspectTriangles(designTriangles(split,letters,null,{logo:trapezoid}))),[0,0,0,0]);
});
