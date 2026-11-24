const shopContact={name:'',email:'',details:''};
let shopSending=false,shopConfirmation='',shopSearch='',shopSort='featured';
function shopCard(sku){
  const Q=ServiceQuotes,p=Q.shopItems[sku],t=studioText;
  return `<article class="shop-card"><a href="#/shop/${sku}"><img src="${Q.shopImage(sku)}" alt="" loading="lazy" width="620" height="454"><div><small>${shopPair(Q.shopGroups[p.group])}</small><h3>${shopPair(p.name)}</h3><span>${t('From','ابتداءً من')} <bdi>${shopMoney(p.unit)}</bdi></span></div></a></article>`;
}
function shopProduct(sku){
  const Q=ServiceQuotes,p=Q.shopItems[sku],uv=Q.isUV(sku),t=studioText;
  return `<a class="shop-crumb" href="#/shop/collection/${p.group}">${shopPair(Q.shopGroups[p.group])}</a><section class="shop-detail"><img class="shop-detail-image" src="${Q.shopImage(sku)}" alt="${esc(shopPair(p.name))}"><div><h1>${shopPair(p.name)}</h1><p>${shopPair(p.description)}</p>
    ${uv?`<dl class="uv-facts"><div><dt>${t('Size','المقاس')}</dt><dd>${p.method==='round'?'Ø ':''}${p.size.map(shopNumber).join(' × ')} ${t('mm','مم')}</dd></div><div><dt>${t('Materials','الخامات')}</dt><dd>${p.materials.map(m=>shopPair(Q.uvStocks[m])).join(' / ')}</dd></div><div><dt>${t('Print method','طريقة الطباعة')}</dt><dd>${shopPair(Q.uvMethods[p.method])}</dd></div></dl>`:''}
    <div class="shop-price"><strong>${shopMoney(p.unit)}</strong> ${t('per piece','للقطعة')}<small>${t('Sample price, plus','سعر تقديري، يضاف إليه')} <bdi>${shopMoney(p.setup)}</bdi> ${t('setup per design.','لتجهيز كل تصميم.')}</small></div>
    <a class="shop-btn" href="${uv?uvPath(sku):p.editor}" data-customise>${uv?t('Design this print','صمّم هذه المطبوعة'):p.group==='decor'?t('Discuss this piece','استفسر عن هذه القطعة'):t('Personalise this item','خصّص هذه القطعة')}</a>
    <form class="shop-buy"><h2>${t('Request the catalogue version','اطلب نسخة الكتالوج')}</h2><label>${t('Quantity','الكمية')}<input name="quantity" inputmode="numeric" value="1" maxlength="5" required></label><label>${t('Item notes (optional)','ملاحظات القطعة (اختياري)')}<input name="note" dir="auto" maxlength="240"></label><button class="shop-btn light" type="submit">${t('Add to quote bag','أضف إلى سلّة عرض السعر')}</button><p class="shop-status" role="status"></p></form></div></section>`;
}
function shopCatalogue(group){
  const Q=ServiceQuotes,t=studioText;
  return `${group?`<a class="shop-crumb" href="#/shop">${t('All products','كل المنتجات')}</a><header class="shop-collection-head"><h1>${shopPair(Q.shopGroups[group])}</h1></header>`:`<section class="shop-hero"><div><h1>${t('Dukaan shop','متجر دكان')}</h1><p>${t('Prints, gifts and objects made to order in Qatar. Choose a piece, make it yours and request a quote.','مطبوعات وهدايا وقطع حسب الطلب في قطر. اختر قطعة وخصّصها ثم اطلب عرض سعر.')}</p><a class="shop-btn lime" href="${uvPath('acrylic-plaque')}">${t('Try the UV print studio','جرّب استوديو طباعة UV')} <span aria-hidden="true">↗</span></a></div><img src="shop-media/uv-collection.webp" alt="${t('Printed objects with glossy and textured finishes','قطع مطبوعة بتشطيبات لامعة وبارزة')}" fetchpriority="high"></section>`}
    <section class="shop-collection"><nav class="shop-filter" aria-label="${t('Product collections','مجموعات المنتجات')}">${[['',t('All products','كل المنتجات')],...Object.entries(Q.shopGroups).map(([k,v])=>[k,shopPair(v)])].map(([k,v])=>`<a ${k===(group||'')?'aria-current="page"':''} href="#/shop${k?'/collection/'+k:''}">${v}</a>`).join('')}</nav>
    <div class="shop-tools"><label>${t('Find a product','ابحث عن منتج')}<input type="search" id="shop-search" value="${esc(shopSearch)}" placeholder="${t('Name, material or product type','الاسم أو الخامة أو نوع المنتج')}"></label><label>${t('Sort by','الترتيب حسب')}<select id="shop-sort">${shopOption({featured:['Featured','مختارات'],price:['Price, low to high','السعر من الأقل'],name:['Product name','اسم المنتج']},shopSort)}</select></label></div><p class="shop-count" role="status"></p><div class="shop-grid"></div></section>
    <div class="shop-bespoke"><h2>${t('Have your own design?','لديك تصميم خاص؟')}</h2><a href="#/service/3d-printing/model">${t('Upload a 3D model','ارفع نموذجاً ثلاثي الأبعاد')} ↗</a><a href="#/contact/uv-printing">${t('Request a custom UV format','اطلب مقاساً خاصاً لطباعة UV')} ↗</a><a href="#/service/gifts">${t('Explore bespoke gifts','استكشف الهدايا المخصّصة')} ↗</a></div>`;
}
function shopPage(parts){
  const Q=ServiceQuotes,t=studioText,slug=parts[0],group=parts[1];
  let main;
  if(slug==='bag')main=`<a class="shop-crumb" href="#/shop">${t('Continue shopping','متابعة التسوّق')}</a><header class="shop-collection-head"><h1>${t('Your quote bag','سلّة عرض السعر')}</h1></header><div data-bag-body aria-live="polite"></div>`;
  else if(!slug||slug==='collection'&&Object.hasOwn(Q.shopGroups,group))main=shopCatalogue(group);
  else if(Q.isShopItem(slug))main=shopProduct(slug);
  else main=`<h1>${t('Product unavailable','المنتج غير متاح')}</h1><a class="shop-btn" href="#/shop">${t('Browse the shop','تصفّح المتجر')}</a>`;
  return `<main class="shop-shell" data-shop>${studioNavigation('#/shop/bag',t('Quote bag','سلّة عرض السعر'))}<div class="shop-wrap">${main}</div>${footer()}</main>`;
}
function mountShop(host,parts){
  const Q=ServiceQuotes,t=studioText,[slug,group]=parts;
  let dead=false,bag;
  const $=s=>host.querySelector(s);
  function catalogue(){
    const query=shopSearch.toLocaleLowerCase().trim(),shown=Object.keys(Q.shopItems).filter(k=>{
      const p=Q.shopItems[k];return (!group||group===p.group)&&[...p.name,...p.description,...Q.shopGroups[p.group],...(p.materials||[]).flatMap(m=>Q.uvStocks[m])].join(' ').toLocaleLowerCase().includes(query);
    });
    if(shopSort==='price')shown.sort((a,b)=>Q.shopItems[a].unit-Q.shopItems[b].unit);
    if(shopSort==='name')shown.sort((a,b)=>shopPair(Q.shopItems[a].name).localeCompare(shopPair(Q.shopItems[b].name),lang));
    $('.shop-grid').innerHTML=shown.map(shopCard).join('');
    $('.shop-count').textContent=shown.length?shopNumber(shown.length)+' '+t('products','منتجاً'):t('No products match. Try another word or collection.','لا توجد منتجات مطابقة. جرّب كلمة أو مجموعة أخرى.');
  }
  if($('#shop-search')){
    $('#shop-search').oninput=e=>{shopSearch=e.target.value;catalogue();};
    $('#shop-sort').onchange=e=>{shopSort=e.target.value;catalogue();};catalogue();
  }
  const buy=$('.shop-buy');
  if(buy){
    buy.onsubmit=async e=>{e.preventDefault();const quantity=shopCount(buy.quantity.value),status=buy.querySelector('[role=status]'),button=buy.querySelector('button');button.disabled=true;
      try{if(!quantity)throw Error('quantity');await saveShopLine({sku:slug,quantity,note:buy.note.value});shopConfirmation='';if(!dead){status.innerHTML=`${t('Added to your bag.','أضيفت إلى سلّتك.')} <a href="#/shop/bag">${t('View quote bag','اعرض سلّة عرض السعر')}</a>`;}}
      catch(err){if(!dead)status.textContent=shopFailure(err);}finally{if(!dead)button.disabled=false;}
    };
    if(Q.shopItems[slug].group==='decor')$('[data-customise]').onclick=()=>{const p=Q.shopItems[slug];draft={kind:'service',serviceCode:'decor',itemCode:p.code,goals:shopPair(p.name),quantity:shopCount(buy.quantity.value)||1};pendingFile=null;};
  }
  const holder=$('[data-bag-body]');
  function drawBag(message=''){
    if(dead||!holder)return;
    if(!bag.lines.length){holder.innerHTML=`<section class="shop-empty">${shopConfirmation?`<h2>${t('Quote requested','تم طلب عرض السعر')}</h2><p>${t('Your enquiry reference','الرقم المرجعي لطلبك')} <bdi>${esc(shopConfirmation)}</bdi></p>`:`<h2>${t('Your bag is empty','سلّتك فارغة')}</h2><p>${t('Choose products to collect them in one quote.','اختر منتجات واجمعها في عرض سعر واحد.')}</p>`}<a class="shop-btn" href="#/shop">${t('Explore products','تصفّح المنتجات')}</a></section>`;return;}
    let total=0;
    const rows=bag.lines.map(l=>{const p=Q.shopItems[l.sku],price=Q.unitPrice(l.sku,l.uvPlan),subtotal=l.quantity*price+p.setup;total+=subtotal;
      return `<article class="bag-line" data-line="${esc(l.id)}"><img src="${Q.shopImage(l.sku)}" alt=""><div><a class="bag-title" href="#/shop/${l.sku}">${shopPair(p.name)}</a>
        ${l.uvPlan?`<p>${shopPair(Q.uvStocks[l.uvPlan.material])} · ${shopPair(Q.uvFinishes[l.uvPlan.finish])} ${l.uvPlan.text?' · '+esc(l.uvPlan.text):''}${l.uvPlan.fileName?' · '+esc(l.uvPlan.fileName):''}</p><a class="shop-inline" href="${uvPath(l.sku,l.id)}">${t('Edit print design','عدّل تصميم الطباعة')}</a>`:''}
        <small><bdi>${shopMoney(price)}</bdi> ${t('per piece + setup','للقطعة + التجهيز')} <bdi>${shopMoney(p.setup)}</bdi></small><div class="bag-edit"><label>${t('Quantity','الكمية')}<input data-qty inputmode="numeric" maxlength="5" value="${l.quantity}" required></label><label>${t('Item notes','ملاحظات القطعة')}<input data-note dir="auto" maxlength="240" value="${esc(l.note)}"></label></div><button type="button" data-remove>${t('Remove item','حذف القطعة')}</button></div><strong data-line-total>${shopMoney(subtotal)}</strong></article>`;}).join('');
    holder.innerHTML=`<form class="bag-layout"><section class="bag-products">${rows}<a class="shop-inline" href="#/shop">${t('Add more products','أضف منتجات أخرى')}</a></section><section class="bag-checkout"><h2>${t('Request your quote','اطلب عرض السعر')}</h2><small>${t('Sample total incl. setup','تقدير شامل التجهيز')}</small><strong data-bag-total>${shopMoney(total)}</strong><p>${t('The team will confirm availability, artwork and delivery in your quote.','يؤكّد الفريق التوافر والتصميم والتوصيل في عرض السعر.')}</p>
      <label>${L().name}<input name="name" autocomplete="name" maxlength="150" dir="auto" value="${esc(shopContact.name)}" required></label><label>${L().email}<input name="email" type="email" autocomplete="email" dir="ltr" maxlength="254" value="${esc(shopContact.email)}" required></label><label>${t('Order notes (optional)','ملاحظات الطلب (اختياري)')}<textarea name="details" maxlength="5000" dir="auto">${esc(shopContact.details)}</textarea></label><button type="submit" class="shop-btn" ${shopSending?'disabled':''}>${t('Request quote','اطلب عرض سعر')}</button><p class="shop-status" role="status">${esc(message)}</p></section></form>`;
    const form=holder.querySelector('form'),rowsEls=[...form.querySelectorAll('[data-line]')];
    const status=form.querySelector('.shop-status');let writes=Promise.resolve(),problem=null;
    function snapshot(){return rowsEls.map(row=>({id:row.dataset.line,quantity:shopCount(row.querySelector('[data-qty]').value),note:row.querySelector('[data-note]').value.trim()}));}
    function updateTotals(){
      const inputs=snapshot();let subtotal=0,valid=true;
      inputs.forEach((l,i)=>{const old=bag.lines.find(x=>x.id===l.id),el=rowsEls[i];if(!old)return;
        el.querySelector('[data-qty]').setCustomValidity(l.quantity?'':shopFailure(Error('quantity')));
        const line=l.quantity==null?null:l.quantity*Q.unitPrice(old.sku,old.uvPlan)+Q.shopItems[old.sku].setup;
        el.querySelector('[data-line-total]').textContent=line==null?'—':shopMoney(line);if(line===null)valid=false;else subtotal+=line;
      });form.querySelector('[data-bag-total]').textContent=valid?shopMoney(subtotal):'—';
    }
    function saveEdits(){
      const inputs=snapshot();writes=writes.then(async()=>{
        if(problem)throw problem;
        const edits=inputs.filter(l=>l.quantity&&bag.lines.some(x=>x.id===l.id&&(x.quantity!==l.quantity||x.note!==l.note)));
        if(!edits.length)return;
        bag=await changeShopBag(lines=>{for(const l of edits){const row=lines.find(x=>x.id===l.id),old=bag.lines.find(x=>x.id===l.id);
          if(!row||row.stamp!==old.stamp)throw Error('stale');Object.assign(row,l,{stamp:crypto.randomUUID()});}});
      }).catch(err=>{problem=err;status.textContent=shopFailure(err);});return writes;
    }
    for(const row of rowsEls){for(const input of row.querySelectorAll('input')){input.oninput=()=>{updateTotals();saveEdits();};}
      row.querySelector('[data-remove]').onclick=async()=>{try{await writes;const id=row.dataset.line,stamp=bag.lines.find(x=>x.id===id)?.stamp;
        bag=await changeShopBag(lines=>{const pos=lines.findIndex(x=>x.id===id);if(pos<0||lines[pos].stamp!==stamp)throw Error('stale');lines.splice(pos,1);});drawBag();}
        catch(err){status.textContent=shopFailure(err);}};
    }
    for(const key of ['name','email','details'])form.elements[key].oninput=e=>shopContact[key]=e.target.value;
    form.onsubmit=async e=>{
      e.preventDefault();if(shopSending)return;await saveEdits();if(problem||shopSending)return;
      const order=bag,language=lang;shopSending=true;form.querySelector('[type=submit]').disabled=true;
      let submitted='';
      try{
        const current=await getShopBag(),shown=rowsEls.map(row=>row.dataset.line);
        if(current.revision!==order.revision||current.lines.length!==shown.length||current.lines.some((l,i)=>l.id!==shown[i])){
          bag=current;drawBag(t('Your bag changed on this device. Review the items and submit again.','تغيّرت سلّتك على هذا الجهاز. راجع القطع ثم أرسل الطلب مجدداً.'));return;
        }
        const data=new FormData();for(const k of ['name','email','details'])data.set(k,shopContact[k].trim());
        data.set('service','storefront');data.set('language',language);data.set('requestKey',order.revision);
        data.set('design',JSON.stringify({kind:'shop',serviceCode:'storefront',quoteScope:{lines:order.lines.map(shopLinePayload)}}));
        order.lines.forEach((l,i)=>{if(l.file)data.set('art-'+i,l.file,Q.uvAttachmentName(l.uvPlan));});
        const r=await fetch('/api/enquiries',{method:'POST',body:data});if(!r.ok)throw Error('send');const result=await r.json();submitted=result.id;shopConfirmation=submitted;
        bag=await changeShopBag(lines=>{for(const l of order.lines){const i=lines.findIndex(x=>x.id===l.id&&x.stamp===l.stamp);if(i>=0)lines.splice(i,1);}});
        Object.assign(shopContact,{name:'',email:'',details:''});
        if(!dead)drawBag(bag.lines.length?t('Quote requested','تم طلب عرض السعر')+' · '+submitted:'');
        else if(location.hash==='#/shop/bag')render();
      }catch(err){if(!dead)status.textContent=submitted?t('Enquiry received. Reference ','تم استلام الطلب. الرقم المرجعي ')+submitted:t('Your bag is saved. We could not submit the request. Please try again.','سلّتك محفوظة. تعذّر إرسال الطلب، حاول مجدداً.');}
      finally{shopSending=false;const live=document.querySelector('.bag-checkout [type=submit]');if(live)live.disabled=false;}
    };
  }
  if(holder)getShopBag().then(v=>{bag=v;drawBag();}).catch(e=>{if(!dead)holder.textContent=shopFailure(e);});
  return ()=>{dead=true;};
}
