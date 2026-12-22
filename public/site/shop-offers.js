// One feed for the whole storefront. Campaign edits and schedule boundaries
// reprice the current view without replacing form inputs or an unsaved design.
const DukaanOffers=(()=>{
  const Q=ServiceQuotes, t=(en,ar)=>studioText(en,ar);
  const cash=n=>shopMoney(n/100),pct=n=>(n/100)+'%';
  const tag='<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 3h9l10 10-9 9L3 12Z" stroke-linejoin="round"/><circle cx="8" cy="8" r="1.4"/></svg>';
  const read=k=>{try{return sessionStorage.getItem('dukaan-'+k)||'';}catch{return '';}};
  const remember=(k,v)=>{try{if(v)sessionStorage.setItem('dukaan-'+k,v);else sessionStorage.removeItem('dukaan-'+k);}catch{}};
  const incoming=new URL(location.href);
  if(incoming.searchParams.has('invite')){
    const id=incoming.searchParams.get('invite');
    if(/^[a-f0-9]{24}$/.test(id))remember('invite',id);
    incoming.searchParams.delete('invite');
    history.replaceState(history.state,'',incoming.pathname+incoming.search+incoming.hash);
  }
  let data={offers:[]},code=read('promo'),delta=0,pos=0,serial=0,refreshTimer,modal,way='',challenge='',joinEmail='',started=false,selected='';
  const current=()=>Date.now()+delta;
  const active=()=>data.offers.filter(o=>(!o.stop||current()<o.stop)&&o.locked!=='invitation'&&
    (o.audience!=='invited'||customer()||read('invite')));
  const customer=()=>data.member;
  const partnerCode=()=>/^DUK-[A-F0-9]{10}$/.test(shopReferralCode)?shopReferralCode:'';
  const validPartner=()=>!!data.partner&&data.checkedCode===partnerCode();
  function partnerChanged(){
    if(partnerCode()&&data.checkedCode!==partnerCode())background();
  }
  const audience={
    all:['Everyone','الجميع'],member:['Members','الأعضاء'],first:['First order','أول طلب'],affiliate:['Partner link','رابط شريك'],
    invited:['Invited friends','الأصدقاء المدعوون'],referrer:['Refer a friend','دعوة صديق']
  };
  const group=o=>shopPair(audience[o.audience]);
  const name=o=>esc(shopPair(o.name));
  const giftIcon='<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M4 12h16v9H4zM2.5 7.5h19V12h-19zM12 7v14M12 7.5Q2 8 5 3.5Q8 0 12 7.5Q16 0 19 3.5Q22 8 12 7.5Z"/></svg>';
  const gift=o=>o?.method==='delivery'&&o.target==='sku';
  const feeNote=()=>t('Delivery is confirmed on your quote before approval.','نؤكد رسوم التوصيل في عرض السعر قبل موافقتك.');
  function description(o){
    const {method:m}=o;
    const off=p=>t(pct(p)+' off','خصم '+pct(p));
    if(gift(o))return t('One selected piece free, including setup. Just pay delivery.','قطعة واحدة من المجموعة مجانًا مع التجهيز. ادفع التوصيل فقط.')+
      (o.maxOrder?t(' Valid on bags up to ',' للسلّات حتى ')+cash(o.maxOrder):'');
    if(m==='delivery')return t('First order free. Pay only '+cash(o.delivery)+' for delivery.','أول طلب مجانًا. ادفع فقط '+cash(o.delivery)+' للتوصيل.')+
      (o.maxOrder?t(' Valid on bags up to ',' للسلّات حتى ')+cash(o.maxOrder):'');
    if(m==='bundle')return t('Buy '+o.buy+', get '+o.get+' more at '+off(o.value),'اشترِ '+o.buy+' واحصل على '+o.get+' إضافية بخصم '+pct(o.value));
    if(m==='fixed')return t('Save '+cash(o.value),'وفّر '+cash(o.value));
    if(m==='percent')return off(o.value);
    return o.tiers.map(v=>{
      const at=m==='volume'?v.at+t('+ pcs','+ قطع'):cash(v.at);
      return t(at+' · '+off(v.bps),at+' · '+off(v.bps));
    }).join('   /   ');
  }
  function scope(o){
    if(o.target==='all')return t('All priced products','كل المنتجات المسعّرة');
    if(o.target==='collection')return o.keys.map(k=>shopPair(Q.shopGroups[k])).join(' · ');
    return o.keys.map(k=>shopListing(k)).filter(p=>p&&!p.comingSoon).map(p=>shopPair(p.name)).join(' · ');
  }
  function conditions(o){
    const terms=[scope(o)];
    if(o.method==='volume')terms.push(t('Quantity per product','الكمية لكل منتج'));
    if(o.method==='bundle')terms.push(o.mix?t('Mix eligible products','يمكن الجمع بين المنتجات المشمولة'):t('Same product','المنتج نفسه'),
      t('Lowest priced pieces discounted','الخصم على القطع الأقل سعرًا'),o.repeat?t('Repeats per set','يتكرر لكل مجموعة'):t('One set','مجموعة واحدة'));
    if(o.method!=='delivery')terms.push(o.setup?t('Includes setup','يشمل التجهيز'):t('Pieces only, before setup','سعر القطع قبل التجهيز'));
    if(o.minimum)terms.push(t('Minimum ','الحد الأدنى ')+cash(o.minimum));
    if(o.cap)terms.push(t('Save up to ','وفّر حتى ')+cash(o.cap));
    if(o.once)terms.push(t('One request per verified email','طلب واحد لكل بريد موثّق'));
    if(o.audience==='referrer'){
      const verify=o.referralEvent==='registered',m=customer();
      terms.push(t('Invite new friends using your personal link.','ادعُ أصدقاء جدد عبر رابطك الشخصي.'));
      if(!verify)terms.push(t('Each friend must request a quote while signed in and approve it.','يجب أن يطلب كل صديق عرض سعر أثناء تسجيل الدخول ثم يعتمده.'));
      terms.push((verify?t('Verified friends','الأصدقاء المسجّلون'):t('Friends with approved orders','أصدقاء بطلبات معتمدة'))+' '+shopNumber(m?(verify?m.registrations:m.friends):0)+' / '+shopNumber(o.referralGoal));
    }
    if(o.audience==='invited')terms.push(t('Register using a friend’s link.','سجّل عبر رابط صديق.'));
    if(o.audience==='affiliate')terms.push(t('Use an active partner link or code.','استخدم رابط شريك نشط أو رمزه.'));
    if(o.until||o.start!==null||o.days.length!==7){
      const date=new Intl.DateTimeFormat(lang==='ar'?'ar-QA':'en-GB',{timeZone:'Asia/Qatar',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(o.stop);
      terms.push(t('This window ends ','تنتهي هذه الفترة في ')+date+t(' Doha time',' بتوقيت الدوحة'));
    }
    return terms.map(esc).join(' · ');
  }
  async function api(body){
    const response=await fetch('/api/offers',{method:body?'POST':'GET',cache:'no-store',
      ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    return result;
  }
  async function refresh(nextCode=code){
    const ticket=++serial;
    clearTimeout(refreshTimer);
    try{
      const checkedCode=partnerCode();
      const feed=await api(nextCode||checkedCode?{action:'apply',code:nextCode,partnerCode:checkedCode}:null);
      if(ticket!==serial)return;
      const changed=data.hasCodes!==feed.hasCodes||JSON.stringify(data.member)!==JSON.stringify(feed.member)||
        JSON.stringify(data.offers)!==JSON.stringify(feed.offers)||data.partner!==feed.partner;
      data={...feed,checkedCode};delta=feed.now-Date.now();
      code=feed.matched?nextCode:'';remember('promo',code);
      if(!feed.member&&joinEmail&&way!=='verify')joinEmail='';
      update();
      if(changed&&modal?.open&&['list','gift'].includes(way)&&!modal.hasAttribute('aria-busy')){
        const typed=modal.querySelector('[name=coupon]')?.value,scroll=modal.scrollTop;
        const focused=document.activeElement===modal.querySelector('[name=coupon]');
        drawDialog();
        const input=modal.querySelector('[name=coupon]');
        if(typed&&input)input.value=typed;
        if(focused)input?.focus({preventScroll:true});
        modal.scrollTop=scroll;
      }
      refreshTimer=setTimeout(background,Math.max(1200,feed.refresh-feed.now+180));
      return feed;
    }catch(error){
      if(ticket===serial){
        refreshTimer=setTimeout(background,12000);
        update();
      }
      throw error;
    }
  }
  function background(){if(started&&!document.hidden)refresh().catch(()=>{});}
  document.addEventListener('visibilitychange',background);
  window.addEventListener('focus',()=>{if(!modal?.open)background();});
  const openProducts=o=>shopListings().filter(p=>Q.offerMatches(o,p));
  const visible=()=>active().filter(o=>openProducts(o).length);
  function display(){
    const anchor=document.querySelector('#app .ph-bar, #app [data-shop] .studio-nav, #app .shop-shell .studio-nav');
    if(!anchor||/^#\/(admin|partners)/.test(location.hash))return;
    let bar=document.querySelector('#app [data-offer-bar]');
    const deals=visible(),featured=deals.filter(o=>['ticker','both'].includes(o.placement));
    const welcome=!!read('invite')&&!customer();
    const inBag=location.hash==='#/shop/bag'||location.hash==='#/shop/build-a-box';
    if(!featured.length&&!deals.some(o=>o.placement==='popup'||o.coupon||inBag)&&!welcome&&!customer()&&!data.hasCodes){
      bar?.remove();return;
    }
    if(!bar){
      bar=document.createElement('div');bar.className='deal-bar';bar.dataset.offerBar='';
      anchor.after(bar);
      bar.addEventListener('click',e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.dataset.step){pos+=Number(b.dataset.step);display();bar.querySelector('[data-step="'+b.dataset.step+'"]')?.focus({preventScroll:true});}
        else open(b.dataset.mode||'list',b.dataset.allOffers);
      });
    }
    pos=featured.length?(pos+featured.length)%featured.length:0;
    const lead=featured[pos]||deals.find(o=>gift(o)&&o.placement==='popup');
    const title=welcome?t('A friend invited you to Dukaan.','وصلتك دعوة من صديق إلى دكان.'):lead?
      name(lead):customer()?t('Your rewards','مكافآتك'):t('Special offers','عروض خاصة');
    const content=`<button type="button" class="deal-lead" data-mode="${gift(lead)?'gift':'list'}" data-all-offers="${esc(lead?.id||'')}">${gift(lead)?giftIcon:tag}<span>${title}</span><u>${gift(lead)?t('Choose your gift','اختر هديتك'):t('View offers','اعرض العروض')}</u></button>`;
    const arrow=(step,label)=>featured.length>1?`<button type="button" data-step="${step}" aria-label="${label}">${step<0?'‹':'›'}</button>`:'';
    const html=arrow(-1,t('Previous offer','العرض السابق'))+content+arrow(1,t('Next offer','العرض التالي'));
    if(bar._label!==html){bar.innerHTML=html;bar._label=html;}
    const pop=deals.find(o=>['popup','both'].includes(o.placement)&&(!gift(o)||anchor.matches('.ph-bar'))&&!read('seen-'+o.id+'-'+o.revision));
    if(pop&&document.querySelector('#app .ph-bar, #app .marketplace')&&!document.querySelector('dialog[open]')&&!document.hidden&&
      !document.activeElement?.matches('input,textarea,select,[contenteditable]')){
      if(!gift(pop))for(const o of deals.filter(o=>!gift(o)&&['popup','both'].includes(o.placement)))remember('seen-'+o.id+'-'+o.revision,'yes');
      open(gift(pop)?'gift':'list',pop.id);
    }
  }
  function targetLink(o){
    const p=o.target==='sku'?openProducts(o)[0]:null;
    return p&&o.keys.length===1?'#/shop/'+encodeURIComponent(p.sku):o.target==='collection'&&o.keys.length===1?'#/shop/collection/'+o.keys[0]:'#/shop';
  }
  const shareURL=()=>location.origin+'/site/?lang='+lang+'&invite='+customer().invite+'#/shop';
  const button=(action,label,kind='')=>`<button type="button" class="deal-action ${kind}" data-do="${action}">${label}</button>`;
  function offerMarkup(o){
    let call=`<a class="deal-action" href="${targetLink(o)}">${t('Shop now','تسوّق الآن')}</a>`;
    if(o.locked==='join')call=button('join',t('Register or sign in','سجّل أو ادخل'));
    else if(o.locked==='share')call=button('share',t('Share with a friend','شارك مع صديق'));
    else if(o.audience==='affiliate'&&!validPartner())call=`<a class="deal-action" href="#/partners">${t('Partner account','حساب الشريك')}</a>`;
    if(gift(o))call=`<button type="button" class="deal-action" data-gift="${esc(o.id)}">${t('Choose your gift','اختر هديتك')}</button>`;
    const detail=esc(description(o));
    return `<article class="deal-ticket"><small>${group(o)}</small><h3>${name(o)}</h3>${name(o).toLowerCase().includes(detail.toLowerCase())?'':`<strong>${detail}</strong>`}
      <p>${conditions(o)}</p>${call}</article>`;
  }
  function drawGift(o,message){
    remember('seen-'+o.id+'-'+o.revision,'yes');
    const items=o.keys.map(shopListing).filter(p=>p&&Q.offerMatches(o,p));
    const registered=!o.locked;
    const choice=items.map(p=>`<a href="#/shop/${encodeURIComponent(p.sku)}" class="first-choice">
      <img ${shopPhotoAttrs(p,shopListingImage(p),'150px')} alt="" width="240" height="228">
      <span>${esc(shopPair(p.name))}</span></a>`).join('');
    modal.innerHTML=`<section class="first-panel">
      <div class="first-top"><span>${giftIcon}${name(o)}</span>${button('close','×','plain')}</div>
      <div class="deal-feedback" role="status">${esc(message)}</div>
      <h2 id="deal-heading">${registered?t('Choose your free print.','اختر قطعتك المجانية.'):t('Register and get your<br>first order <em>free.</em>','سجّل واحصل على<br>أول طلب <em>مجانًا.</em>')}</h2>
      <p>${t('Pick one piece below. <b>Just pay delivery.</b>','اختر قطعة واحدة أدناه. <b>ادفع التوصيل فقط.</b>')}</p>
      <div class="first-choices">${choice}</div>
      ${registered?'':button('join',t('Register or sign in','سجّل أو ادخل'),'first-register')}
      ${button('close',t('Keep exploring','واصل التصفّح'),'first-explore')}
      <small>${t('One gift on your first order after email verification. Setup included. Extra items are charged separately.','هدية واحدة في طلبك الأول بعد توثيق بريدك. التجهيز مشمول والإضافات برسوم.')}
      ${o.maxOrder?t(' Bag limit ',' الحد الأقصى للسلّة ')+cash(o.maxOrder)+'. ':''}${feeNote()}</small>
      <button class="first-more" type="button" data-do="list">${t('Offer details & account','تفاصيل العرض والحساب')}</button></section>`;
    modal.querySelector('[data-do=close]').ariaLabel=t('Close offer','أغلق العرض');
    modal.scrollTop=0;
  }
  function drawDialog(message=''){
    if(!modal?.open)return;
    const m=customer(),offers=visible().filter(o=>o.placement!=='quiet'||o.coupon||['#/shop/bag','#/shop/build-a-box'].includes(location.hash));
    const first=offers.findIndex(o=>o.id===selected);
    if(first>0)offers.unshift(...offers.splice(first,1));
    const showGift=way==='gift'&&first!==-1&&gift(offers[0]);
    modal.classList.toggle('first-dialog',showGift);
    if(showGift){drawGift(offers[0],message);return;}
    if(way==='gift')way='list';
    const list=way==='list',enter=way==='verify';
    const heading=list?t('Account & offers','الحساب والعروض'):enter?t('Check your email','تحقّق من بريدك'):t('Register or sign in','سجّل أو ادخل');
    const welcome=read('invite')&&!m;
    const member=m?`<section class="deal-member"><strong>${esc(m.name||'')}</strong> <bdi>${esc(m.email)}</bdi>
      ${m.marketing==='suppressed'?'':button('newsletter',m.marketing==='subscribed'?t('Unsubscribe from news & offers','إلغاء اشتراك الأخبار والعروض'):t('Email me Dukaan news & offers','أرسلوا لي أخبار دكان وعروضه بالبريد'),'plain')}
      <p>${t('Verified friends','الأصدقاء المسجّلون')} · ${shopNumber(m.registrations)}<br>${t('Friends with approved orders','أصدقاء بطلبات معتمدة')} · ${shopNumber(m.friends)}</p>
      <input aria-label="${t('Personal invite link','رابط الدعوة الشخصي')}" value="${esc(shareURL())}" readonly dir="ltr">
      <div>${button('share',t('Share link','شارك الرابط'))}${button('copy',t('Copy link','انسخ الرابط'),'plain')}${button('logout',t('Sign out','تسجيل الخروج'),'plain')}</div></section>`:
      `<div class="deal-join"><p>${welcome?t('Your friend invited you. Register here to link the invitation.','وصلك رابط صديق. سجّل هنا لربط الدعوة بحسابك.'):t('Register to get a personal invite link.','سجّل لتحصل على رابط دعوتك الشخصي.')}</p>${button('join',t('Register or sign in','سجّل أو ادخل'))}</div>`;
    const apply=code?`<div class="deal-code"><bdi>${esc(code)}</bdi> ${button('clear',t('Remove code','إزالة الرمز'),'plain')}</div>`:
      data.hasCodes?`<form data-coupon class="deal-code"><input aria-label="${t('Discount code','رمز الخصم')}" placeholder="${t('Discount code','رمز الخصم')}" dir="auto" name="coupon" required pattern="[A-Za-z0-9_\\-]{3,24}" maxlength="24"><button class="deal-action">${t('Apply','تطبيق')}</button></form>`:'';
    const content=list?`${welcome?member:''}${apply}${offers.map(offerMarkup).join('')}
      <p>${t('The best eligible offer applies automatically in the quote bag. Offers don’t combine.','يُطبّق أفضل عرض مؤهل تلقائيًا في سلّة عرض السعر. لا يمكن الجمع بين العروض.')}</p>
      ${welcome?'':member}<a href="#/partners" class="deal-partners">${t('Affiliate links & partner account','روابط التسويق وحساب الشريك')}</a>`:
      `<form data-member><p>${enter?t('Open the link in your email within 10 minutes or enter the code sent to ','افتح الرابط في بريدك خلال ١٠ دقائق أو أدخل الرمز المرسل إلى ')+esc(joinEmail):
        t('We’ll email a private link. Already registered? Use the same email to sign in.','سنرسل لك رابطًا خاصًا. إذا كنت مسجّلًا، استخدم البريد نفسه للدخول.')}</p>
       ${enter?'':`<label>${t('Your name','الاسم')}<input name="name" dir="auto" required autocomplete="name" maxlength="80" value="${esc(document.querySelector('.bag-checkout [name=name]')?.value||'')}"></label>`}
       <label>${enter?t('One-time code','رمز التحقق'):t('Email','البريد الإلكتروني')}
       ${enter?'<input name="pin" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" required dir="ltr">':
        `<input type="email" name="email" dir="ltr" required maxlength="254" autocomplete="email" value="${esc(joinEmail||document.querySelector('.bag-checkout [name=email]')?.value||'')}">`}</label>
       ${enter?'':`<label class="mail-choice"><input type="checkbox" name="newsletter"><span>${t('Email me Dukaan news, new prints and special offers. Optional. Unsubscribe anytime.','أرسلوا لي أخبار دكان ومنتجاته الجديدة وعروضه بالبريد. اختياري، ويمكنني الإلغاء في أي وقت.')}</span></label>`}
       <button class="deal-action">${enter?t('Verify email','تأكيد البريد'):t('Email me a link','أرسلوا لي الرابط')}</button>
       ${button(enter?'join':first!==-1&&gift(offers[0])?'gift':'list',enter?t('Change email or resend','تغيير البريد أو إعادة الإرسال'):t('Back','رجوع'),'plain')}
       <p>${studioAccess.privacy()}</p></form>`;
    modal.innerHTML=`<div class="deal-inner"><div class="deal-head">${tag}<h2 id="deal-heading">${heading}</h2>${button('close','×','plain')}</div>
      <div class="deal-feedback" role="status">${esc(message)}</div>${content}</div>`;
    modal.querySelector('[data-do=close]').ariaLabel=t('Close offers','إغلاق العروض');
    if(list)modal.scrollTop=0;
    if(!list)modal.querySelector('input')?.focus();
  }
  async function dialogAction(action,form){
    const info=modal.querySelector('[role=status]');
    if(!info||modal.hasAttribute('aria-busy'))return;
    if(action==='close'){modal.close();return;}
    if(['list','join','gift'].includes(action)){way=action;drawDialog();return;}
    modal.setAttribute('aria-busy','true');info.textContent=t('One moment…','لحظة…');
    try{
      if(action==='share'||action==='copy'){
        if(action==='share'&&navigator.share)await navigator.share({title:t('Dukaan','دكان'),url:shareURL()});
        else {await navigator.clipboard.writeText(shareURL());info.textContent=t('Link copied.','نُسخ الرابط.');return;}
        info.textContent='';return;
      }
      if(action==='coupon'||action==='clear'){
        const value=action==='clear'?'':form.elements.coupon.value.trim().toUpperCase();
        const result=await refresh(value);
        if(result?.matched)selected=result.offers.find(o=>o.coupon)?.id||'';
        drawDialog(value&&!result?.matched?t('This code is unavailable.','الرمز غير متاح.'):t('Your offers are updated.','حُدّثت عروضك.'));return;
      }
      if(action==='newsletter'){
        await api({action,enabled:customer().marketing!=='subscribed',language:lang});
        await refresh();drawDialog(t('Email preferences saved.','حُفظت تفضيلات البريد.'));return;
      }
      if(action==='logout')await api({action:'logout'});
      else if(way==='join'){
        joinEmail=form.elements.email.value.trim();
        challenge=(await api({action:'join',email:joinEmail,name:form.elements.name.value,newsletter:form.elements.newsletter.checked,invite:read('invite'),language:lang})).challenge;
        way='verify';drawDialog();return;
      }else if(way==='verify'){
        await api({action:'verify',challenge,code:form.elements.pin.value,invite:read('invite')});
        remember('invite','');joinEmail='';challenge='';
      }
      const returning=action!=='logout'&&active().some(o=>o.id===selected&&gift(o));
      way='list';await refresh();
      if(returning&&document.querySelector('#app .ph-bar'))way='gift';
      drawDialog(action==='logout'?t('Signed out.','تم تسجيل الخروج.'):t('Email verified.','تم تأكيد البريد.'));
    }catch(error){
      info.textContent=error.name==='AbortError'?'':({
        wait:t('Please wait before requesting another code.','انتظر قبل طلب رمز آخر.'),
        invalid_code:t('Incorrect or expired code. Check the digits or request another.','الرمز خاطئ أو منتهي. راجعه أو اطلب رمزًا جديدًا.'),
        email:t('Check your email address.','تحقّق من عنوان البريد.'),
        name:t('Enter your name using letters.','اكتب اسمك بالحروف.'),
        mail_unavailable:t('We couldn’t send your code. Try again later.','تعذّر إرسال الرمز. حاول لاحقًا.')
      })[error.message]||t('Couldn’t complete that. Please try again.','تعذّر إكمال العملية. حاول مجددًا.');
    }finally{modal?.removeAttribute('aria-busy');}
  }
  function open(mode='list',offerId=''){
    if(mode==='account')mode=customer()?'list':'join';
    selected=offerId;
    if(!modal){
      modal=document.createElement('dialog');modal.className='deal-dialog';modal.setAttribute('aria-labelledby','deal-heading');
      document.body.append(modal);
      modal.onclick=e=>{
        if(e.target===modal||e.target.closest('a')){modal.close();return;}
        const choice=e.target.closest('[data-gift]');
        if(choice){open('gift',choice.dataset.gift);return;}
        const button=e.target.closest('[data-do]');if(button)dialogAction(button.dataset.do);
      };
      modal.onsubmit=e=>{e.preventDefault();dialogAction(e.target.matches('[data-coupon]')?'coupon':'member',e.target);};
    }
    way=mode;if(!modal.open)modal.showModal();drawDialog();
    if(mode==='list'||mode==='gift')modal.querySelector('[data-do=close]').focus({preventScroll:true});
  }
  function preview(rows,packing=0,email=''){
    const matching=!email.trim()||email.trim().toLowerCase()===customer()?.email;
    const rules=active().filter(o=>matching||['all','affiliate'].includes(o.audience));
    return {...Q.priceOffers(rules,rows,packing,validPartner()),rules,packing};
  }
  function unitPrice(result,rows){
    const p=result?.promotion;
    if(!p||p.method==='delivery'||rows.length!==1||rows[0].quantity<2)return '';
    return cash(Math.round(p.total/rows[0].quantity))+' '+t('average per piece, including setup','متوسط سعر القطعة شامل التجهيز');
  }
  function goalMarkup(result,rows,canAdd=false){
    if(result.promotion?.method==='delivery')return '';
    const winner=result.promotion?.id;
    const goals=result.goals.filter(g=>{
      if(g.index===undefined)return !winner||g.offer.id===winner;
      const future=rows.map((r,i)=>i===g.index?{...r,quantity:r.quantity+g.at-g.value}:r);
      const best=Q.priceOffers(result.rules,future,result.packing,validPartner()).promotion;
      return best?.id===g.offer.id&&best.saving>(result.promotion?.saving||0);
    });
    const g=goals.find(v=>v.index!==undefined&&v.at-v.value===1)||goals[0];
    if(!g)return '';
    const gap=g.at-g.value,pieces=g.index!==undefined;
    const next=g.bps?pct(g.bps):name(g.offer);
    let label=pieces?t('Add '+gap+' more · '+next+' off','أضف '+gap+' أخرى · خصم '+next):
      t('Spend '+cash(gap)+' more for ','أضف '+cash(gap)+' لتحصل على ')+next;
    if(g.offer.method==='bundle'&&pieces)label=g.offer.get===1?
      t('Add '+gap+' more for '+next+' off the lowest priced piece','أضف '+gap+' للحصول على خصم '+next+' على القطعة الأقل سعرًا'):
      t('Add '+gap+' more for '+next+' off the '+g.offer.get+' lowest priced pieces','أضف '+gap+' للحصول على خصم '+next+' على '+g.offer.get+' من القطع الأقل سعرًا');
    return `<div class="deal-goal"><span>${label}</span><progress value="${g.value}" max="${g.at}" aria-label="${t('Progress to discount','التقدّم نحو الخصم')}"></progress>
      ${canAdd&&pieces?`<button type="button" data-deal-index="${g.index}" data-add="${gap}">+ ${gap} · ${esc(shopPair(rows[g.index].product.name))}</button>`:''}</div>`;
  }
  function summary(result,rows,canAdd,email=''){
    const p=result.promotion,m=customer();
    const unlock=active().filter(o=>['join','share'].includes(o.locked)).map(o=>({...o,locked:''}));
    const potential=Q.priceOffers(unlock,rows,result.packing).promotion;
    const explain=potential&&potential.total<result.total?active().find(o=>o.id===potential.id):null;
    const exceeded=active().find(o=>!o.locked&&o.method==='delivery'&&o.maxOrder&&result.subtotal>o.maxOrder&&rows.some(r=>Q.offerMatches(o,r.product)));
    const mismatch=m&&email.trim()&&email.trim().toLowerCase()!==m.email;
    return `${p?`<div class="deal-savings"><div>${t('Before discount','قبل الخصم')}<bdi>${cash(p.subtotal)}</bdi></div>
      <div><span>${name(p)}</span><bdi>−${cash(p.saving)}</bdi></div>${p.delivery?`<div>${t('Delivery','التوصيل')}<bdi>${cash(p.delivery)}</bdi></div>`:''}</div>`:''}
      ${p?.giftSku?`<div class="gift-review"><b>${t('1 free','قطعة مجانية')} · ${esc(shopPair(shopListing(p.giftSku)?.name||p.name))}</b>
        ${p.total?t('Extra pieces and packaging are charged separately.','الإضافات والتغليف برسوم منفصلة.'):t('Just pay delivery.','ادفع التوصيل فقط.')} ${feeNote()}
        <details><summary>${t('Delivery rates','رسوم التوصيل')}</summary>${p.zones.map(z=>`<div>${t('Up to '+z.km+' km','حتى '+z.km+' كم')} · ${cash(z.fee)}</div>`).join('')}${t('Further away · custom quote','للمسافات الأبعد · عرض سعر خاص')}</details></div>`:''}
      ${canAdd&&unitPrice(result,rows)?`<small>${unitPrice(result,rows)}</small>`:''}
      ${exceeded?`<small>${t('First order free applies to bags up to ','عرض الطلب الأول المجاني للسلّات حتى ')}${cash(exceeded.maxOrder)}</small>`:''}
      ${goalMarkup(result,rows,canAdd)}
      ${mismatch?`<small>${t('Use your verified email for member offers.','استخدم بريدك الموثّق للاستفادة من عروض الأعضاء.')}</small>`:''}
      ${explain?`<button type="button" class="deal-text" data-rewards="${explain.audience==='referrer'?'list':'join'}" data-offer-id="${esc(explain.id)}">${gift(explain)?t('Register to get one piece free','سجّل لتحصل على قطعة مجانًا'):name(explain)} →</button>`:''}
      ${data.hasCodes||m||visible().length?`<button type="button" class="deal-text" data-rewards="list">${data.hasCodes?t('Offers & discount codes','العروض ورموز الخصم'):t('View offers','اعرض العروض')}</button>`:''}`.trim();
  }
  function hint(product){
    const rules=active().filter(o=>(o.placement!=='quiet'||o.coupon)&&Q.offerMatches(o,product)&&o.locked!=='invitation');
    const o=rules.find(o=>o.method==='volume'||o.method==='bundle')||rules[0];
    if(gift(o))return `<span class="deal-hint gift-hint">${t('First print free · Just pay delivery','أول قطعة مجانًا · ادفع التوصيل فقط')}${o.locked==='join'?`<button type="button" class="deal-text" data-rewards="join" data-offer-id="${esc(o.id)}">${t('Register','سجّل')}</button>`:''}</span>`;
    return o?`<span class="deal-hint">${o.audience==='all'?'':esc(group(o))+' · '}${o.method==='bundle'||o.method==='delivery'?'':name(o)+' · '}${esc(description(o))}</span>`:'';
  }
  function update(){
    display();
    document.querySelectorAll('[data-deal-sku]').forEach(el=>{
      const p=shopListing(el.dataset.dealSku);if(p)el.innerHTML=hint(p);
    });
    window.dispatchEvent(new Event('dukaan-offers'));
  }
  function mount(page){
    modal?.close();started=page==='shop'||['','services','approach'].includes(page);
    if(!started){clearTimeout(refreshTimer);return;}
    display();background();
  }
  document.addEventListener('click',e=>{
    const link=e.target.closest('[data-rewards]');if(link)open(link.dataset.rewards,link.dataset.offerId);
  });
  window.addEventListener('focus',async()=>{
    if(!started||!modal?.open||way!=='verify'||modal.hasAttribute('aria-busy'))return;
    try{
      const feed=await refresh();
      if(feed?.member?.email===joinEmail.toLowerCase()&&way==='verify'){
        way='list';remember('invite','');joinEmail=challenge='';drawDialog(t('Email verified.','تم تأكيد البريد.'));
      }
    }catch{}
  });
  return {mount,preview,summary,description,conditions,group,hint,goalMarkup,unitPrice,refresh,partnerChanged,customer,feeNote,code:()=>code};
})();
