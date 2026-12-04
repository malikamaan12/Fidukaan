function shopDecorPage(shop){
  const t=studioText,Q=ServiceQuotes,p=Q.shopItems[shop.sku],s=shop.state.spec,d=s.decor;
  const fields=Q.fieldsFor('decor',{item:p.code});
  const options=(key,keys)=>Object.fromEntries(keys.map(k=>[k,fields[key].options[k]]));
  const select=(key,title,entries,value)=>`<label>${title}<select name="${key}">${shopOption(entries,value)}</select></label>`;
  return `<main class="shop-shell decor-studio" data-edition="decor">${shop.navigation()}<div class="shop-wrap">${shop.back()}<div class="decor-head"><h1>${esc(shopPair(shop.product.name))}</h1><p>${t('Set the dimensions, finish and display fitting for your piece.','حدّد أبعاد قطعتك وتشطيبها وطريقة عرضها.')}</p></div>
    ${workspaceNavigation([['decor-preview','Preview','المعاينة'],['decor-settings','Dimensions and finish','الأبعاد والتشطيب'],['decor-order','Price and quote','السعر وعرض السعر']])}
    <div class="decor-work"><section class="decor-stage" id="decor-preview"><canvas width="800" height="620" data-decor-canvas role="img"></canvas><p data-decor-caption></p><img src="${esc(shopListingImage(shop.product))}" alt="${esc(shopPair(shop.product.name))}"></section>
    <form data-decor-form class="decor-form" id="decor-settings"><fieldset><legend>${t('Dimensions','الأبعاد')}</legend><div class="decor-dimensions">${[[t('Width','العرض'),0],[t('Height','الارتفاع'),1],[t('Depth','العمق'),2]].map(([label,i])=>`<label>${label} (${t('mm','مم')})<input data-decor-mm="${i}" inputmode="numeric" dir="ltr" required value="${d.size[i]}"></label>`).join('')}</div></fieldset>
    <fieldset><legend>${t('Surface and display','السطح وطريقة العرض')}</legend><div class="decor-fields">${select('material',t('Material','الخامة'),options('material',['wood','acrylic','metal']),s.material)}${select('finish',t('Finish','التشطيب'),options('finish',['natural','painted','polished']),s.finish)}
    ${select('colour',t('Colour','اللون'),Q.decorColours,d.colour)}${select('display',t('Display fitting','طريقة العرض'),Q.decorFormats[shop.sku].options,d.display)}</div></fieldset>
    <label>${t('Inscription (optional)','كتابة على القطعة (اختياري)')}<input name="inscription" maxlength="80" dir="auto" value="${esc(d.text)}"></label>
    <label>${t('Design notes (optional)','ملاحظات التصميم (اختياري)')}<textarea name="designNote" dir="auto" maxlength="1200">${esc(s.designNote||'')}</textarea></label>
    <label id="decor-order">${t('Quantity','الكمية')}<input name="quantity" inputmode="numeric" maxlength="5" required value="${esc(shop.state.quantity)}"></label>${shop.priceMarkup()}
    <button type="submit" class="shop-btn">${shop.action()}</button></form></div></div>${footer()}</main>`;
}
function drawDecorPiece(canvas,sku,s,locale,product){
  const ctx=canvas.getContext('2d'),[W,H]=[canvas.width,canvas.height],d=s.decor,[width,height,depth]=d.size;
  ctx.clearRect(0,0,W,H);const background=ctx.createLinearGradient(0,0,W,H);background.addColorStop(0,'#f8f2e8');background.addColorStop(1,'#e7dee4');
  ctx.fillStyle=background;ctx.fillRect(0,0,W,H);
  const scale=Math.min(W*.68/width,H*.65/height),w=width*scale,h=height*scale,x=(W-w)/2,y=(H-h)/2;
  const offset=Math.min(39,Math.max(3,depth*scale*.28));
  const shade={wood:['#d6a66e','#a67548'],metal:['#c5bac1','#837885'],acrylic:['#d4e6e8','#90b5c0']}[s.material];
  const palette={cobalt:['#3951cc','#20379d'],sand:['#dfc6a1','#ac8a65'],coral:['#f08873','#be604e'],original:shade}[d.colour];
  ctx.save();ctx.translate(x,y);
  const polished=s.finish==='polished',paint=s.finish==='painted';
  function finish(path,near,far,thickness=offset,alpha=1){
    ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=far;
    ctx.shadowColor='#382a4742';ctx.shadowOffsetX=sku==='wall-piece'&&d.display==='standoff'?12:2;ctx.shadowOffsetY=sku==='wall-piece'&&d.display==='standoff'?18:7;ctx.shadowBlur=15;ctx.save();ctx.translate(thickness,-thickness*.38);ctx.fill(path);ctx.restore();
    ctx.shadowColor='transparent';for(let k=Math.ceil(thickness);k>=0;k--){ctx.save();ctx.translate(k,-k*.38);ctx.fill(path);ctx.restore();}
    const surface=ctx.createLinearGradient(0,0,w,h);surface.addColorStop(0,near);if(polished){surface.addColorStop(.37,near);surface.addColorStop(.50,'#ebe2dc');surface.addColorStop(.61,near);}surface.addColorStop(1,paint?near:far);
    ctx.fillStyle=surface;ctx.fill(path);ctx.save();ctx.clip(path);
    if(s.material==='wood'&&!paint){ctx.lineWidth=1.1;ctx.strokeStyle='#71402029';for(let j=0;j<35;j++){const yy=h*j/34;ctx.beginPath();ctx.moveTo(0,yy);ctx.bezierCurveTo(w*.24,yy+9,w*.65,yy-12,w,yy+2);ctx.stroke();}}
    ctx.restore();ctx.restore();
  }
  function arch(left,top,breadth,tall){
    const r=Math.min(breadth*.5,tall*.48),a=new Path2D();a.moveTo(left,top+tall);a.lineTo(left,top+r);
    a.bezierCurveTo(left,top-r*.33,left+breadth,top-r*.33,left+breadth,top+r);a.lineTo(left+breadth,top+tall);a.closePath();return a;
  }
  let textX=w*.5,textY=h*.5,textWidth=w*.74,textHeight=h*.10;
  if(sku==='desk-object'){
    const steps=11;
    for(let j=0;j<steps;j++){
      const u=j/(steps-1),radius=w*(.22+.28*Math.sin(u*Math.PI)),cy=h*(.91-u*.83),ry=Math.min(h*.075,radius*.21),tube=Math.min(h*.026,radius*.095);
      const ring=new Path2D();ring.ellipse(w*.5,cy,radius,ry,-.055,0,Math.PI*2);ring.ellipse(w*.5,cy-tube*.15,Math.max(.5,radius-tube),Math.max(.4,ry-tube*.60),-.055,0,Math.PI*2,true);
      finish(ring,palette[0],palette[1],Math.min(4,offset*.18));
    }
    textY=h*1.015;textWidth=w*.55;textHeight=h*.063;
    if(d.display==='plinth'||d.text){const base=new Path2D();base.roundRect(w*.16,h*.965,w*.68,h*.095,2);finish(base,palette[0],palette[1],Math.min(8,offset*.3));}
  }else if(sku==='wall-piece'){
    const outer=new Path2D();outer.moveTo(0,h);outer.lineTo(0,h*.44);outer.bezierCurveTo(0,-h*.145,w,-h*.145,w,h*.44);outer.lineTo(w,h);outer.lineTo(w*.915,h);outer.lineTo(w*.915,h*.44);outer.bezierCurveTo(w*.915,-h*.048,w*.085,-h*.048,w*.085,h*.44);outer.lineTo(w*.085,h);outer.closePath();
    const ring=new Path2D();ring.ellipse(w*.5,h*.49,w*.422,h*.405,0,0,Math.PI*2);ring.ellipse(w*.5,h*.435,w*.369,h*.339,0,0,Math.PI*2,true);
    finish(outer,palette[0],palette[1]);finish(ring,palette[0],palette[1],offset*.50);
    textY=h*.82;textWidth=w*.36;textHeight=h*.055;
  }else{
    const translucent=s.material==='acrylic'&&!paint;
    finish(arch(w*.20,0,w*.55,h*.96),palette[0],palette[1],offset*.35);
    finish(arch(w*.47,h*.28,w*.53,h*.7),d.colour==='original'?'#eba4af':palette[0],palette[1],offset*.3,translucent?.70:.97);
    finish(arch(0,h*.43,w*.49,h*.54),d.colour==='original'?'#737bc7':palette[0],palette[1],offset*.24,translucent?.82:1);
    const base=new Path2D();base.roundRect(-w*.01,h*.975,w*1.02,h*(d.display==='foot'?.070:.030),2);finish(base,palette[0],palette[1],offset*.2);
    textX=w*.245;textY=h*.78;textWidth=w*.40;textHeight=h*.093;
  }
  if(d.text){
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.direction=/[\u0600-\u06ff]/.test(d.text)?'rtl':'ltr';
    ctx.fillStyle=d.colour==='cobalt'?'#fff':'#30283a';ctx.shadowColor=d.colour==='cobalt'?'#222b60':'transparent';ctx.shadowBlur=1.5;
    ctx.font='600 '+Math.max(4,Math.min(35,textHeight))+'px "UV Arabic", Arial';ctx.fillText(d.text,textX,textY,textWidth);
  }
  ctx.restore();

  const i=locale==='ar'?1:0;canvas.setAttribute('aria-label',(product||ServiceQuotes.shopItems[sku]).name[i]+' · '+width+' × '+height+' × '+depth+' '+(i?'مم':'mm')+(d.text?' · '+d.text:''));
}
function bindShopDecor(host,shop){
  const form=host.querySelector('[data-decor-form]'),s=shop.state.spec,d=s.decor,t=studioText;
  function refresh(){
    const qty=shopCount(form.quantity.value);
    form.quantity.setCustomValidity(qty?'':shopFailure(Error('quantity')));
    let valid=!!qty;
    for(const el of form.querySelectorAll('[data-decor-mm]')){
      const v=shopDigits(el.value),n=Number(v),good=/^\d+$/.test(v)&&n>=5&&n<=2000;
      el.setCustomValidity(good?'':t('Enter 5 to 2,000 mm.','أدخل قياساً من ٥ إلى ٢٠٠٠ مم.'));el.setAttribute('aria-invalid',String(!good));
      if(good)d.size[Number(el.dataset.decorMm)]=n;else valid=false;
    }
    shop.state.quantity=form.quantity.value;
    s.material=form.material.value;s.finish=form.finish.value;s.designNote=form.designNote.value;
    d.colour=form.colour.value;d.display=form.display.value;d.text=form.inscription.value;
    shop.saveDraft();
    drawDecorPiece(host.querySelector('[data-decor-canvas]'),shop.sku,s,lang,shop.product);
    host.querySelector('[data-decor-caption]').textContent=t('Design preview','معاينة التصميم')+' · '+d.size.map(shopNumber).join(' × ')+t(' mm',' مم');
    if(valid)shop.price(s,qty);else host.querySelector('[data-shop-price]').textContent='—';
  }
  form.oninput=refresh;form.onchange=refresh;
  form.onsubmit=e=>{e.preventDefault();refresh();if(form.reportValidity())shop.save(s,shop.state.quantity,null);};
  refresh();
}
