import test from 'node:test';
import assert from 'node:assert/strict';
import { silhouette, logoProfile } from '../experience/print-logo-art.js';
import { designTriangles, inspectTriangles, binarySTL, crossSection } from '../experience/print-geometry.js';
import { readPrintFile } from '../experience/print-import.js';
import { faceLayout, hasEditableLogo, logoSpecification } from '../lib/print-logo.js';
import { defaultShape, validShape, restorePrintShape, printRows } from '../lib/print-plan.js';
import { intakeDesign, savedBrief } from '../lib/service-quotes.js';

const paint=(w,h,ink,foreground,background)=>{
  const data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(ink(x,y)?foreground:background,4*(y*w+x));
  return silhouette(data,w,h);
};
const dark=[30,66,81,255],light=[246,245,239,255],clear=[0,0,0,0];
function mark(x,y){
  const d=Math.hypot(x-18,y-24);
  return (d<=14&&d>8)||d<3||(x>=40&&x<=45&&y>=5&&y<=38)||(x>=46&&x<=55&&y>=32&&y<=38);
}
const pixels=paint(64,48,mark,dark,clear);
const logo={name:'شعار-studio.png',...pixels,size:58,x:17,y:62,depth:1.4,style:'raised'};
const graphic=logoProfile(logo);
const lettering={width:2,height:1,polygons:[[[[-1,-.5],[1,-.5],[1,.5],[-1,.5]],[[-.5,-.2],[-.5,.2],[.5,.2],[.5,-.2]]]]};
const meshHealth=m=>[m.boundary,m.nonManifold,m.winding,m.degenerate];

test('transparent, light and dark art preserve cropped islands and counters',()=>{
  assert.deepEqual(pixels,paint(64,48,mark,dark,light));
  assert.deepEqual(pixels,paint(64,48,mark,light,dark));
  assert.deepEqual(pixels,paint(64,48,mark,light,clear));
  assert.ok(pixels.pw<64&&pixels.ph<48);assert.equal(graphic.polygons.length,3);
  assert.equal(graphic.polygons.reduce((n,region)=>n+region.length-1,0),1);
  assert.throws(()=>paint(64,48,()=>false,dark,light),/logoEmpty/);
  const dots=paint(100,100,(x,y)=>x%5===2&&y%5===2,dark,clear);
  assert.throws(()=>logoProfile({...logo,...dots}),/logoDetail/);
});
test('shape metadata is small and reload only restores a valid local bitmap',()=>{
  const shape={...defaultShape('keytag'),logo};
  const {mask,...metadata}=logo;
  assert.deepEqual(logoSpecification(logo),metadata);
  assert.ok(hasEditableLogo(logo));assert.ok(!hasEditableLogo({...logo,mask:'AAAA'}));
  assert.deepEqual(validShape(shape).logo,metadata);assert.deepEqual(restorePrintShape(shape).logo,logo);
  assert.ok(!restorePrintShape({...shape,logo:metadata}).logo);
  assert.deepEqual(restorePrintShape(defaultShape('keytag')),defaultShape('keytag'));
  for(const update of [{size:0},{depth:3},{pw:500},{x:101},{style:'painted'},{name:'a/b.svg'}])assert.equal(validShape({...shape,logo:{...logo,...update}}),null);
  assert.equal(validShape({...defaultShape('organiser'),logo}),null);
});
for(const kind of ['nameplate','keytag']){
  test(kind+' keeps text and ring clear across the full placement range',()=>{
    for(const size of [10,55,85])for(const x of [0,50,100])for(const y of [0,50,100]){
      const s={...defaultShape(kind),logo:{...logo,size,x,y}},layout=faceLayout(s,lettering);
      const a=layout.logo,b=layout.text,face=layout.face;
      assert.ok(a.x-a.width/2>=face.left-1e-8&&a.x+a.width/2<=face.right+1e-8);
      assert.ok(a.y-a.height/2>=face.bottom-1e-8&&a.y+a.height/2<=face.top+1e-8);
      assert.ok(Math.abs(a.x-b.x)>(a.width+lettering.width*b.scale)/2||Math.abs(a.y-b.y)>(a.height+lettering.height*b.scale)/2);
      if(kind==='keytag')assert.ok(a.x-a.width/2>-s.width/2+4+s.hole);
    }
  });
  test(kind+' generates real relief, closed cavities and round-trips through STL',async()=>{
    const shape=defaultShape(kind),plate=inspectTriangles(designTriangles(shape));let raisedVolume,cutVolume;
    for(const style of ['raised','engraved']){
      for(const [x,y,size] of [[0,100,10],[43,37,55],[100,0,85]]){
        const s={...shape,logo:{...logo,x,y,size,style}};
        const vertices=designTriangles(s,null,graphic),mesh=inspectTriangles(vertices);
        assert.deepEqual(meshHealth(mesh),[0,0,0,0],JSON.stringify({kind,style,x,y,size,mesh}));
        const sign=style==='raised'?1:-1;
        assert.ok(sign*(mesh.volume-plate.volume)>0);
        assert.ok(Math.abs(mesh.size[2]-(shape.wall+(sign>0?logo.depth:0)))<1e-5);
        const cut=crossSection(vertices,shape.wall+sign*logo.depth/2);
        assert.ok(cut.length>crossSection(vertices,shape.wall+logo.depth+.01).length);
        const reimported=await readPrintFile('mark.stl',binarySTL(vertices));
        assert.deepEqual(reimported.mesh,mesh);
        if(size===55){if(sign>0)raisedVolume=mesh.volume;else cutVolume=mesh.volume;}
        const mixed=designTriangles({...s,text:'O',lettering:sign>0?'engraved':'raised'},lettering,graphic);
        assert.deepEqual(meshHealth(inspectTriangles(mixed)),[0,0,0,0]);
      }
    }
    assert.ok(Math.abs(raisedVolume+cutVolume-2*plate.volume)<.005);
  });
}
test('English and Arabic quotes record the scaled artwork, position and relief with the print file',()=>{
  const shape={...defaultShape('keytag'),logo};
  const mesh=inspectTriangles(designTriangles(shape,null,graphic));
  const plan={shape,mesh,units:'mm',scale:80,support:'auto',axis:'z',infill:15,layer:.2};
  const fields={item:'custom',quantity:2,material:'pla',finish:'raw',previewColour:'sage',printPlan:plan};
  const saved=intakeDesign('3d-printing',{kind:'print',serviceCode:'3d-printing',quoteScope:fields},'ar','','dukaan-keytag.stl').design;
  const brief=savedBrief('3d-printing',JSON.stringify(saved),'dukaan-keytag.stl');
  assert.deepEqual(brief.scope.printPlan.shape,validShape(shape));
  assert.ok(!JSON.stringify(brief).includes('mask'));assert.ok(!JSON.stringify(saved).includes(pixels.mask));
  for(const lang of ['en','ar']){
    const rows=new Map(printRows(brief.scope.printPlan,'pla',lang));
    assert.equal(rows.get(lang==='ar'?'ملف الشعار':'Logo artwork'),logo.name);
    assert.equal(rows.get(lang==='ar'?'بروز الشعار أو حفره':'Logo relief'),lang==='ar'?'بارز · ١٫١٢ مم':'Raised · 1.12 mm');
    assert.ok(rows.get(lang==='ar'?'أبعاد الشعار':'Logo size').includes(' × '));
    assert.ok(rows.get(lang==='ar'?'مركز الشعار على الوجه':'Logo centre on the face').includes(lang==='ar'?'من اليسار':'from left'));
  }
});
