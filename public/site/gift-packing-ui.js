function packingPreviewMarkup(locale,editable){
  const t=(en,ar)=>locale==='ar'?ar:en;
  return `<section class="packing-panel" data-packing-panel aria-label="${t('Gift box preview','معاينة صندوق الهدايا')}">
    <div class="packing-top"><h2 data-packing-title>${t('Your box in 3D','صندوقك ثلاثي الأبعاد')}</h2>
      ${editable?`<div class="packing-modes" role="group" aria-label="${t('Preview mode','وضع المعاينة')}">
        <button type="button" data-packing-mode="rotate" aria-pressed="true">${t('Rotate','تدوير')}</button>
        <button type="button" data-packing-mode="arrange" aria-pressed="false">${t('Arrange','ترتيب')}</button></div>`:''}
    </div>
    ${giftParcelsMarkup(locale,editable)}
    <p class="packing-measure" data-packing-measure hidden></p>
    <div class="packing-surface" data-packing-surface tabindex="0" role="group" aria-label="${t('Gift box. Drag or use the arrow keys to rotate.','صندوق الهدايا. اسحب أو استخدم مفاتيح الأسهم لتدويره.')}"></div>
    <div class="packing-controls">
      <div class="packing-camera" role="group" aria-label="${t('Camera controls','التحكم في زاوية العرض')}">
        <button type="button" data-camera="left" aria-label="${t('Rotate box left','دوّر الصندوق إلى اليسار')}" title="${t('Rotate left','دوّر لليسار')}"><span aria-hidden="true">↶</span></button>
        <button type="button" data-camera="right" aria-label="${t('Rotate box right','دوّر الصندوق إلى اليمين')}" title="${t('Rotate right','دوّر لليمين')}"><span aria-hidden="true">↷</span></button>
        <button type="button" data-camera="top">${t('Top view','من الأعلى')}</button>
        <button type="button" data-camera="reset">${t('Reset view','إعادة العرض')}</button>
        <button type="button" data-camera="farther" aria-label="${t('Zoom out','تصغير')}">−</button>
        <button type="button" data-camera="closer" aria-label="${t('Zoom in','تكبير')}">+</button>
      </div>
      <section class="packing-fit" data-packing-fit hidden aria-label="${t('Box fit','ملاءمة الصندوق')}"><div aria-live="polite"><h3 data-fit-title></h3><p data-fit-count></p></div>
        <details data-fit-outside-list hidden><summary></summary><ul></ul></details>
        <p data-fit-advice hidden></p><button type="button" data-fit-upgrade hidden></button><button type="button" data-fit-split hidden></button></section>
      <p class="packing-hint" data-packing-hint></p>
      ${editable?`<div class="packing-editor" data-packing-editor hidden>
        <label>${t('Piece to arrange','القطعة المراد ترتيبها')}<select data-packing-piece></select></label>
        <label>${t('Position in the box','الموضع داخل الصندوق')}<select data-packing-slot></select></label>
        <div class="packing-actions"><button type="button" data-packing-turn>${t('Turn piece 90°','دوّر القطعة ٩٠°')}</button>
        <button type="button" data-packing-auto>${t('Auto-arrange','ترتيب تلقائي')}</button></div></div>`:''}
      <div class="packing-notes">
        <details data-packing-read hidden><summary>${t('Read gift card','اقرأ بطاقة الهدية')}</summary><div class="packing-paper"><img class="packing-signature" src="brand/dukaan-signature.svg?v=c50174e3897b" alt="${t('Dukaan','دكان')}"><span data-packing-card-to hidden></span><p data-packing-message dir="auto"></p></div></details>
        <details data-packing-list hidden><summary>${t('Packing list','قائمة ترتيب القطع')}</summary><ol></ol></details>
      </div>
      <small data-packing-asset-warning hidden></small>
      <small class="packing-scale">${t('Layout preview. The studio will confirm the box size and fit.','معاينة لتوزيع القطع. يؤكّد الاستوديو مقاس الصندوق ومدى ملاءمته للمحتويات.')}</small>
      <span class="packing-announcement" role="status" aria-live="polite" data-packing-announcement></span>
    </div>
  </section>`;
}

function mountPackingPreview(host,locale,{saveLayout,loadArtwork,memory,chooseSize,fitChanged,saveSplit,personalise,transferParcel,arrangeParcel}={}){
  const Q=ServiceQuotes,ar=locale==='ar',t=(en,arabic)=>ar?arabic:en;
  const $=selector=>host.querySelector(selector),surface=$('[data-packing-surface]'),hint=$('[data-packing-hint]');
  const selectPiece=$('[data-packing-piece]'),selectSlot=$('[data-packing-slot]');
  const count=n=>n.toLocaleString(ar?'ar-QA-u-nu-arab':'en-GB');
  let stage,latest=null,selected=memory?.selected||'',arranging=Boolean(saveLayout&&memory?.arranging),dead=false,failed=false;
  let backend='',editNumber=0,optimistic=null,dataKey='',slotKey='';
  let fitKey='',wholeFit,larger,splitOffer,parcelIndex=memory?.parcel||0,manifestKey='',validSplit=false;
  const parcels=mountGiftParcels($('[data-gift-parcels]'),locale,{
    navigate(index){setIndex(index);updateFit();refresh();},
    personalise,
    async transfer(request){
      if(transferParcel)return transferParcel(request);
      if(!saveSplit||!latest?.split)return {error:'save'};
      const result=Q.transferGiftPart(latest.lines,latest.orderPlan,latest.split,request);
      if(result.error)return result;
      await saveSplit(result.split||null,result.index,result.single,result.layout);
    }
  });
  const money=n=>new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR',maximumFractionDigits:2,minimumFractionDigits:0}).format(n);
  function setIndex(index){
    parcelIndex=index;
    if(memory)memory.parcel=parcelIndex;
  }
  function updateFit(){
    const {lines,orderPlan,box}=latest,fitBox=$('[data-packing-fit]'),measure=$('[data-packing-measure]');
    latest.plan=orderPlan;latest.message=box.message;latest.recipient=box.recipient||'';latest.packaging=box.packaging;latest.split=null;
    fitBox.hidden=measure.hidden=!box.size;
    if(!box.size){latest.fit=null;delete surface.dataset.boxIndex;parcels.update();return;}
    const key=JSON.stringify([box.size,lines.map(l=>[l.sku,l.quantity,Q.giftProductDimensions(l)]),orderPlan.pieces.map(p=>[p.key,p.slot,p.turn])]);
    if(key!==fitKey){
      fitKey=key;wholeFit=Q.fitGiftBox(lines,orderPlan,box.size);
      larger=wholeFit.packed<wholeFit.total?Q.nextGiftBox(lines,orderPlan,box.size):null;
      splitOffer=wholeFit.packed<wholeFit.total&&!larger?Q.suggestGiftSplit(lines,orderPlan):null;
    }
    let fit=wholeFit,size=box.size;
    const split=box.split?Q.readGiftSplit(box.split,orderPlan):null;
    if(split){
      const validationKey=key+JSON.stringify(split.groups.map(g=>[g.size,g.parts,g.positions]));
      if(validationKey!==manifestKey){manifestKey=validationKey;validSplit=Q.giftSplitFits(lines,orderPlan,split);}
      setIndex(Math.min(parcelIndex,Q.splitBoxCount(split)-1));
      const {group}=Q.splitBoxAt(split,parcelIndex);
      latest.plan=Q.parcelPlan(orderPlan,group.parts,group.positions);latest.split=split;
      Object.assign(latest,Q.giftParcelDetails(box,parcelIndex));
      size=group.size;fit=Q.fitGiftBox(lines,latest.plan,size);
      surface.dataset.boxIndex=String(parcelIndex);
    }else{
      delete surface.dataset.boxIndex;
    }
    $('[data-packing-title]').textContent=split?t('Your boxes in 3D','صناديقك ثلاثية الأبعاد'):t('Your box in 3D','صندوقك ثلاثي الأبعاد');
    measure.hidden=!!split;
    latest.fit=fit;
    const plan=latest.plan,name=Q.giftBoxSizes[size].name[ar?1:0];
    const detailsForBox={packaging:latest.packaging,recipient:latest.recipient,message:latest.message};
    parcels.update({split,index:parcelIndex,lines,plan:orderPlan,packaging:box.packaging,message:box.message,details:detailsForBox});
    const excluded=fit.total-fit.packed,mode=!lines.length?'empty':excluded?'over':'fits';
    const costs=Q.giftBoxEstimate(lines,box.packaging,box.size,split);
    const offer=!split&&larger?{size:larger,price:Q.giftBoxPrice(box.packaging,larger),delta:Q.giftBoxPrice(box.packaging,larger)-costs.packing}:null;
    measure.textContent=name+' · '+Q.giftBoxDimensionsLabel(size,locale)+' · '+t('inside','من الداخل');
    fitBox.dataset.fitState=mode;
    const heading=mode==='empty'?t('Your box is ready to fill','صندوقك جاهز لإضافة الهدايا'):mode==='fits'?(split?t('Everything fits in this box','كل القطع المخصّصة لهذا الصندوق تتّسع فيه'):t('Everything fits','الصندوق يتّسع لكل المحتويات')):t('This box needs more room','هذا الصندوق لا يتّسع لكل المحتويات');
    const title=$('[data-fit-title]');if(title.textContent!==heading)title.textContent=heading;
    const details=mode==='empty'?t('Add a piece to check its fit.','أضف قطعة للتحقق من ملاءمة المقاس.'):
      t('Packed '+count(fit.packed)+' of '+count(fit.total),'داخل الصندوق '+count(fit.packed)+' من '+count(fit.total))+
      (latest.message.trim()?t(' · gift card included',' · تشمل القطع بطاقة الهدية') : '');
    const caption=$('[data-fit-count]');if(caption.textContent!==details)caption.textContent=details;
    const outside=$('[data-fit-outside-list]');
    outside.hidden=!excluded;
    if(excluded){
      const groups=new Map(),byKey=new Map(plan.pieces.map(p=>[p.key,p]));
      for(const item of fit.outside){
        const p=byKey.get(item.key),id=p.line+'-'+item.reason;
        const row=groups.get(id)||{name:p.key==='card'?t('Gift card','بطاقة الهدية'):shopLineProduct(lines[p.line]).name[ar?1:0],count:0,reason:item.reason};
        row.count+=item.count;groups.set(id,row);
      }
      outside.querySelector('summary').textContent=t('Outside the box','خارج الصندوق')+' ('+count(excluded)+')';
      const reasons={height:t('above the lid','يتجاوز ارتفاع الغطاء'),dimensions:t('too wide or long','يتجاوز العرض أو الطول'),space:t('needs more space','يحتاج إلى مساحة إضافية')};
      outside.querySelector('ul').replaceChildren(...Array.from(groups.values(),r=>{
        const li=document.createElement('li');li.textContent=r.name+' × '+count(r.count)+' · '+reasons[r.reason];return li;
      }));
    }
    const proposed=split||splitOffer,boxCount=proposed?Q.splitBoxCount(proposed):1;
    let action='',advice='',splitAction='';
    if(proposed){
      const boxCosts=split?costs:Q.giftBoxEstimate(lines,box.packaging,box.size,proposed);
      const sizes=Object.entries(Q.boxSizeCounts(proposed)).map(([s,qty])=>count(qty)+' × '+Q.giftBoxSizes[s].name[ar?1:0]).join(ar?'، ':', ');
      splitAction=t('Split into '+count(boxCount)+' boxes',boxCount===2?'وزّع الهدايا على صندوقين':'وزّع الهدايا على عدة صناديق ('+count(boxCount)+')');
      advice=t('Box sizes · ','مقاسات الصناديق · ')+sizes+t(' · packaging ',' · التغليف ')+money(boxCosts.packing)+t(' · combined sample total ',' · الإجمالي التقديري لكل الصناديق ')+money(boxCosts.total);
    }else if(offer){
      const newName=Q.giftBoxSizes[larger].name[ar?1:0];
      action=t('Use '+newName,'اختر صندوقاً بمقاس '+newName)+' · +'+money(offer.delta);
      advice=t(newName+' fits the full selection. Packaging ','صندوق بمقاس '+newName+' يتّسع لكل المحتويات. سعر التغليف ')+money(offer.price)+
        t(' · new sample total ',' · الإجمالي التقديري الجديد ')+money(costs.total+offer.delta);
    }else if(excluded)advice=t('We couldn’t fit everything into a standard size. Edit a design, reduce quantities or remove an item to request one box.','لم نجد مقاساً متاحاً يتّسع لكل المحتويات. عدّل التصميم أو قلّل الكمية أو احذف قطعة لطلب صندوق واحد.');
    const offerText=$('[data-fit-advice]');offerText.textContent=advice;offerText.hidden=!advice;
    const button=$('[data-fit-upgrade]');button.hidden=!offer||!chooseSize;button.textContent=action;
    const splitButton=$('[data-fit-split]');splitButton.hidden=!!split||!splitOffer||!saveSplit;splitButton.textContent=splitAction;
    fitChanged?.({mode:split&&!validSplit?'over':mode,name,heading,details,advice,action,offer,costs,size:box.size,packaging:box.packaging,split,splitOffer:split?null:splitOffer,splitAction,boxCount,index:parcelIndex,detailsForBox,visibleSize:size});
    $('.packing-scale').textContent=t('Sample product and box dimensions. The fit check allows space for tissue and the lid.','الأبعاد تقديرية للقطع والصندوق، ويشمل فحص المقاس مساحة لورق التغليف وإغلاق الغطاء.');
    if(lines.some(line=>line.sku==='catalogue-print'))$('.packing-scale').textContent+=' '+t('Sculptural catalogue items appear as photo blocks sized to their selected dimensions.','تظهر القطع المنحوتة من الكتالوج ككتل مصوّرة بالأبعاد المختارة.');
  }
  function positionLabel(slot){
    const row=count(Math.floor(slot/latest.plan.columns)+1),col=count(slot%latest.plan.columns+1);
    return t('Row '+row+', column '+col,'الصف '+row+'، العمود '+col);
  }
  function titleFor(p){
    if(p.key==='card')return t('Gift card','بطاقة الهدية');
    const line=latest.lines[p.line],name=shopLineProduct(line).name[ar?1:0];
    if(p.count>1)return name+' · '+t('Stack of ','مجموعة من ')+count(p.count);
    return line.quantity>1?name+' · '+t('piece ','قطعة ')+count(p.copy+1):name;
  }
  function syncStage(){if(latest)stage?.update({...latest,arranging,selected});}
  function select(key){
    selected=key;if(memory)memory.selected=key;
    const piece=latest?.plan.pieces.find(p=>p.key===key);
    if(selectPiece&&piece){selectPiece.value=key;selectSlot.value=String(piece.slot);}
    syncStage();
  }
  function refresh(){
    if(!latest)return;
    const {lines,plan,message}=latest,pieces=plan.pieces;
    if(!pieces.some(p=>p.key===selected))selected=pieces[0]?.key||'';
    if(memory){memory.selected=selected;memory.arranging=arranging;}
    for(const b of host.querySelectorAll('[data-packing-mode]'))b.setAttribute('aria-pressed',String((b.dataset.packingMode==='arrange')===arranging));
    const editor=$('[data-packing-editor]');
    if(editor)editor.hidden=!arranging||!pieces.length;
    $('.packing-camera').hidden=arranging||failed;
    host.dataset.mode=arranging?'arrange':'rotate';
    surface.setAttribute('aria-label',arranging?t('Packing tray. Use arrow keys to move the selected piece and R to turn it.','صينية الترتيب. حرّك القطعة بالأسهم ودوّرها بمفتاح R.'):t('Gift box. Drag or use arrow keys to rotate.','صندوق الهدايا. اسحب أو استخدم الأسهم لتدويره.'));
    const instructions=arranging?(pieces.length?t('Drag a piece into a space, or use the position menu. Pieces swap when you choose an occupied space.','اسحب القطعة إلى موضع أو اختره من القائمة. تتبادل القطعتان مكانيهما عند اختيار موضع مشغول.'):t('Add an item or write a gift card to start arranging.','أضف قطعة أو اكتب بطاقة هدية لتبدأ الترتيب.')):t('Drag to turn the open box.','اسحب لتدوير الصندوق المفتوح.');
    const fitInstructions=latest.fit&&!arranging?t('Drag to rotate. Pieces can turn or stack to fit.','اسحب للتدوير. قد تُدار القطع أو تُرصّ لتناسب الصندوق.') :instructions;
    hint.textContent=(failed?t('Use the position menu and packing list to review your layout.','استخدم قائمة المواضع وقائمة ترتيب القطع لمراجعة التوزيع.'):backend==='canvas'?t('Illustrated view. ','معاينة توضيحية. ')+fitInstructions:fitInstructions);
    if(pieces.some(p=>p.count>1))hint.textContent+=' '+t('Extra identical pieces are grouped in a stack marked with their quantity.','تُجمع النسخ الإضافية المتطابقة في مجموعة يظهر عليها عددها.');
    const modelKey=JSON.stringify([lines.map(l=>[shopLineSku(l),l.product?.revision||0,l.quantity]),pieces.map(p=>[p.key,p.count,p.slot,p.turn])]);
    if(modelKey!==dataKey){
      dataKey=modelKey;
      if(selectPiece)selectPiece.replaceChildren(...pieces.map(p=>new Option(titleFor(p),p.key)));
      $('[data-packing-list] ol').replaceChildren(...pieces.map(p=>{
        const li=document.createElement('li');
        li.textContent=titleFor(p)+' · '+positionLabel(p.slot)+(p.turn?' · '+count(p.turn)+'°':'');return li;
      }));
    }
    const gridKey=plan.columns+'x'+plan.rows;
    if(selectSlot&&slotKey!==gridKey){
      slotKey=gridKey;selectSlot.replaceChildren(...Array.from({length:plan.columns*plan.rows},(_,slot)=>new Option(positionLabel(slot),String(slot))));
    }
    const piece=pieces.find(p=>p.key===selected);
    if(selectPiece&&piece){selectPiece.value=selected;selectSlot.value=String(piece.slot);}
    $('[data-packing-read]').hidden=!message.trim();$('[data-packing-message]').textContent=message;
    const cardTo=$('[data-packing-card-to]');cardTo.hidden=!latest.recipient;
    cardTo.textContent=t('To ','إلى ')+latest.recipient;
    $('[data-packing-list]').hidden=!pieces.length;
    syncStage();
  }
  function update(lines,box){
    const layout=optimistic||box.layout;
    latest={lines,box,packaging:box.packaging,orderPlan:Q.giftPackingPlan(lines,box.message,layout)};
    updateFit();refresh();
  }
  function arrange(value=true){
    if(!saveLayout)return;
    arranging=value;refresh();
  }
  function apply(layout){
    if(!saveLayout||!layout||!latest)return;
    if(latest.split){
      const split=Q.setGiftParcelLayout(latest.lines,latest.orderPlan,latest.split,parcelIndex,layout.positions);
      if(!split){
        $('[data-packing-announcement]').textContent=t('This arrangement needs more space. Try a different position.','يحتاج هذا الترتيب إلى مساحة إضافية. جرّب موضعاً آخر.');refresh();return;
      }
      latest.box={...latest.box,split};updateFit();refresh();
      if(arrangeParcel)arrangeParcel(parcelIndex,layout.positions).catch(()=>{});
      else saveSplit(split,null).catch(()=>{});
      return;
    }
    const orderPlan=Q.giftPackingPlan(latest.lines,latest.box.message,layout);
    const n=++editNumber;
    optimistic=layout;latest.orderPlan=orderPlan;updateFit();refresh();
    const p=latest.plan.pieces.find(piece=>piece.key===selected);
    if(p)$('[data-packing-announcement]').textContent=titleFor(p)+' · '+positionLabel(p.slot)+' · '+count(p.turn)+'°';
    Promise.resolve(saveLayout(layout)).catch(()=>{}).finally(()=>{if(editNumber===n)optimistic=null;});
  }
  function move(key,slot){
    const p=latest?.plan.pieces.find(piece=>piece.key===key);
    if(p&&p.slot!==slot)apply(Q.moveGiftPiece(latest.plan,key,slot,p.turn));
  }
  function turn(key){
    const p=latest?.plan.pieces.find(piece=>piece.key===key);
    if(p)apply(Q.moveGiftPiece(latest.plan,key,p.slot,(p.turn+90)%360));
  }
  if(selectPiece){
    selectPiece.onchange=()=>select(selectPiece.value);
    selectSlot.onchange=()=>move(selected,Number(selectSlot.value));
  }
  host.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-fit-upgrade')&&larger&&chooseSize)chooseSize(larger);
    if(b.hasAttribute('data-fit-split')&&splitOffer&&saveSplit){
      saveSplit(splitOffer,0).then(()=>{if(!dead)$('[data-parcel-position]').focus();}).catch(()=>{});
    }
    if(b.hasAttribute('data-packing-mode'))arrange(b.dataset.packingMode==='arrange');
    if(b.hasAttribute('data-camera'))stage?.command(b.dataset.camera);
    if(b.hasAttribute('data-packing-turn'))turn(selected);
    if(b.hasAttribute('data-packing-auto')&&latest){
      const initial=latest.split?Q.parcelPlan(latest.orderPlan,Q.splitBoxAt(latest.split,parcelIndex).group.parts):Q.giftPackingPlan(latest.lines,latest.box.message);
      apply(Q.giftPackingLayout(initial));
    }
  });
  import('./interactive/gift-packing.js').then(engine=>{
    if(dead)return;
    stage=engine.mountPackingStage(surface,{
      locale,select,drop:move,rotatePiece:turn,loadArtwork,cameraState:memory?.camera,
      viewChanged:camera=>{if(memory)memory.camera=camera;},
      backendChanged:mode=>{backend=mode;if(latest)refresh();},
      assetWarning:count=>{
        const warning=$('[data-packing-asset-warning]');warning.hidden=!count;
        warning.textContent=count?t('Some details could not be loaded. Open the individual item to check its design.','تعذّر تحميل بعض التفاصيل. افتح القطعة لمراجعة تصميمها.'):'';
      }
    });
    refresh();
  }).catch(()=>{if(!dead){failed=true;surface.dataset.renderer='list';refresh();}});
  return {update,arrange,setIndex,showBox(index){setIndex(index);if(latest){updateFit();refresh();}},dispose(){dead=true;stage?.dispose();}};
}
