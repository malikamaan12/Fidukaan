import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {locateNeck,projectNeck,smoothNeck} from '../experience/necklace-tracking.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' differs from '+b);
function shoulders(aspect=1) {
  const p=[];
  for (const [i,x,y] of [[7,.62,.30],[8,.38,.30],[9,.55,.43],[10,.45,.43],[11,.82,.76],[12,.18,.76]]) {
    p[i]={x,y:.5+(y-.5)*aspect,z:0,visibility:.98};
  }
  return p;
}
test('neck placement moves, rolls and scales with the shoulders at any source aspect ratio',()=>{
  for (const aspect of [.75,1,1.6]) {
    const original=shoulders(aspect), origin=locateNeck(original,aspect);
    assert.ok(origin.y<original[11].y && origin.y>original[9].y);
    assert.ok(origin.span>.19 && origin.span<.25);
    const angle=.33, scale=.79;
    function transform(p) {
      const x=p.x-.5,y=(p.y-.5)/aspect;
      return {x:.57+scale*(x*Math.cos(angle)-y*Math.sin(angle)),
        y:.56+aspect*scale*(x*Math.sin(angle)+y*Math.cos(angle)),visibility:.98,z:0};
    }
    const moved=locateNeck(original.map(transform),aspect), expected=transform(origin);
    near(moved.x,expected.x); near(moved.y,expected.y); near(moved.span,origin.span*scale); near(moved.angle,angle);
    near(moved.yaw,0);
  }
});
test('unreliable tracking is rejected and smoothing resets after a gap',()=>{
  const points=shoulders();
  assert.equal(locateNeck([],1),null);
  const weak=points.map(p=>({...p})); weak[12].visibility=.2;
  assert.equal(locateNeck(weak,1),null);
  const wrong=points.map(p=>({...p})); wrong[9].y=wrong[10].y=.96;
  assert.equal(locateNeck(wrong,1),null);
  const a=locateNeck(points,1),b={...a,x:a.x+.15};
  const first=smoothNeck(null,a,30),second=smoothNeck(first,b,72);
  assert.ok(second.x>first.x && second.x<b.x); near(smoothNeck(second,b,1000).x,b.x);
});
test('selfie mirroring, portrait crops, tilt and personal placement share one projection',()=>{
  const pose={x:.4,y:.53,span:.18,angle:.24,yaw:.15};
  for (const [sw,sh,w,h] of [[720,1280,320,355],[640,480,690,510],[1280,720,290,330]]) {
    const normal=projectNeck(pose,sw,sh,w,h,false), mirror=projectNeck(pose,sw,sh,w,h,true);
    near(mirror.cx,w-normal.cx); near(mirror.cy,normal.cy); near(mirror.angle,-normal.angle); near(mirror.yaw,-normal.yaw);
    near(normal.span,Math.max(w/sw,h/sh)*sw*pose.span);
    const adjusted=projectNeck(pose,sw,sh,w,h,true,20,115);
    near(adjusted.span,normal.span*1.15); near(Math.hypot(adjusted.cx-mirror.cx,adjusted.cy-mirror.cy),normal.span*.20);
  }
  assert.equal(projectNeck(null,640,480,400,300,true),null);
});
test('late permission results cannot restart a stopped or superseded fitting',async()=>{
  const calls=[],window=new EventTarget(),document=new EventTarget();
  window.isSecureContext=true;
  const navigator={mediaDevices:{getUserMedia:c=>new Promise((resolve,reject)=>calls.push({c,resolve,reject}))}};
  const source=readFileSync(new URL('../public/site/jewellery-camera.js',import.meta.url),'utf8');
  const {live,start,stop}=runInNewContext(source+'\n;({live:necklaceCameraSession,start:startNecklaceCamera,stop:stopNecklaceCamera})',{window,document,navigator,AbortController});
  const first=start(); assert.equal(calls[0].c.audio,false);stop('stopped');
  const second=start(); let stopped=0;
  calls[0].resolve({getTracks:()=>[{stop(){stopped++;}}]});await first;
  assert.equal(stopped,1);assert.equal(live.phase,'requesting');assert.equal(live.stream,null);
  calls[1].reject({name:'NotAllowedError'});await second;
  assert.equal(live.phase,'denied');assert.equal(live.controller,null);
  window.isSecureContext=false;await start();assert.equal(live.phase,'unsupported');assert.equal(calls.length,2);
});
