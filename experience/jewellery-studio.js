import { Group, MeshPhysicalMaterial } from 'three';
import { mountProductStage } from './product-stage.js';
import { giftCanvasRenderer } from './gift-canvas.js';
import { necklaceDefaults, necklaceFontFamily, registerNecklaceFonts } from '../lib/necklace-options.js';
import { shapeName } from './name-outline.js';
import { makeDisplayBust, necklaceDisplayFrame, neckWidthAtTape, referenceNeckCm, resizeDisplayBust } from './necklace-fit.js';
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
  let frameWidth,frameHeight;
  function frame(width,height){frameWidth=width;frameHeight=height;stage.frame(width,height);}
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
      if (changedName) {
        profile=shapeName(stencil,name,family);
        if (!profile) return;
      }
      let lengthStep;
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
          lengthStep=setNecklaceLength(model,metal,length,!changedNeck && state.view!=='pendant' && canMove(),neckCm,chainStyle,chain??chainStyle,source);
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
      if(changedNeck || changedName || changedSize || length!==shownLength) {
        const bottom=fit.pendantBottom;
        if(lengthStep && bust.userData.bottom<bottom-3) {
          const step=lengthStep;
          lengthStep=p=>{step(p);if(p===1)resizeDisplayBust(bust,neckCm,bottom);};
        } else resizeDisplayBust(bust,neckCm,bottom);
        bustCm=neckCm;
      }
      const onBody=view==='photo' || view==='camera';
      const photo=view==='camera' ? state.cameraFrame : view==='photo' ? state.photoFrame : null;
      stage.lockFront(onBody);
      usePhotoChain(model,!!photo,photo?.yaw||0);
      if(uploadKey&&!source){model.userData.chain.visible=false;if(model.userData.frontChain)model.userData.frontChain.visible=false;}
      turntable.visible=!onBody || !!photo;
      turntable.position.set(0,0,0); turntable.rotation.set(0,0,0);
      if (photo) {
        const unitsPerPixel=unit*neckWidthAtTape(neckCm)/photo.span;
        turntable.position.set((photo.cx-photo.width/2)*unitsPerPixel,(photo.height/2-photo.cy)*unitsPerPixel,0);
        turntable.rotation.set(0,photo.yaw||0,-photo.angle,'ZYX');
        display.position.set(0,0,0);
        frame(photo.width*unitsPerPixel,photo.height*unitsPerPixel);
      } else if (view==='pendant') {
        turntable.rotation.x=-fit.tilt;
        display.position.copy(fit.centre).multiplyScalar(-1);
        frame(5.9*unit,(profile.height>profile.width*.8?6.8:3.8)*unit);
      } else if(!onBody && (!move || lengthStep)) {
        const layout=necklaceDisplayFrame(fit,neckCm,view==='neck'),w=layout.width*unit,h=layout.height*unit;
        if(lengthStep && shownView===view && frameWidth!==undefined) {
          const from=display.position.clone(),w0=frameWidth,h0=frameHeight,step=lengthStep;
          lengthStep=p=>{
            step(p);display.position.lerpVectors(from,layout.position,p);
            frame(w0+(w-w0)*p,h0+(h-h0)*p);
          };
        } else {display.position.copy(layout.position);frame(w,h);}
      }
      animateLength(lengthStep);
      bust.visible=view==='neck';
      if (changedName || changedNeck || length!==shownLength || changedSize) {
        onFit?.({name,latinFont,arabicFont,neckCm,length,size,open:fit.gapCm>0});
      }
      host.dataset.chainStyle=chainStyle;
      host.dataset.chainPattern=model.userData.chainProfile.pattern;
      host.dataset.chainLength=String(length);host.dataset.metal=state.metal;host.dataset.finish=state.finish;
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
