(() => {
  const colours={
    gold:['#694319','#b78a42','#fff0b8','#c99b52','#966526'],
    silver:['#555d6b','#a1afbe','#fcfdff','#cad3de','#788497'],
    rose:['#7e443b','#bc8172','#fff0e6','#e8afa0','#aa6b60']
  };
  const validKey=key=>typeof key==='string' && /^[0-9a-f]{64}$/.test(key);
  const url=(kind,key)=>validKey(key)&&['photo','model'].includes(kind)?'/api/catalogue/chain-asset?kind='+kind+'&id='+key:'';

  function create(host,initial) {
    const frame=document.createElement('div'),canvas=document.createElement('canvas'),note=document.createElement('p');
    const retry=document.createElement('button'),surface=canvas.getContext('2d');
    frame.className='chain-photo-frame';frame.setAttribute('role','img');
    canvas.dataset.chainPhotoPendant='';canvas.setAttribute('aria-hidden','true');
    note.className='chain-photo-message';note.setAttribute('role','status');
    retry.type='button';retry.className='chain-photo-retry';retry.hidden=true;
    frame.append(canvas);host.replaceChildren(frame,note,retry);
    let state={},image,key,dead=false,request=0,frameId=0,fontRequest='';
    function status(value) {
      if(dead)return;
      const ar=state.locale==='ar',changed=host.dataset.chainPhoto!==value;
      host.dataset.chainPhoto=value;
      note.textContent=value==='error'?(ar?'تعذّر تحميل صورة السلسلة.':'The chain photo could not be loaded.'):
        value==='loading'?(ar?'جارٍ تحميل صورة السلسلة…':'Loading chain photo…'):'';
      retry.hidden=value!=='error';retry.textContent=ar?'إعادة المحاولة':'Retry photo';
      frame.hidden=value==='error';
      if(changed){
        state.onStatus?.(value);
        host.dispatchEvent(new CustomEvent('dukaan-chain-photo-state',{bubbles:true,detail:{status:value}}));
      }
    }
    function paint() {
      frameId=0;
      if(dead || !surface || !image?.naturalWidth || host.dataset.chainPhoto!=='ready')return;
      const ctx=surface,ar=state.locale==='ar';
      const w=image.naturalWidth,h=image.naturalHeight;
      const name=/\p{Letter}/u.test(state.name||'')?state.name.trim():state.sampleName??(ar?'نور':'Noor');
      const family=ServiceQuotes.necklaceFontFamily(state.latinFont,state.arabicFont,state.necklaceOptions);
      const font='160px '+family;
      if(document.fonts && fontRequest!==font+'|'+name){
        fontRequest=font+'|'+name;
        if(!document.fonts.check(font,name))document.fonts.load(font,name).then(schedule).catch(()=>{});
      }
      const direction=/\p{Script=Arabic}/u.test(name.match(/\p{Letter}/u)?.[0]||'')?'rtl':'ltr';
      ctx.font=font;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.direction=direction;
      const m=ctx.measureText(name),left=m.actualBoundingBoxLeft,right=m.actualBoundingBoxRight;
      const ascent=m.actualBoundingBoxAscent,depth=ascent+m.actualBoundingBoxDescent;
      const fit=state.photoFit??{x:50,y:65,width:28};
      const targetWidth=w*fit.width/100*(Number(state.pendantSize)||32)/32;
      const scale=targetWidth/Math.max(left+right,depth,1);
      const x=w*fit.x/100,y=h*fit.y/100;
      // Crop neither the photograph nor the pendant when a close-up ends at the chain.
      const halfWidth=(left+right)*scale/2,bleed=Math.max(2,scale*4);
      const x0=Math.min(0,x-halfWidth-bleed),y0=Math.min(0,y-bleed);
      const width=Math.max(w,x+halfWidth+bleed)-x0,height=Math.max(h,y+depth*scale+bleed)-y0;
      const resolution=Math.min(2,1400/Math.max(width,height));
      const cw=Math.ceil(width*resolution),ch=Math.ceil(height*resolution);
      if(canvas.width!==cw || canvas.height!==ch){canvas.width=cw;canvas.height=ch;frame.style.aspectRatio=cw+'/'+ch;}
      ctx.clearRect(0,0,cw,ch);
      ctx.save();
      ctx.scale(resolution,resolution);ctx.translate(-x0,-y0);
      ctx.drawImage(image,0,0,w,h);
      ctx.font=font;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.direction=direction;
      ctx.translate(x,y);ctx.scale(scale,scale);
      const palette=colours[state.metal]??colours.gold;
      const gradient=ctx.createLinearGradient(-targetWidth/scale*.09,0,targetWidth/scale*.09,Math.max(1,depth));
      const stops=state.finish==='satin'?[palette[1],palette[3],palette[1]]:palette;
      stops.forEach((colour,index)=>gradient.addColorStop(index/(stops.length-1),colour));
      ctx.shadowColor='rgba(20,17,18,.55)';ctx.shadowBlur=Math.max(1,scale*2);ctx.shadowOffsetY=Math.max(1,scale*2);
      ctx.lineJoin='round';ctx.strokeStyle=palette[0];ctx.lineWidth=2;
      ctx.strokeText(name,(left-right)/2,ascent);ctx.shadowColor='transparent';
      ctx.fillStyle=gradient;ctx.fillText(name,(left-right)/2,ascent);
      ctx.restore();
      frame.setAttribute('aria-label',(state.alt??(ar?'صورة السلسلة':'Chain photograph'))+' · '+name);
    }
    function schedule() {
      if(!dead && !frameId)frameId=requestAnimationFrame(paint);
    }
    function loadPhoto() {
      const token=++request;
      image=new Image();image.decoding='async';
      if(surface)surface.clearRect(0,0,canvas.width,canvas.height);
      if(!validKey(key)){status('error');return;}
      status('loading');
      image.onload=()=>{
        if(dead || token!==request)return;
        frame.style.aspectRatio=image.naturalWidth+'/'+image.naturalHeight;
        status(surface?'ready':'error');schedule();
      };
      image.onerror=()=>{if(!dead && token===request)status('error');};
      image.src=url('photo',key);
    }
    function update(next) {
      if(dead)return;
      state={...state,...next};
      ServiceQuotes.registerNecklaceFonts(state.necklaceOptions);
      if(key!==state.photoKey || !image){
        key=state.photoKey;host.dataset.chainPhotoKey=key??'';loadPhoto();
      }else{
        status(host.dataset.chainPhoto);schedule();
      }
    }
    retry.onclick=loadPhoto;
    update(initial);
    return {update,dispose(){dead=true;++request;cancelAnimationFrame(frameId);retry.onclick=null;
      if(image){image.onload=null;image.onerror=null;}
      host.replaceChildren();delete host.dataset.chainPhoto;delete host.dataset.chainPhotoKey;
    }};
  }
  window.DukaanChainPhoto={create,url};
})();
