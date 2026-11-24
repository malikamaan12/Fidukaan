function packingPreviewMarkup(locale,editable){
  const t=(en,ar)=>locale==='ar'?ar:en;
  return `<section class="packing-panel" data-packing-panel aria-label="${t('Gift box preview','معاينة صندوق الهدايا')}">
    <div class="packing-top"><h2>${t('Your box in 3D','صندوقك ثلاثي الأبعاد')}</h2>
      ${editable?`<div class="packing-modes" role="group" aria-label="${t('Preview mode','وضع المعاينة')}">
        <button type="button" data-packing-mode="rotate" aria-pressed="true">${t('Rotate','تدوير')}</button>
        <button type="button" data-packing-mode="arrange" aria-pressed="false">${t('Arrange','ترتيب')}</button></div>`:''}
    </div>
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
      <p class="packing-hint" data-packing-hint></p>
      ${editable?`<div class="packing-editor" data-packing-editor hidden>
        <label>${t('Piece to arrange','القطعة المراد ترتيبها')}<select data-packing-piece></select></label>
        <label>${t('Position in the box','الموضع داخل الصندوق')}<select data-packing-slot></select></label>
        <div class="packing-actions"><button type="button" data-packing-turn>${t('Turn piece 90°','دوّر القطعة ٩٠°')}</button>
        <button type="button" data-packing-auto>${t('Auto-arrange','ترتيب تلقائي')}</button></div></div>`:''}
      <div class="packing-notes">
        <details data-packing-read hidden><summary>${t('Read gift card','اقرأ بطاقة الهدية')}</summary><div class="packing-paper"><strong lang="en">Dukaan <span lang="ar">دكان</span></strong><p data-packing-message dir="auto"></p></div></details>
        <details data-packing-list hidden><summary>${t('Packing list','قائمة ترتيب القطع')}</summary><ol></ol></details>
      </div>
      <small data-packing-asset-warning hidden></small>
      <small class="packing-scale">${t('Layout preview. The studio will confirm the box size and fit.','معاينة لتوزيع القطع. يؤكّد الاستوديو مقاس الصندوق ومدى ملاءمته للمحتويات.')}</small>
      <span class="packing-announcement" role="status" aria-live="polite" data-packing-announcement></span>
    </div>
  </section>`;
}

function mountPackingPreview(host,locale,{saveLayout,loadArtwork,memory}={}){
  const Q=ServiceQuotes,ar=locale==='ar',t=(en,arabic)=>ar?arabic:en;
  const $=selector=>host.querySelector(selector),surface=$('[data-packing-surface]'),hint=$('[data-packing-hint]');
  const selectPiece=$('[data-packing-piece]'),selectSlot=$('[data-packing-slot]');
  const count=n=>n.toLocaleString(ar?'ar-QA-u-nu-arab':'en-GB');
  let stage,latest=null,selected=memory?.selected||'',arranging=Boolean(saveLayout&&memory?.arranging),dead=false,failed=false;
  let backend='',editNumber=0,optimistic=null,dataKey='',slotKey='';
  function positionLabel(slot){
    const row=count(Math.floor(slot/latest.plan.columns)+1),col=count(slot%latest.plan.columns+1);
    return t('Row '+row+', column '+col,'الصف '+row+'، العمود '+col);
  }
  function titleFor(p){
    if(p.key==='card')return t('Gift card','بطاقة الهدية');
    const line=latest.lines[p.line],name=Q.shopItems[line.sku].name[ar?1:0];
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
    hint.textContent=(failed?t('Use the position menu and packing list to review your layout.','استخدم قائمة المواضع وقائمة ترتيب القطع لمراجعة التوزيع.'):backend==='canvas'?t('Illustrated view. ','معاينة توضيحية. ')+instructions:instructions);
    if(pieces.some(p=>p.count>1))hint.textContent+=' '+t('Extra identical pieces are grouped in a stack marked with their quantity.','تُجمع النسخ الإضافية المتطابقة في مجموعة يظهر عليها عددها.');
    const modelKey=JSON.stringify([lines.map(l=>[l.sku,l.quantity]),pieces.map(p=>[p.key,p.count,p.slot,p.turn])]);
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
    $('[data-packing-list]').hidden=!pieces.length;
    syncStage();
  }
  function update(lines,box){
    const layout=optimistic||box.layout;
    latest={lines,packaging:box.packaging,message:box.message,plan:Q.giftPackingPlan(lines,box.message,layout)};
    refresh();
  }
  function arrange(value=true){
    if(!saveLayout)return;
    arranging=value;refresh();
  }
  function apply(layout){
    if(!saveLayout||!layout||!latest)return;
    const n=++editNumber;
    optimistic=layout;
    latest.plan=Q.giftPackingPlan(latest.lines,latest.message,layout);refresh();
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
    if(b.hasAttribute('data-packing-mode'))arrange(b.dataset.packingMode==='arrange');
    if(b.hasAttribute('data-camera'))stage?.command(b.dataset.camera);
    if(b.hasAttribute('data-packing-turn'))turn(selected);
    if(b.hasAttribute('data-packing-auto')&&latest)apply(Q.giftPackingLayout(Q.giftPackingPlan(latest.lines,latest.message)));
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
  return {update,arrange,dispose(){dead=true;stage?.dispose();}};
}
