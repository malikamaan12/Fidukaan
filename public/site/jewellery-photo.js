// Photo pixels and placement exist only in this page's memory.
const necklacePhoto = { image:null, editing:false, close:true, first:null, error:'', reading:false, request:0, viewChoice:0 };
const necklacePhotoEvents = new EventTarget();
const photoPoint = (x,y)=>({x,y});
const photoClamp = (value,min,max)=>Math.max(min,Math.min(max,value));

function necklacePhotoLayout(width,height,img,close) {
  const [a,b]=img.points;
  const dx=(b.x-a.x)*img.width, dy=(b.y-a.y)*img.height, distance=Math.hypot(dx,dy);
  if (!width || !height || !distance) return null;
  const contain=Math.min(width/img.width,height/img.height);
  const scale=close ? Math.max(contain,Math.min(contain*16,Math.min(width*.52,height*.42)/distance)) : contain;
  const w=img.width*scale, h=img.height*scale, mx=(a.x+b.x)/2, my=(a.y+b.y)/2;
  const offset=(target,total,room)=>total<=room ? (room-total)/2 : photoClamp(target,room-total,0);
  const x=offset(width*.5-mx*w,w,width), y=offset(height*.31-my*h,h,height);
  return {x,y,w,h,width,height,cx:x+mx*w,cy:y+my*h,span:distance*scale,angle:Math.atan2(dy,dx)};
}

function necklacePhotoType(bytes) {
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'jpeg';
  if ([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)) return 'png';
  const tag=start=>String.fromCharCode(...bytes.slice(start,start+4));
  if (tag(0)==='RIFF' && tag(8)==='WEBP') return 'webp';
}

function replaceNecklacePhoto(next) {
  const current=necklacePhoto.image;
  if (current?.kind==='personal') URL.revokeObjectURL(current.url);
  Object.assign(necklacePhoto,{image:next,first:null,error:'',close:true,editing:next?.kind==='personal'});
}

function sampleNecklacePhoto() {
  return {kind:'sample',url:'products/necklace-try-on.webp',width:1254,height:1254,
    points:[photoPoint(.338,.27),photoPoint(.677,.27)]};
}

async function readNecklacePhoto(file,state) {
  const p=necklacePhoto, request=++p.request, chosen=p.viewChoice;
  const announce=()=>necklacePhotoEvents.dispatchEvent(new Event('change'));
  let url;
  p.reading=true; p.error=''; announce();
  try {
    if (file.size>20*1024*1024) throw new Error('size');
    if (!necklacePhotoType(new Uint8Array(await file.slice(0,12).arrayBuffer()))) throw new Error('type');
    url=URL.createObjectURL(file);
    const img=new Image(); img.src=url; await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('decode');
    if (request!==p.request) return;
    replaceNecklacePhoto({kind:'personal',url,width:img.naturalWidth,height:img.naturalHeight,
      points:[photoPoint(.36,.37),photoPoint(.64,.37)]});
    url=undefined; // Ownership of this URL moved to the selected photo.
    if (chosen===p.viewChoice) state.view='photo';
  } catch(error) {
    if (request===p.request) p.error=['size','type'].includes(error.message) ? error.message : 'decode';
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (request===p.request) { p.reading=false; announce(); }
  }
}

function necklacePhotoPanel(tr) {
  return `<section class="gift-block necklace-photo-panel">
    <h2>${tr('Try on your necklace','جرّب قلادتك')}</h2>
    <p class="necklace-hint">${tr('Use your front camera to see the necklace move with you, or choose a photo showing your neck and collarbones.','استخدم الكاميرا الأمامية لتشاهد القلادة تتحرّك معك، أو اختر صورة تظهر فيها رقبتك وعظمتا الترقوة.')}</p>
    <div class="necklace-photo-actions">
      <button type="button" class="necklace-upload" data-camera-open>${tr('Use camera','استخدم الكاميرا')}</button>
      <label class="necklace-upload"><input type="file" data-photo-file accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-describedby="necklace-photo-types"><span data-photo-upload-label></span></label>
      <button type="button" class="necklace-fit-link" data-photo-sample>${tr('Try a sample photo','جرّب صورة توضيحية')}</button>
      <button type="button" class="necklace-fit-link" data-photo-remove hidden>${tr('Remove my photo','إزالة صورتي')}</button>
    </div>
    <small id="necklace-photo-types">${tr('JPG, PNG or WebP · up to 20 MB','JPG أو PNG أو WebP · حتى ٢٠ ميغابايت')}</small>
    <p class="necklace-hint" data-photo-privacy>${tr('Camera images and photos stay on your device. Your quote includes the necklace design and measurements.','تبقى صور الكاميرا وصورك على جهازك. يتضمن طلب عرض السعر تصميم القلادة ومقاساتها.')}</p>
    ${necklaceCameraPlacement(tr)}
    <p class="necklace-hint" data-photo-message role="status" aria-live="polite"></p>
  </section>`;
}
function necklacePhotoSurface(tr) {
  return `<div class="necklace-photo-back" data-photo-back hidden><img data-photo-img alt="${tr('Photo for necklace fitting','صورة لمعاينة القلادة على الرقبة')}" draggable="false"></div>
    <div class="necklace-guides" data-photo-guides hidden dir="ltr" role="group" aria-label="${tr('Align the sides of your neck','حدّد جانبي رقبتك')}" aria-describedby="necklace-guide-keys">
      <i data-photo-line></i>
      ${['left','right'].map((side,i)=>`<button type="button" data-photo-point="${i}" aria-label="${side==='left'?tr('Left edge of neck','الحافة اليسرى للرقبة'):tr('Right edge of neck','الحافة اليمنى للرقبة')}" aria-describedby="necklace-guide-keys"></button>`).join('')}
      <i data-photo-first hidden></i>
      <span class="gift-sr" id="necklace-guide-keys">${tr('Drag each dot to an edge of the base of your neck, or tap the two edges. Use arrow keys on a dot for fine adjustments.','اسحب كل نقطة إلى إحدى حافتي قاعدة رقبتك أو المس الحافتين. استخدم مفاتيح الأسهم على النقطة للضبط الدقيق.')}</span></div>`;
}
function necklacePhotoTools() {
  return '<div class="necklace-photo-tools" data-photo-tools hidden><button type="button" data-photo-adjust></button><button type="button" data-photo-zoom></button></div>';
}

function bindNecklacePhoto(host,form,state,tr,refresh) {
  const p=necklacePhoto, surface=host.querySelector('.necklace-surface'), panel=form.querySelector('.necklace-photo-panel');
  const get=(key,root=host)=>root.querySelector('[data-photo-'+key+']');
  const back=get('back'), image=get('img'), guides=get('guides'), line=get('line'), first=get('first');
  const handles=[...guides.querySelectorAll('button')], adjust=get('adjust'), zoom=get('zoom');
  const file=get('file',panel), sample=get('sample',panel), remove=get('remove',panel), message=get('message',panel);
  const control=host.querySelector('[data-view-controls]'), gesture=host.querySelector('#necklace-gesture');
  const abort=new AbortController(), listen={signal:abort.signal};
  let layout, drag, unavailable=false;
  if (location.hash==='#/jewellery/photo') {
    state.view='photo';
    if (!p.image) replaceNecklacePhoto(sampleNecklacePhoto());
  }

  function select(view) {
    ++p.viewChoice; state.view=view;
    if (view==='photo' && !p.image) replaceNecklacePhoto(sampleNecklacePhoto());
    refresh();
  }
  function sync() {
    const active=state.view==='photo' && !unavailable, img=p.image, personal=img?.kind==='personal';
    const camera=state.view==='camera';
    back.hidden=!active || !img; guides.hidden=!active || !p.editing;
    get('tools').hidden=!active || !img; control.hidden=active || camera || unavailable;
    host.querySelector('#necklace-keys').hidden=active || camera || unavailable;
    gesture.hidden=camera;
    if (!unavailable) {
      surface.tabIndex=active || camera ? -1 : 0;
      surface.setAttribute('aria-label',camera ? tr('Live necklace preview','معاينة مباشرة للقلادة') : active ? tr('Necklace on photo','القلادة على الصورة') : tr('Rotate your necklace','دوّر قلادتك'));
      if (camera) surface.removeAttribute('aria-describedby');
      else surface.setAttribute('aria-describedby',active?'necklace-gesture':'necklace-gesture necklace-keys');
    }
    get('upload-label',panel).textContent=personal ? tr('Replace photo','استبدل الصورة') : tr('Choose a photo','اختر صورة');
    remove.hidden=!personal; sample.hidden=personal || (active && img?.kind==='sample');
    const errors={size:tr('Choose a photo of 20 MB or less.','اختر صورة بحجم ٢٠ ميغابايت أو أقل.'),
      type:tr('Choose a JPG, PNG or WebP photo.','اختر صورة بصيغة JPG أو PNG أو WebP.'),
      decode:tr('This image could not be opened. Try another photo.','تعذّر فتح هذه الصورة. جرّب صورة أخرى.')};
    const help=p.first ? tr('Now tap the other edge.','المس الآن الحافة الأخرى.')
      : tr('Tap both edges of your neck, or drag the dots.','المس حافتي رقبتك أو اسحب النقطتين.');
    const note=unavailable ? tr('Reload the page to open the photo preview.','أعد تحميل الصفحة لفتح معاينة الصورة.')
      : p.reading ? tr('Opening photo…','جارٍ فتح الصورة…') : errors[p.error] || (active && p.editing ? help : '');
    if (note!==message.textContent) message.textContent=note;
    message.dataset.error=String(!!p.error || unavailable);
    if (!unavailable) gesture.textContent=active
      ? p.editing ? help : personal ? tr('Your photo','صورتك') : tr('Sample photo','صورة توضيحية')
      : tr('Drag to rotate','اسحب للتدوير');
    host.dataset.align=String(active && p.editing);
    if (!img || (!active && image.getAttribute('src')!==img.url)) image.removeAttribute('src');
    if (!active || !img) { state.photoFrame=null; return; }
    if (image.getAttribute('src')!==img.url) image.src=img.url;
    const r=surface.getBoundingClientRect();
    layout=necklacePhotoLayout(r.width,r.height,img,!p.editing && p.close);
    if (!layout) { state.photoFrame=null; return; }
    state.photoFrame=layout;
    const {x,y,w,h,span,angle}=layout;
    Object.assign(image.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    function position(node,pt) {
      node.style.left=(x+pt.x*w)+'px'; node.style.top=(y+pt.y*h)+'px';
    }
    handles.forEach((node,i)=>position(node,img.points[i]));
    position(line,img.points[0]); line.style.width=span+'px'; line.style.transform='rotate('+angle+'rad)';
    first.hidden=!p.first; if (p.first) position(first,p.first);
    adjust.textContent=p.first ? tr('Undo point','تراجع عن النقطة') : p.editing ? tr('Done','تم') : tr('Adjust fit','ضبط الموضع');
    zoom.hidden=p.editing;
    zoom.textContent=p.close ? tr('Full photo','الصورة كاملة') : tr('Close-up','تكبير');
  }
  function reveal() {
    const r=host.getBoundingClientRect();
    if (r.bottom<96 || r.top>innerHeight*.65) host.scrollIntoView({block:'start'});
  }
  file.addEventListener('change',()=>{
    const selected=file.files[0]; file.value='';
    if (selected) readNecklacePhoto(selected,state);
  },listen);
  necklacePhotoEvents.addEventListener('change',()=>{
    refresh();
    if (!p.reading && !p.error && state.view==='photo') reveal();
  },listen);
  sample.onclick=()=>{ ++p.request; p.reading=false; p.error=''; select('photo'); reveal(); };
  remove.onclick=()=>{
    ++p.request; ++p.viewChoice; p.reading=false; replaceNecklacePhoto(null);
    if (state.view==='photo') state.view='neck';
    refresh(); file.focus({preventScroll:true});
  };
  adjust.onclick=()=>{
    if (p.first) { p.first=null; refresh(); return; }
    p.editing=!p.editing; p.first=null; refresh();
    if (p.editing) handles[0].focus({preventScroll:true});
  };
  zoom.onclick=()=>{ p.close=!p.close; refresh(); };
  function at(event) {
    const r=surface.getBoundingClientRect();
    return photoPoint((event.clientX-r.left-layout.x)/layout.w,(event.clientY-r.top-layout.y)/layout.h);
  }
  function movePoint(i,point) {
    const points=p.image.points, other=points[1-i];
    const minGap=Math.min(.12,10/layout.w,points[1].x-points[0].x);
    p.image.points[i]=photoPoint(i===0 ? photoClamp(point.x,0,other.x-minGap) : photoClamp(point.x,other.x+minGap,1),
      photoClamp(point.y,0,1));
    p.first=null; refresh();
  }
  guides.addEventListener('pointerdown',event=>{
    if (drag || !event.isPrimary || event.button!==0 || !layout) return;
    const point=at(event), handle=event.target.closest('[data-photo-point]');
    if (!handle && (point.x<0 || point.x>1 || point.y<0 || point.y>1)) return;
    const i=handle ? Number(handle.dataset.photoPoint) : -1;
    const origin=i>=0 ? p.image.points[i] : point;
    drag={id:event.pointerId,i,dx:origin.x-point.x,dy:origin.y-point.y,x:event.clientX,y:event.clientY};
    guides.setPointerCapture(event.pointerId);
    if (handle) handle.focus({preventScroll:true});
  },listen);
  guides.addEventListener('pointermove',event=>{
    if (drag?.id!==event.pointerId || drag.i<0 || Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<2) return;
    drag.moved=true;
    const point=at(event); movePoint(drag.i,photoPoint(point.x+drag.dx,point.y+drag.dy));
  },listen);
  guides.addEventListener('pointerup',event=>{
    if (drag?.id!==event.pointerId) return;
    const tap=!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<12;
    drag=null;
    if (!tap) return;
    const point=at(event);
    if (point.x<0 || point.x>1 || point.y<0 || point.y>1) return;
    if (!p.first) p.first=point;
    else if (Math.abs(p.first.x-point.x)*layout.w>=10) {
      p.image.points=[p.first,point].sort((a,b)=>a.x-b.x); p.first=null; p.editing=false;
    }
    refresh();
  },listen);
  for (const event of ['pointercancel','lostpointercapture']) guides.addEventListener(event,()=>{drag=null;},listen);
  guides.addEventListener('keydown',event=>{
    const key={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    const handle=event.target.closest('[data-photo-point]');
    if (!handle || !key) return;
    event.preventDefault();
    const i=Number(handle.dataset.photoPoint), pt=p.image.points[i], step=event.shiftKey?8:1;
    movePoint(i,photoPoint(pt.x+key[0]*step/layout.w,pt.y+key[1]*step/layout.h));
  },listen);
  const observer=new ResizeObserver(()=>{if (state.view==='photo') refresh();}); observer.observe(surface);
  return {sync,select,fail() {
    unavailable=true; ++p.viewChoice;
    if (state.view==='photo') state.view='neck';
    file.disabled=sample.disabled=true; refresh();
  },dispose() { observer.disconnect(); abort.abort(); }};
}
