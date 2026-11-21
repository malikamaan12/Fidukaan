const necklaceCameraSession={
  phase:'off',generation:0,owner:null,stream:null,video:null,controller:null,neck:null,project:null,seen:false,mirror:true
};
const activeCameraPhases=['requesting','loading','finding','following','lost'];
const cameraMessages={
  off:['Try on live','جرّب القلادة مباشرة'],
  requesting:['Allow camera access','اسمح باستخدام الكاميرا'],
  loading:['Preparing tracking…','جارٍ تجهيز التتبّع…'],
  finding:['Show your face and both shoulders','أظهر وجهك وكتفيك معاً'],
  following:['Following your neck','تتبّع الرقبة نشط'],
  lost:['Move back into view','عُد إلى إطار الكاميرا'],
  stopped:['Camera stopped','تم إيقاف الكاميرا'],
  paused:['Camera paused','الكاميرا متوقفة مؤقتاً'],
  denied:['Camera access is off','الوصول إلى الكاميرا غير مفعّل'],
  missing:['Camera unavailable','الكاميرا غير متاحة'],
  busy:['Camera is busy','الكاميرا قيد الاستخدام'],
  unsupported:['Open in your phone browser','افتح المصمّم في متصفح هاتفك'],
  trackingError:['Tracking is unavailable','تعذّر تشغيل التتبّع'],
  ended:['Camera disconnected','انقطع الاتصال بالكاميرا']
};

function necklaceCameraSurface(tr) {
  return `<div class="necklace-live-video" data-camera-media hidden></div>
    <div class="necklace-live-prompt" data-camera-prompt hidden>
      <div class="necklace-live-card"><h3 data-camera-title></h3><p data-camera-instruction></p>
        <div class="necklace-live-actions">
          <button type="button" class="necklace-camera-start" data-camera-start>${tr('Start camera','تشغيل الكاميرا')}</button>
          <a class="necklace-camera-start" data-camera-browser target="_blank" rel="noopener noreferrer" hidden>${tr('Open designer','فتح المصمّم')}</a>
          <button type="button" class="necklace-camera-photo" data-camera-photo>${tr('Use a photo','استخدم صورة')}</button>
        </div></div></div>
    <span class="gift-sr" data-camera-announcement role="status" aria-live="polite"></span>`;
}
function necklaceCameraTools(tr) {
  return `<div class="necklace-live-bar" data-camera-bar hidden>
    <span data-camera-status></span><button type="button" data-camera-stop>${tr('Stop camera','إيقاف الكاميرا')}</button></div>`;
}
function necklaceCameraPlacement(tr) {
  return `<details class="necklace-live-placement" data-camera-fit hidden><summary>${tr('Adjust camera fit','ضبط موضع القلادة على الكاميرا')}</summary>
    <label>${tr('Neckline height','ارتفاع موضع القلادة')}<input type="range" data-camera-height min="-30" max="30" step="1" value="0"></label>
    <label>${tr('Neck width in preview','عرض الرقبة في المعاينة')}<input type="range" data-camera-width min="75" max="125" step="1" value="100"></label>
    <button type="button" class="necklace-fit-link" data-camera-reset>${tr('Reset placement','إعادة ضبط الموضع')}</button></details>`;
}

function setNecklaceCameraPhase(phase) {
  const live=necklaceCameraSession;
  if (live.phase===phase) return;
  live.phase=phase; live.owner?.paint();
}
function stopNecklaceCamera(phase='off') {
  const live=necklaceCameraSession;
  ++live.generation;
  live.stream?.getTracks().forEach(track=>track.stop());
  live.stream=null; live.controller?.abort(); live.controller=null;
  if (live.video) {
    live.video.pause(); live.video.srcObject=null; live.video.remove(); live.video=null;
  }
  live.neck=null; live.seen=false; live.project=null;
  setNecklaceCameraPhase(phase); live.owner?.place();
}
function cameraPolicyBlocked() {
  const policy=document.permissionsPolicy||document.featurePolicy;
  return policy?.allowsFeature?.('camera')===false;
}
async function startNecklaceCamera() {
  const live=necklaceCameraSession;
  if (activeCameraPhases.includes(live.phase)) return;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || cameraPolicyBlocked()) {
    stopNecklaceCamera('unsupported'); return;
  }
  const generation=++live.generation, controller=new AbortController(), {signal}=controller;
  live.controller=controller; live.seen=false;
  const current=()=>generation===live.generation && !signal.aborted;
  setNecklaceCameraPhase('requesting');
  const pause=()=>stopNecklaceCamera('paused');
  window.addEventListener('pagehide',pause,{signal});
  document.addEventListener('visibilitychange',()=>{if (document.hidden) pause();},{signal});
  let opening=true;
  try {
    // Called in the Start camera gesture. A late permission grant after leaving
    // immediately releases its tracks, including on mobile Safari.
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{
      facingMode:{ideal:'user'},width:{ideal:720},height:{ideal:960},frameRate:{ideal:24,max:30}
    }});
    if (!current()) { stream.getTracks().forEach(track=>track.stop()); return; }
    live.stream=stream; opening=false;
    const track=stream.getVideoTracks()[0];
    if (!track) { stopNecklaceCamera('missing'); return; }
    track.addEventListener('ended',()=>stopNecklaceCamera('ended'),{signal});
    track.addEventListener('mute',()=>{
      if (!current()) return;
      live.neck=null;
      if (live.seen) setNecklaceCameraPhase('lost');
      live.owner?.place();
    },{signal});
    stream.addEventListener('inactive',()=>{if(current()) stopNecklaceCamera('ended');},{signal});
    live.mirror=track.getSettings?.().facingMode!=='environment';
    const video=document.createElement('video');
    video.playsInline=true; video.autoplay=true; video.muted=video.defaultMuted=true;
    video.disablePictureInPicture=true; video.setAttribute('aria-hidden','true');
    live.video=video; video.srcObject=stream;
    setNecklaceCameraPhase('loading');
    await video.play(); if (!current()) return;
    const tracking=await import('./interactive/camera.js');
    if (!current()) return;
    live.project=tracking.projectNeck;
    await tracking.followCamera(video,signal,{
      ready:()=>{if (current()) setNecklaceCameraPhase('finding');},
      frame(neck) {
        if (!current()) return;
        if (track.muted) neck=null;
        live.neck=neck; if (neck) live.seen=true;
        setNecklaceCameraPhase(neck?'following':live.seen?'lost':'finding');
        live.owner?.place();
      },
      failed:()=>{if (current()) stopNecklaceCamera('trackingError');}
    });
  } catch(error) {
    if (!current()) return;
    const reason={NotAllowedError:'denied',SecurityError:'denied',NotFoundError:'missing',DevicesNotFoundError:'missing',
      NotReadableError:'busy',TrackStartError:'busy',OverconstrainedError:'missing'};
    stopNecklaceCamera(opening ? reason[error.name]||'missing' : 'trackingError');
  }
}

function bindNecklaceCamera(host,form,state,tr,select,redraw) {
  const live=necklaceCameraSession, get=(key,root=host)=>root.querySelector('[data-camera-'+key+']');
  const media=get('media'), prompt=get('prompt'), bar=get('bar'), start=get('start'), stop=get('stop'), browser=get('browser');
  const open=get('open',form), fit=get('fit',form), height=get('height',form), width=get('width',form);
  const surface=host.querySelector('.necklace-surface'), announcement=get('announcement');
  let surfaceWidth=0,surfaceHeight=0,unavailable=false;
  if (location.hash==='#/jewellery/camera') state.view='camera';
  height.value=state.cameraHeight??0; width.value=state.cameraWidth??100;
  function place() {
    state.cameraFrame=state.view==='camera' && live.video && live.project && live.neck
      ? live.project(live.neck,live.video.videoWidth,live.video.videoHeight,surfaceWidth,surfaceHeight,
        live.mirror,Number(height.value),Number(width.value)) : null;
    redraw();
  }
  function resize() {
    const rect=surface.getBoundingClientRect(); surfaceWidth=rect.width; surfaceHeight=rect.height;
    if (state.view==='camera') place();
  }
  function paint() {
    const active=state.view==='camera' && !unavailable, phase=live.phase, running=activeCameraPhases.includes(phase);
    host.dataset.cameraState=active ? phase : 'off';
    media.hidden=!active || !live.video;
    if (active && live.video && live.video.parentNode!==media) {
      media.appendChild(live.video);
      if (live.video.paused) live.video.play().catch(()=>{});
    }
    media.dataset.mirror=String(live.mirror);
    prompt.hidden=!active || (running && phase!=='requesting');
    bar.hidden=!active || !running;
    open.hidden=active || unavailable; fit.hidden=!active || !['following','lost','finding'].includes(phase);
    const msg=tr(...cameraMessages[phase]);
    if (announcement.textContent!==(active?msg:'')) announcement.textContent=active?msg:'';
    get('status').textContent=msg; get('title').textContent=msg;
    stop.textContent=phase==='requesting'?tr('Cancel','إلغاء'):tr('Stop camera','إيقاف الكاميرا');
    start.textContent=['off','paused','stopped'].includes(phase) ? tr('Start camera','تشغيل الكاميرا') : tr('Try again','حاول مجدداً');
    start.hidden=running || phase==='unsupported';
    browser.hidden=phase!=='unsupported' && !(phase==='denied' && window.top!==window);
    if (!browser.hidden) browser.href=new URL('#/jewellery/camera',location.href).href;
    get('photo').hidden=running;
    const instructions={
      requesting:tr('Choose Allow in the camera prompt.','اختر «سماح» عند ظهور طلب استخدام الكاميرا.'),
      denied:tr('Allow camera access in your browser settings and try again.','اسمح بالوصول إلى الكاميرا من إعدادات المتصفح ثم أعد المحاولة.'),
      missing:tr('Connect a camera, or try the necklace on a photo.','صِل كاميرا أو جرّب القلادة على صورة.'),
      busy:tr('Close the other app using your camera and try again.','أغلق التطبيق الآخر الذي يستخدم الكاميرا ثم أعد المحاولة.'),
      unsupported:tr('Use Safari or Chrome over HTTPS and allow camera access.','افتح الرابط الآمن في سفاري أو كروم واسمح باستخدام الكاميرا.'),
      paused:tr('Start again when you’re ready to continue.','شغّل الكاميرا عندما تكون مستعداً للمتابعة.'),
      trackingError:tr('Try again in your phone browser, or use photo try-on.','حاول مجدداً في متصفح الهاتف أو جرّب المعاينة على صورة.')
    };
    get('instruction').textContent=instructions[phase]||tr('Face the camera with your neck and both shoulders in view.','واجِه الكاميرا بحيث تظهر رقبتك وكتفاك معاً.');
  }
  const owner={paint,place}; live.owner=owner;
  function sync() {
    if (state.view!=='camera' && live.phase!=='off') stopNecklaceCamera();
    paint();
    if (state.view==='camera') resize();
  }
  start.onclick=startNecklaceCamera;
  open.onclick=()=>{select('camera'); startNecklaceCamera();};
  stop.onclick=()=>{stopNecklaceCamera('stopped'); start.focus({preventScroll:true});};
  get('photo').onclick=()=>select('photo');
  for (const slider of [height,width]) slider.oninput=()=>{
    state.cameraHeight=Number(height.value); state.cameraWidth=Number(width.value); place();
  };
  get('reset',form).onclick=()=>{height.value=0; width.value=100; height.oninput();};
  const observer=new ResizeObserver(resize); observer.observe(surface);
  return {sync,fail() {unavailable=true; stopNecklaceCamera(); if (state.view==='camera') select('neck'); paint();},
    dispose() {
      observer.disconnect(); state.cameraFrame=null;
      if (live.owner!==owner) return;
      live.owner=null;
      // A language switch synchronously remounts this same route and reuses
      // the running stream. Any actual departure stops the hardware.
      if (location.hash==='#/jewellery/camera') queueMicrotask(()=>{if (!live.owner) stopNecklaceCamera();});
      else stopNecklaceCamera();
    }};
}
