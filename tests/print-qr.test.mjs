import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultShape, normalizePrintPlan, printRows, validShape } from '../lib/print-plan.js';
import { printFace } from '../lib/print-faces.js';
import { faceLayout } from '../lib/print-logo.js';
import { qrUrl, qrSpecification, qrScanKey } from '../lib/print-qr.js';
import { qrPanel, qrRaster, scanQrFace, sourceStlVertices } from '../lib/print-qr-proof.js';
import { designTriangles, inspectTriangles, binarySTL } from '../experience/print-geometry.js';
import { qrSymbol } from '../experience/print-qr-art.js';

const front={url:'https://dukaan.example/menu',size:95,x:100,y:55};
const back={url:qrUrl('https://مثال.قطر/فن'),size:92,x:3,y:22};
const keytag=()=>({...defaultShape('keytag'),width:75,depth:36,qr:{...front},back:{text:'',lettering:'engraved',relief:1,qr:{...back}}});
const planFor=(s,mesh)=>({units:'mm',scale:100,axis:'z',layer:.2,infill:15,support:'auto',mesh,shape:s,
  qrScans:Object.fromEntries(['front','back'].filter(side=>printFace(s,side).qr).map(side=>[side,qrScanKey(s,side,100,'pla',.2)]))});
test('QR destinations canonicalise Arabic, preserve query and fragment, and accept only web links',()=>{
  assert.equal(qrUrl(' duKaan.example/menu?q=a%20b#shop '),'https://dukaan.example/menu?q=a%20b#shop');
  assert.equal(qrUrl('https://مثال.قطر/فن'),new URL('https://مثال.قطر/فن').href);
  for(const bad of ['',null,'not a link','relative','/path','javascript:foo','ftp://example.com','https://u:p@example.com','example.com/one two','https://example.com/'+ 'a'.repeat(510)])assert.equal(qrUrl(bad),null,bad);
  assert.equal(qrUrl('studio.example:8443/menu'),'https://studio.example:8443/menu');
  assert.equal(qrUrl('https:///missing'),null);
  assert.ok(qrSpecification(front));assert.equal(qrSpecification({...front,x:101}),null);
  assert.equal(validShape({...defaultShape('nameplate'),qr:front}),null);
});
test('two STL faces decode their own destination with surviving quiet zones and closed relief',async()=>{
  const s=keytag(),vertices=designTriangles(s),mesh=inspectTriangles(vertices);
  for(const key of ['boundary','nonManifold','winding','degenerate'])assert.equal(mesh[key],0,key);
  const stored=sourceStlVertices(binarySTL(vertices));assert.deepEqual(stored,vertices);
  for(const [side,q] of [['front',front],['back',back]]){
    const scan=await scanQrFace(stored,s,side,100,'pla');assert.equal(scan.url,q.url);
    const {data,width}=scan.pixels,margin=Math.floor(width*4/qrSymbol(q.url).total)-1;
    let ink=0;
    for(let y=0;y<width;y++)for(let x=0;x<width;x++){
      const pixel=data[(y*width+x)*4];
      if(Math.min(x,y,width-1-x,width-1-y)<margin)assert.equal(pixel,255);
      if(pixel<50)ink++;
    }
    assert.ok(ink>width*width*.1);
    const small=await scanQrFace(stored,s,side,10,'pla');assert.ok(['unreadable','small'].includes(small.reason));
  }
  const changed=structuredClone(s);changed.qr.url='https://dukaan.example/wrong';
  assert.equal((await scanQrFace(stored,changed,'front',100,'pla')).reason,'unreadable');
  assert.equal((await scanQrFace(new Float32Array(),s,'front',100,'pla')).reason,'unreadable');
  const p=planFor(s,mesh);
  assert.ok(normalizePrintPlan(p,'pla','dukaan-keytag.stl'));
  for(const language of ['en','ar']){
    const rows=printRows(p,'pla',language);
    assert.ok(rows.some(([k,v])=>k.includes(language==='ar'?'الوجه الخلفي':'Back')&&v===back.url));
    assert.equal(rows.filter(([k])=>k.endsWith(language==='ar'?'فحص الرمز في المعاينة':'Preview scan')).length,2);
  }
  for(const bad of [{...p,qrScans:{front:p.qrScans.front}},{...p,scale:80},{...p,shape:changed}])assert.equal(normalizePrintPlan(bad,'pla','dukaan-keytag.stl'),null);
  assert.equal(qrScanKey(s,'back',100,'pla',.2),qrScanKey(changed,'back',100,'pla',.2));
});
test('QR placement leaves room for the eyelet, logo and fitted lettering at extreme placements',()=>{
  const profile={width:5,height:2};
  const intersects=(a,b)=>Math.abs(a.x-b.x)<(a.width+b.width)/2-1e-7&&Math.abs(a.y-b.y)<(a.height+b.height)/2-1e-7;
  for(const [w,h] of [[35,42],[62,26],[95,18]])for(const pos of [0,50,100]){
    const shape={...keytag(),width:w,depth:h,hole:8,text:'doha',qr:{...front,size:100,x:pos,y:pos},
      logo:{name:'logo.png',pw:78,ph:65,size:60,x:75,y:50,style:'raised',depth:1}};
    const {qr,logo,text,fullFace}=faceLayout(shape,profile);
    assert.ok(logo&&text);const letter={...text,width:profile.width*text.scale,height:profile.height*text.scale};
    assert.ok(!intersects(qr,logo)&&!intersects(qr,letter)&&!intersects(logo,letter));
    assert.ok(qr.x-qr.width/2>=fullFace.left-1e-7&&qr.y+qr.width/2<=fullFace.top+1e-7);
  }
});
test('back-only QR survives STL roundtrip and never appears on the front',async()=>{
  const s=keytag();delete s.qr;
  const points=sourceStlVertices(binarySTL(designTriangles(s)));
  assert.equal(qrPanel(s,'front'),null);assert.equal((await scanQrFace(points,s,'back',100,'pla')).url,back.url);
  assert.equal(sourceStlVertices(new ArrayBuffer(3)),null);
  const copy=new Float32Array(points);copy.fill(0);
  assert.ok(qrRaster(copy,qrPanel(s,'back'),100).data.every(v=>v===255));
});


test('a dense web link is readable from a sufficiently large resin tag',async()=>{
  const s={...defaultShape('keytag'),width:95,depth:42,qr:{...front,size:100,url:'https://dukaan.example/'+'abcdefghijklmnopqrstuvwxyz1234567890'.repeat(13)}};
  const points=designTriangles(s);
  assert.equal((await scanQrFace(points,s,'front',100,'resin')).url,s.qr.url);
  assert.ok(printRows(planFor(s,inspectTriangles(points)),'pla','en').some(([label])=>label==='Front · QR destination'));
});
