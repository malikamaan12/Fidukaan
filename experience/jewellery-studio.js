import { Group, MeshPhysicalMaterial } from 'three';
import { mountProductStage } from './product-stage.js';
import { giftCanvasRenderer } from './gift-canvas.js';
import { necklaceDefaults, necklaceFontFamily, registerNecklaceFonts } from '../lib/necklace-options.js';
import { shapeName } from './name-outline.js';
import { makeDisplayBust, neckWidthAtTape, referenceNeckCm, resizeDisplayBust } from './necklace-fit.js';
import { finishMetal, makeNecklace, setNecklaceLength, usePhotoChain, disposeNecklace } from './necklace-model.js';
import { loadUploadedChain,uploadedChainId } from './uploaded-chain-source.js';
export { renderNecklaceChainSwatch,renderUploadedChainSwatch } from './necklace-chain-swatch.js';

export function mountJewelleryStudio(host, state, sampleName, onFit) {
  const stage = mountProductStage(host, state, canvas => giftCanvasRenderer(canvas), { yaw:-.16, pitch:.10 });
  stage.scene.environmentIntensity = 1.18;
  let bustCm=state.neckCm ?? referenceNeckCm;
  const turntable=new Group(), display=new Group(), bust=makeDisplayBust(bustCm);
  const metal=new MeshPhysicalMaterial(), stencil=document.createElement('canvas');
  // Keep the centimetre model inside the shared product camera's clipping range.
  const unit=.14;
  stage.group.add(turntable); turntable.scale.setScalar(unit);
  turntable.add(display); display.add(bust); bust.visible=false;
  let model, profile, shownKey, requestedKey, registeredOptions, shownChain, shownView, shownMetal, shownFinish, shownSize, shownLength;
  let pending=0, motionFrame=0, move, dead=false;
  let uploadId='', uploadKey='', uploadRequest=0, source=null;
  function reportUpload(status) {
    if(!status){delete host.dataset.chainModel;delete host.dataset.chainModelKey;return;}
    host.dataset.chainModelKey=uploadKey;host.dataset.chainModel=status;
  }
  function selectUpload(option,force=false) {
    const key=uploadedChainId(option),id=key?[key,option.modelMode||'whole',option.modelTurn||0].join('|'):'';
    if(id===uploadId&&!force)return;
    const request=++uploadRequest;uploadId=id;uploadKey=key;source=null;
    reportUpload(key?'loading':'');
    if(!key)return;
    loadUploadedChain({modelKey:key,modelMode:option.modelMode,modelTurn:option.modelTurn}).then(asset=>{
      if(dead||request!==uploadRequest)return;
      source=asset;update();
    }).catch(()=>{
      if(dead||request!==uploadRequest)return;
      reportUpload('error');update();
    });
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const canMove=()=>!reduced.matches && !document.documentElement.classList.contains('motion-paused');
  function stopMovement(settle=false) {
    cancelAnimationFrame(motionFrame);
    if (settle && move) move(1);
    move=null;
  }
  function animateLength(step) {
    if (!step) return;
    move=step;
    const start=performance.now();
    function draw(now) {
      const progress=canMove() ? Math.max(0,Math.min(1,(now-start)/360)) : 1;
      move(1-(1-progress)**3); stage.invalidate();
      if (progress<1) motionFrame=requestAnimationFrame(draw);
      else move=null;
    }
    motionFrame=requestAnimationFrame(draw);
  }
  function update() {
    if (dead || pending) return;
    pending=requestAnimationFrame(() => {
      pending=0;
      const name=/\p{Letter}/u.test(state.name) ? state.name.trim() : sampleName;
      const size=Number(state.pendantSize), length=Number(state.chainLength);
      const latinFont=state.latinFont??necklaceDefaults.latinFont, arabicFont=state.arabicFont??necklaceDefaults.arabicFont;
      const chainStyle=state.chainStyle??necklaceDefaults.chainStyle;
      const options=state.necklaceOptions, option=options?.chainStyle?.[chainStyle],chain=option?.profile;
      selectUpload(option);
      const chainKey=[chainStyle,chain?.pattern,chain?.width,chain?.length,chain?.thickness,uploadId,source?'mesh':''].join('|');
      if (options!==registeredOptions) { registerNecklaceFonts(options); registeredOptions=options; }
      const family=necklaceFontFamily(latinFont,arabicFont,options), key=family+'|'+name;
      const neckCm=state.neckCm ?? referenceNeckCm, changedNeck=neckCm!==bustCm, changedName=key!==shownKey;
      if (requestedKey!==key) {
        requestedKey=key;
        const font='160px '+family;
        if (document.fonts && !document.fonts.check(font,name)) {
          host.dataset.letteringReady='pending';
          document.fonts.load(font,name).then(()=>{
            if (!dead && requestedKey===key) { host.dataset.letteringReady='ready'; shownKey=undefined; update(); }
          }).catch(()=>{if (!dead && requestedKey===key) host.dataset.letteringReady='fallback';});
        } else host.dataset.letteringReady='ready';
      }
      const changedSize=size!==shownSize;
      if (changedNeck) { resizeDisplayBust(bust,neckCm); bustCm=neckCm; }
      if (changedName) {
        profile=shapeName(stencil,name,family);
        if (!profile) return;
      }
      try {
        if (changedName || changedSize) {
          stopMovement();
          const next=makeNecklace(profile,metal,length,size,neckCm,chainStyle,chain??chainStyle,source);
          if (model) { display.remove(model); disposeNecklace(model); }
          display.add(next); model=next; shownKey=key; shownSize=size;
          host.dataset.latinFont=latinFont; host.dataset.arabicFont=arabicFont;
          host.dataset.modelName=name;
        } else if (length!==shownLength || changedNeck || chainKey!==shownChain) {
          stopMovement();
          animateLength(setNecklaceLength(model,metal,length,!changedNeck && state.view!=='pendant' && canMove(),neckCm,chainStyle,chain??chainStyle,source));
        } else if (state.view!==shownView) {
          stopMovement(true);
        }
      } catch(error) {
        if(!source)throw error;
        source=null;shownChain=undefined;reportUpload('error');update();return;
      }
      if(source && host.dataset.chainModel!=='ready')reportUpload('ready');
      if (state.metal!==shownMetal || state.finish!==shownFinish) {
        finishMetal(metal,state.metal,state.finish);
        shownMetal=state.metal; shownFinish=state.finish;
      }
      const view=state.view, fit=model.userData.fit;
      const onBody=view==='photo' || view==='camera';
      const photo=view==='camera' ? state.cameraFrame : view==='photo' ? state.photoFrame : null;
      stage.lockFront(onBody);
      usePhotoChain(model,!!photo,photo?.yaw||0);
      if(uploadKey&&!source){model.userData.chain.visible=false;if(model.userData.frontChain)model.userData.frontChain.visible=false;}
      turntable.visible=!onBody || !!photo;
      turntable.position.set(0,0,0); turntable.rotation.set(0,0,0);
      const extraDrop=Math.max(0,referenceNeckCm-neckCm)*.43;
      if (photo) {
        const unitsPerPixel=unit*neckWidthAtTape(neckCm)/photo.span;
        turntable.position.set((photo.cx-photo.width/2)*unitsPerPixel,(photo.height/2-photo.cy)*unitsPerPixel,0);
        turntable.rotation.set(0,photo.yaw||0,-photo.angle,'ZYX');
        display.position.set(0,0,0);
        stage.frame(photo.width*unitsPerPixel,photo.height*unitsPerPixel);
      } else if (view==='pendant') {
        turntable.rotation.x=-fit.tilt;
        display.position.copy(fit.centre).multiplyScalar(-1);
      } else {
        turntable.rotation.x=0;
        display.position.set(0,(view==='neck'?4.45:5)+extraDrop*.54,view==='neck'?-1.8:-1.45);
      }
      bust.visible=view==='neck';
      if (!onBody && (view!==shownView || changedNeck || (changedName && view==='pendant'))) {
        // Keep the camera fixed across lengths and sizes so their differences stay visible.
        const tall=view==='pendant' && profile.height>profile.width*.8;
        const wide=neckCm/Math.PI*1.28+3;
        const [width,height]=view==='neck' ? [Math.max(25,wide),21.2+extraDrop]
          : view==='whole' ? [Math.max(22.9+extraDrop,wide),Math.max(23.4+extraDrop,wide)] : [5.9,tall?6.8:3.8];
        stage.frame(width*unit,height*unit);
      }
      if (changedName || changedNeck || length!==shownLength || changedSize) {
        onFit?.({name,latinFont,arabicFont,neckCm,length,size,open:fit.gapCm>0});
      }
      host.dataset.chainStyle=chainStyle;
      host.dataset.chainPattern=model.userData.chainProfile.pattern;
      shownView=view; shownLength=length; shownChain=chainKey;
      stage.invalidate();
    });
  }
  update();
  return { update, retryChainModel(){if(!dead){selectUpload(state.necklaceOptions?.chainStyle?.[state.chainStyle],true);update();}}, showBack() { stage.lockFront(false); stage.turn('back'); }, dispose() {
    dead=true;uploadRequest++;source=null;reportUpload(''); cancelAnimationFrame(pending); stopMovement(); stage.dispose();
    if (model) disposeNecklace(model);
    bust.geometry.dispose(); bust.material.bumpMap.dispose(); bust.material.dispose(); metal.dispose(); stencil.width=stencil.height=1;
  } };
}
