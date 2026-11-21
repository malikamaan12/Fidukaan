import workerURL from './necklace-pose-worker.js?worker&url';
import {smoothNeck} from './necklace-tracking.js';
export {projectNeck} from './necklace-tracking.js';

const cancelled=()=>new DOMException('Camera stopped','AbortError');
const assertActive=signal=>{ if (signal.aborted) throw cancelled(); };
let mainLoading=Promise.resolve();
async function mainDetector(assets,model,signal) {
  const {openPoseModel,detectNeck}=await import('./necklace-pose.js');
  // The SDK uses a window-scoped WASM factory during initialization.
  const opening=mainLoading.then(async()=>{
    assertActive(signal);
    const detector=await openPoseModel(assets,model);
    if (signal.aborted) { detector.close(); throw cancelled(); }
    return detector;
  });
  mainLoading=opening.then(()=>{},()=>{});
  const detector=await opening;
  return {interval:85,detect:(video,time)=>detectNeck(detector,video,time,video.videoWidth/video.videoHeight),close:()=>detector.close()};
}

async function workerDetector(assets,model,signal) {
  if (typeof OffscreenCanvas!=='function' || typeof createImageBitmap!=='function') throw new Error('Window detector needed');
  const worker=new Worker(workerURL,{name:'Dukaan necklace fitting'});
  let pending,closed=false;
  function close() {
    if (closed) return;
    closed=true; worker.terminate(); signal.removeEventListener('abort',close);
    pending?.reject(signal.aborted ? cancelled() : new Error('Pose worker stopped')); pending=null;
  }
  signal.addEventListener('abort',close,{once:true});
  worker.onerror=event=>{event.preventDefault(); close();};
  worker.onmessageerror=close;
  worker.onmessage=({data})=>{
    const call=pending; pending=null;
    if (data.type==='error') call?.reject(new Error('Pose inference unavailable'));
    else call?.resolve(data.neck??null);
  };
  function request(message,transfer=[]) {
    if (closed) return Promise.reject(new Error('Pose worker closed'));
    return new Promise((resolve,reject)=>{pending={resolve,reject}; worker.postMessage(message,transfer);});
  }
  try {
    await request({type:'init',assets,model}); assertActive(signal);
    return {interval:50,close,async detect(video,time) {
      const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
      const bitmap=await createImageBitmap(video,{resizeWidth:Math.max(1,Math.round(video.videoWidth*scale)),
        resizeHeight:Math.max(1,Math.round(video.videoHeight*scale)),resizeQuality:'low'});
      if (closed) { bitmap.close(); throw cancelled(); }
      try { return await request({type:'frame',bitmap,time},[bitmap]); }
      finally { bitmap.close(); }
    }};
  } catch(error) { close(); throw error; }
}

export async function followCamera(video,signal,{ready,frame,failed}) {
  const assets=new URL(__POSE_ASSET_DIR__,document.baseURI).href, model=new URL('models/pose-lite/pose_landmarker_lite_v1.task',document.baseURI).href;
  let detector,renderId=0,watchdog,usingWorker=true,previous=null,lastGood=0,lastVideo=-1,lastRun=-Infinity,lastFrame=performance.now();
  const videoCallbacks=typeof video.requestVideoFrameCallback==='function';
  function stop() {
    if (renderId) {
      if (videoCallbacks) video.cancelVideoFrameCallback(renderId);
      else cancelAnimationFrame(renderId);
    }
    clearInterval(watchdog); detector?.close(); detector=null;
    signal.removeEventListener('abort',stop);
  }
  async function onWindow() {
    usingWorker=false; detector?.close(); detector=null;
    const next=await mainDetector(assets,model,signal);
    if (signal.aborted) { next.close(); throw cancelled(); }
    detector=next;
  }
  async function tick() {
    renderId=0;
    if (signal.aborted) return;
    const time=performance.now(),videoTime=video.currentTime,width=video.videoWidth,height=video.videoHeight;
    if (video.readyState>=2 && width && height && lastVideo!==videoTime && time-lastRun>=detector.interval) {
      lastRun=time; lastVideo=videoTime;
      try {
        const neck=await detector.detect(video,time); assertActive(signal);
        lastFrame=performance.now();
        if (width!==video.videoWidth || height!==video.videoHeight) { previous=null; frame(null); }
        else if (neck) { previous=smoothNeck(previous,neck,time); lastGood=time; frame(previous); }
        else if (!previous || time-lastGood>240) { previous=null; frame(null); }
      } catch {
        if (signal.aborted) return;
        if (usingWorker) {
          try { previous=null; frame(null); await onWindow(); }
          catch { if (!signal.aborted) failed(); return; }
        } else { failed(); return; }
      }
    }
    if (!signal.aborted) renderId=videoCallbacks?video.requestVideoFrameCallback(tick):requestAnimationFrame(tick);
  }
  assertActive(signal); signal.addEventListener('abort',stop,{once:true});
  try {
    try { detector=await workerDetector(assets,model,signal); }
    catch { assertActive(signal); await onWindow(); }
    assertActive(signal); ready();
    watchdog=setInterval(()=>{
      if (previous && performance.now()-lastFrame>1100) { previous=null; frame(null); }
    },350);
    tick();
  } catch(error) { stop(); throw error; }
}
