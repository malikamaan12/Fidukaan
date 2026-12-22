// Loaded with the private team workspace. The API checks staff access on every request.
const OfferManager=(()=>{
  const t=(a,b)=>studioText(a,b), Q=ServiceQuotes, endpoint='/api/admin/offers';
  const methods={
    spend:['Spend thresholds','خصم حسب قيمة الطلب'],volume:['Quantity breaks','خصم حسب الكمية'],
    bundle:['Buy X, get Y','اشترِ واحصل على المزيد'],delivery:['First order free','أول طلب مجانًا'],
    percent:['Percentage off','خصم بنسبة مئوية'],fixed:['Fixed QAR saving','خصم بمبلغ ثابت']
  };
  const audiences={
    all:['Everyone','الجميع'],member:['Verified members','الأعضاء الموثّقون'],first:['First order only','الطلب الأول فقط'],
    invited:['Members who joined by invitation','أعضاء سجّلوا بدعوة'],referrer:['Members with referrals','أعضاء لديهم إحالات'],
    affiliate:['Customers with a partner code','عملاء برمز شريك']
  };
  const placements={ticker:['Ticker','شريط'],popup:['Popup','نافذة'],both:['Ticker and popup','شريط ونافذة'],quiet:['Bag only','في السلّة فقط']};
  const targets={all:['All products','كل المنتجات'],collection:['Selected collections','مجموعات محددة'],sku:['Selected products','منتجات محددة']};
  const states={draft:['Draft','مسودة'],frozen:['Frozen','مجمّد'],live:['Live','نشط'],ended:['Ended','انتهى'],scheduled:['Scheduled','مجدول'],full:['Limit reached','اكتمل العدد']};
  const weekdays=[['Sun','الأحد'],['Mon','الاثنين'],['Tue','الثلاثاء'],['Wed','الأربعاء'],['Thu','الخميس'],['Fri','الجمعة'],['Sat','السبت']];
  const defaults={placement:'ticker',audience:'all',method:'percent',target:'all',keys:[],from:0,until:0,start:null,end:null,days:[0,1,2,3,4,5,6],
    cap:0,limit:0,minimum:0,delivery:0,maxOrder:0,referralGoal:1,referralEvent:'approved',code:'',setup:false,once:false,value:1000,buy:1,get:1,mix:false,repeat:true};
  const levels=()=>[{at:10000,bps:1000},{at:20000,bps:2500}];
  const quantity=()=>[{at:3,bps:1000},{at:5,bps:1500},{at:10,bps:2500}];
  const presets=[
    {name:['Spend more, save more','وفّر أكثر مع كل طلب'],method:'spend',tiers:levels(),setup:true},
    {name:['First print free','أول قطعة مجانًا'],method:'delivery',target:'sku',audience:'first',once:true,placement:'both'},
    {name:['Buy one, get the next 50% off','اشترِ قطعة واحصل على الثانية بنصف السعر'],method:'bundle',value:5000},
    {name:['Buy more, pay less','اشترِ أكثر وادفع أقل'],method:'volume',tiers:quantity()},
    {name:['Register for 10% off','سجّل واحصل على خصم ١٠٪'],audience:'member',placement:'both',once:true},
    {name:['Refer a friend, save QAR 25','ادعُ صديقًا ووفّر ٢٥ ر.ق.'],method:'fixed',value:2500,audience:'referrer',once:true,minimum:10000},
    {name:['A welcome gift from a friend','هدية ترحيبية من صديق'],audience:'invited',once:true},
    {name:['10% off with a partner link','خصم ١٠٪ عبر رابط شريك'],audience:'affiliate'},
    {name:['Eid gift offer','عرض هدايا العيد'],value:1500,placement:'both'}
  ];
  const dateInput=ms=>ms?new Date(ms+10800000).toISOString().slice(0,16):'';
  const clockInput=m=>m==null?'':String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const dateLabel=ms=>ms?new Intl.DateTimeFormat(lang==='ar'?'ar-QA':'en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Qatar'}).format(ms):'';
  const label=o=>esc(shopPair(o.name));
  const cash=n=>shopMoney(n/100);
  const btn=(action,text,style='')=>`<button type="button" data-ops="${action}" class="${style}">${text}</button>`;
  const options=(values,selected)=>Object.entries(values).map(([key,title])=>`<option value="${key}" ${key===selected?'selected':''}>${shopPair(title)}</option>`).join('');
  const moneyInput=(key,n,title,required=false)=>`<label>${title}<input name="${key}" type="number" step=".01" min="${required?'.01':'0'}" max="1000000" ${required?'required':''} value="${n?n/100:''}" placeholder="${required?'QAR':t('No limit','بدون حد')}"></label>`;
  const numberInput=(key,n,title)=>`<label>${title}<input type="number" min="1" max="9999" step="1" name="${key}" required value="${n}"></label>`;
  const check=(key,title,v)=>`<label class="om-check"><input type="checkbox" name="${key}" ${v?'checked':''}>${title}</label>`;
  function stepInput(step,volume){
    return `<div class="om-step"><label>${volume?t('Pieces from','عدد القطع من'):t('Spend from (QAR)','من مبلغ (ر.ق.)')}<input name="threshold" type="number" min="${volume?1:0.01}" step="${volume?1:.01}" max="${volume?10000:1000000}" required value="${step?step.at/(volume?1:100):''}"></label>
      <label>${t('Discount %','الخصم ٪')}<input type="number" name="discount" step=".01" min=".01" max="100" required value="${step?step.bps/100:''}"></label>
      <button type="button" data-ops="remove-tier" aria-label="${t('Remove tier','حذف المستوى')}">×</button></div>`;
  }
  function fields(rule){
    const m=rule.method,volume=m==='volume';
    if(m==='spend'||volume){
      return `<p>${volume?t('Count each SKU separately, including different designs of the same item. The highest reached tier applies to every piece.','تُجمع تصاميم المنتج نفسه. ينطبق أعلى مستوى محقق على جميع قطعه.'):
        t('Set increasing thresholds and percentages. Only the highest tier reached applies.','ارفع المبلغ والنسبة في كل مستوى. ينطبق أعلى مستوى محقق فقط.')}</p>
        <div data-tiers>${(rule.tiers||(volume?quantity():levels())).map(s=>stepInput(s,volume)).join('')}</div>
        ${btn('tier',t('+ Add tier','+ إضافة مستوى'))}`;
    }
    if(m==='delivery')return `<div data-gift-zones><p>${t('Select products below. One piece and its setup are free. The highest eligible value wins. Staff confirm distance on the quote. Beyond the second band, quote delivery manually.','حدّد المنتجات أدناه. القطعة الأعلى قيمة مع تجهيزها مجانًا. يؤكّد الفريق المسافة عند التسعير ويحدّد رسومًا خاصة بعد النطاق الثاني.')}</p>
      ${(rule.zones||[{km:5,fee:3000},{km:20,fee:5000}]).map((z,i)=>`<div class="om-grid">${numberInput('km'+i,z.km,t('Up to (km)','حتى (كم)'))}${moneyInput('fee'+i,z.fee,t('Delivery (QAR)','التوصيل (ر.ق.)'),true)}</div>`).join('')}</div>
      <div data-whole><p>${t('The entire bag including setup and packing is free. Leave the maximum blank for no limit.','كامل السلّة والتجهيز والتغليف مجانًا. اترك الحد فارغًا للسماح بأي قيمة.')}</p>
      ${moneyInput('delivery',rule.delivery,t('Delivery fee (QAR)','رسوم التوصيل (ر.ق.)'),true)}</div><div class="om-grid">
      ${moneyInput('maxOrder',rule.maxOrder,t('Maximum eligible bag (QAR)','أقصى قيمة للسلّة (ر.ق.)'))}</div>`;
    if(m==='fixed')return moneyInput('amount',rule.value,t('Saving (QAR)','الخصم (ر.ق.)'),true);
    const percent=`<label>${t('Discount %','الخصم ٪')}<input name="percent" type="number" value="${rule.value/100}" step=".01" min=".01" max="100" required></label>`;
    if(m!=='bundle')return percent;
    return `<div class="om-grid">${numberInput('buy',rule.buy,t('Buy','اشترِ'))}${numberInput('get',rule.get,t('Extra pieces','قطع إضافية'))}${percent}</div>
      <p>${t('The lowest priced eligible pieces receive the discount.','يُطبّق الخصم على القطع الأقل سعرًا.')}</p>
      ${check('mix',t('Allow different products in a set','السماح بمنتجات مختلفة في المجموعة'),rule.mix)}
      ${check('repeat',t('Repeat for every complete set','يتكرر لكل مجموعة كاملة'),rule.repeat)}`;
  }
  function page(){
    const title=t('Offers & discounts','العروض والخصومات');
    document.title=title+' | '+t('Dukaan','دكان');
    return `<main class="team-page om-page">${studioNavigation('#/shop',t('View shop','عرض المتجر'))}
      <div class="team-heading wrap">${teamNavigation('offers')}<h1>${title}</h1></div>
      <div class="wrap om" data-offer-manager><p role="status">${L().loading}</p></div>${footer()}</main>`;
  }
  async function request(body){
    const response=await fetch(endpoint,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(response.status===403?'403':result.error||'network');
    return result;
  }
  function mount(){
    const root=document.querySelector('[data-offer-manager]'),$=q=>root.querySelector(q);
    let offers=[],delta=0,dead=false,busy=false,timer,filter='',search='';
    const now=()=>Date.now()+delta;
    const messages={
      conflict:t('Someone changed this offer. Reload before editing it again.','تم تعديل العرض. أعد التحميل قبل التعديل مجدّدًا.'),
      sku:t('Choose a saved product.','اختر منتجًا محفوظًا.'),
      rule:t('Check the rules, limits and schedule.','تحقّق من القواعد والحدود والجدول.'),
      '403':L().unauth
    };
    function problem(error){
      const text=messages[error.message]||t('Could not reach the offer manager. Try again.','تعذّر الاتصال بإدارة العروض. حاول مجددًا.');
      const target=$('[data-error]')||root;
      target.innerHTML=`<p role="alert">${esc(text)}</p>`+(error.message==='403'?
        `<a href="/signin-with-chatgpt?return_to=%2Fsite%2F%23%2Fadmin%2Foffers">${t('Team sign in','دخول الفريق')}</a>`:btn('reload',t('Reload offers','إعادة تحميل العروض')));
    }
    function cards(){
      const filtered=offers.filter(o=>(!filter||Q.offerState(o,now())===filter)&&[...o.name,o.code].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
      $('[data-cards]').innerHTML=filtered.map(o=>{
        const status=Q.offerState(o,now()), window=Q.offerHours(o,now());
        const next=status==='scheduled'?t('Starts ','يبدأ ')+dateLabel(window.next):o.until?t('Ends ','ينتهي ')+dateLabel(o.until):t('No end date','بدون تاريخ انتهاء');
        return `<article class="om-record" data-key="${o.id}">
          <div><span class="om-state" data-state="${status}">${shopPair(states[status])}</span><h3>${label(o)}</h3><p>${esc(DukaanOffers.description(o))}</p>
           <p>${shopPair(audiences[o.audience])} · ${o.code?esc(o.code):shopPair(placements[o.placement])} · ${next}</p></div>
          <div class="om-use"><strong>${o.uses}${o.limit?' / '+o.limit:''}</strong> ${t('requests','طلب')} · ${o.approved} ${t('approved','معتمد')}<p>${t('Discounts reserved','الخصومات المحجوزة')} · ${cash(o.saved)}</p></div>
          <div class="om-actions">${btn('edit',t('Edit','تعديل'),'om-dark')}
          ${o.state==='live'?btn('freeze',t('Freeze','تجميد')):o.state==='frozen'?btn('resume',t('Resume','استئناف')):btn('resume',t('Publish','نشر'))}
          ${btn('copy',t('Duplicate','نسخ'))}${btn('delete',t('Delete','حذف'),'om-delete')}</div>
        </article>`;
      }).join('')||`<p>${t('No matching offers.','لا توجد عروض مطابقة.')}</p>`;
    }
    function dashboard(message=''){
      clearInterval(timer);
      const total=offers.filter(o=>Q.offerState(o,now())==='live').length;
      root.innerHTML=`<div class="om-top"><div><strong>${total} ${t('live','نشط')} · ${offers.length} ${t('saved offers','عرض محفوظ')}</strong>
        <p>${t('The best eligible discount wins. Prices start at the current selling price. All times are in Doha.','يُطبّق أفضل خصم مؤهل على سعر البيع الحالي. كل الأوقات بتوقيت الدوحة.')}</p></div>
        ${btn('new',t('+ New offer','+ عرض جديد'),'om-dark')}</div>
        <div data-error role="status">${esc(message)}</div>
        ${offers.length?`<div class="om-filters"><input type="search" aria-label="${t('Search offers','ابحث عن عرض')}" value="${esc(search)}" placeholder="${t('Find a name or code','ابحث بالاسم أو الرمز')}">
          <select aria-label="${t('Status','الحالة')}"><option value="">${t('All statuses','كل الحالات')}</option>${options(states,filter)}</select></div><div data-cards></div>`:''}
        <div class="om-heading"><h2>${t('Start with an example','ابدأ بمثال')}</h2><p>${t('Choose a starting point. Examples stay offline until you publish.','اختر نقطة بداية. لن يظهر المثال قبل نشره.')}</p></div>
        <div class="om-presets">${presets.map((p,i)=>`<button type="button" data-preset="${i}"><small>${shopPair(methods[p.method||'percent'])}</small><strong>${label(p)}</strong><span>${p.method==='delivery'?t('Set delivery fee','حدّد رسوم التوصيل'):esc(DukaanOffers.description({...defaults,...p}))} <b>↗</b></span></button>`).join('')}</div>
        <p>${t('Affiliate links are issued to active partners.','يحصل الشركاء النشطون على روابط تسويق.')} <a href="#/admin/partners">${t('Partner accounts','حسابات الشركاء')}</a></p>`;
      if(offers.length){
        cards();
        $('.om-filters input').oninput=e=>{search=e.target.value;cards();};
        $('.om-filters select').onchange=e=>{filter=e.target.value;cards();};
        timer=setInterval(()=>{if(!document.hidden&&!$('[data-cards]').contains(document.activeElement))cards();},30000);
      }
    }
    function editor(input={},duplicate=false){
      clearInterval(timer);
      const rule={...defaults,name:['',''],...input};
      if(duplicate){delete rule.id;rule.uses=0;rule.code='';rule.state='draft';}
      root.innerHTML=`<div class="om-top">${btn('cancel',t('All offers','كل العروض'))}<h2>${rule.id?t('Edit offer','تعديل العرض'):t('New offer','عرض جديد')}</h2></div>
        <form class="om-editor"><div>
        <fieldset><legend>${t('Offer details','تفاصيل العرض')}</legend>
          <div class="om-grid"><label>${t('English title','العنوان بالإنجليزية')}<input name="en" dir="ltr" maxlength="80" required value="${esc(rule.name[0])}"></label>
          <label>${t('Arabic title','العنوان بالعربية')}<input name="ar" dir="rtl" maxlength="80" required value="${esc(rule.name[1])}"></label></div>
          <label>${t('Discount type','نوع الخصم')}<select name="method">${options(methods,rule.method)}</select></label>
          <div data-method>${fields(rule)}</div>
          <div data-setup>${check('setup',t('Include design setup in the discount and threshold','احتساب التجهيز ضمن الخصم والحد الأدنى'),rule.setup)}</div>
        </fieldset>
        <fieldset><legend>${t('Who qualifies','شروط الاستفادة')}</legend>
          <label>${t('Customers','العملاء')}<select name="audience">${options(audiences,rule.audience)}</select></label>
          <p data-eligibility></p>
          <div class="om-grid" data-refer>
            <label>${t('Unlock when friends','شرط المكافأة')}<select name="referralEvent">${options({approved:['Approve an order','اعتماد طلب'],registered:['Verify their email','تأكيد البريد']},rule.referralEvent)}</select></label>
            <label>${t('Number of friends','عدد الأصدقاء')}<input name="referralGoal" type="number" min="1" max="100" step="1" required value="${rule.referralGoal}"></label>
          </div>
          <div data-once>${check('once',t('One request per verified email','طلب واحد لكل بريد موثّق'),rule.once)}</div>
          <div data-target><label>${t('Eligible products','المنتجات المشمولة')}<select name="target">${options(targets,rule.target)}</select></label>
          <div data-products></div></div>
          <div class="om-grid" data-bounds>${moneyInput('minimum',rule.minimum,t('Minimum eligible spend (QAR)','الحد الأدنى (ر.ق.)'))}${moneyInput('cap',rule.cap,t('Maximum saving (QAR)','أقصى خصم (ر.ق.)'))}</div>
          <div class="om-grid"><label>${t('Total request limit','إجمالي عدد الطلبات')}<input type="number" min="1" max="1000000" name="limit" placeholder="${t('Unlimited','بلا حد')}" value="${rule.limit||''}"></label>
          <label>${t('Optional private code','رمز خاص اختياري')}<input name="code" maxlength="24" dir="ltr" placeholder="EID25" value="${esc(rule.code)}"></label></div>
          <p>${t('Limits count saved requests, including pending and declined quotes. A code hides the offer until a shopper enters it. Use 3–24 letters, digits, underscores or hyphens.','يحتسب الحد الطلبات المحفوظة، بما فيها المعلّقة والمرفوضة. يُخفي الرمز العرض حتى إدخاله. استخدم من ٣ إلى ٢٤ حرفًا إنجليزيًا أو رقمًا أو شرطة.')}</p>
        </fieldset>
        <fieldset><legend>${t('Schedule & display','المواعيد والظهور')}</legend>
          <label>${t('Show on the storefront','الظهور في المتجر')}<select name="placement">${options(placements,rule.placement)}</select></label>
          <p>${t('Popups appear once per tab. Selected gifts open on the homepage only. Leave dates empty for an ongoing promotion. Times use Doha time (UTC+3).','تظهر النافذة مرة في كل علامة تبويب. هدايا المنتجات المحددة تظهر على الرئيسية فقط. اترك التواريخ فارغة لعرض مستمر. التوقيت للدوحة (UTC+3).')}</p>
          <div class="om-grid"><label>${t('Start','البداية')}<input dir="ltr" type="datetime-local" name="from" value="${dateInput(rule.from)}"></label><label>${t('End','النهاية')}<input dir="ltr" type="datetime-local" name="until" value="${dateInput(rule.until)}"></label></div>
          <div class="om-days">${weekdays.map((d,i)=>check('day'+i,shopPair(d),rule.days.includes(i))).join('')}</div>
          <div class="om-grid"><label>${t('Daily start','البداية اليومية')}<input dir="ltr" name="start" type="time" value="${clockInput(rule.start)}"></label><label>${t('Daily end','النهاية اليومية')}<input dir="ltr" name="end" type="time" value="${clockInput(rule.end)}"></label></div>
          <p>${t('Leave both times blank for full days. Overnight deals start on the selected day.','اترك الوقتين فارغين ليوم كامل. تبدأ العروض الليلية في اليوم المحدد.')}</p>
        </fieldset></div>
        <aside><section class="om-sample"><small>${t('Customer preview','معاينة العميل')}</small><div data-preview></div></section>
          <section class="om-try"><h3>${t('Test a qualifying bag','جرّب سلّة مؤهلة')}</h3>
           <div class="om-grid">${moneyInput('unit',5000,t('QAR per item','ر.ق. للقطعة'),true)}${numberInput('qty',4,t('Quantity','الكمية'))}</div>
           <output data-cost></output><p>${t('One product, no setup or packing. Other campaigns excluded.','منتج واحد دون تجهيز أو تغليف. لا تشمل التجربة العروض الأخرى.')}</p></section>
          <div data-error role="status"></div><div class="om-actions"><button class="om-dark" type="submit">${rule.state==='live'?t('Update live offer','تحديث العرض المنشور'):t('Publish offer','نشر العرض')}</button>
          <button type="submit" value="hold">${rule.state==='frozen'?t('Save frozen','حفظ مجمّد'):t('Save as draft','حفظ كمسودة')}</button>${btn('cancel',t('Cancel','إلغاء'))}</div>
        </aside></form>`;
      const form=$('form'),el=k=>form.elements.namedItem(k);
      const method=()=>el('method').value;
      const minor=k=>Math.round(Number(el(k).value)*100);
      function products(keys=[]){
        const target=el('target').value;
        const list=target==='collection'?Object.entries(Q.shopGroups).map(([key,pair])=>[key,shopPair(pair)]):
          shopListings().map(p=>[p.sku.toLowerCase(),shopPair(p.name)+' · '+p.sku]);
        for(const k of keys)if(!list.some(([key])=>key===k))list.push([k,k]);
        const order=new Map(keys.map((k,i)=>[k,i]));
        list.sort(([a],[b])=>(order.get(a)??keys.length)-(order.get(b)??keys.length));
        $('[data-products]').innerHTML=target==='all'?'':`<input type="search" data-find placeholder="${t('Filter by name or SKU','ابحث بالاسم أو الرمز')}" aria-label="${t('Find products','ابحث عن منتج')}"><div class="om-products">${list.map(([key,text])=>`<label class="om-check"><input type="checkbox" name="applies" value="${esc(key)}" ${keys.includes(key)?'checked':''}>${esc(text)}</label>`).join('')}</div>`;
      }
      function toggle(){
        const free=method()==='delivery';
        if(free)el('audience').value='first';
        const a=el('audience').value;
        el('audience').disabled=free;
        $('[data-refer]').hidden=a!=='referrer';
        el('referralGoal').disabled=a!=='referrer';
        el('placement').disabled=!!el('code').value.trim();
        el('target').querySelector('[value="collection"]').disabled=free;
        if(free){
          const gift=el('target').value==='sku';
          for(const [selector,show] of [['[data-gift-zones]',gift],['[data-whole]',!gift]]){
            $(selector).hidden=!show;
            $(selector).querySelectorAll('input').forEach(input=>input.disabled=!show);
          }
        }
        $('[data-bounds]').hidden=free;
        $('[data-setup]').hidden=free||['volume','bundle'].includes(method());
        $('[data-once]').hidden=['first','all','affiliate'].includes(a);
        $('[data-eligibility]').textContent=({
          first:t('Requires a verified email with no approved orders or open first-order reward.','يتطلب بريدًا موثّقًا بلا طلبات معتمدة أو مكافأة طلب أول مفتوحة.'),
          affiliate:t('Requires a valid active partner code or link. Adjust partner rates in Partner accounts.','يتطلب رمز شريك نشطًا أو رابطه. عدّل النسب في حسابات الشركاء.'),
          member:t('The shopper registers or signs in with an email code.','يسجّل العميل أو يدخل برمز عبر البريد.'),
          invited:t('New customers register through a friend’s personal link.','يسجّل العميل الجديد عبر رابط صديقه الشخصي.'),
          referrer:t('Counts distinct new members who join through a personal link. For order rewards, they must request a quote while signed in and approve it.','نحسب كل عضو جديد سجّل عبر الرابط الشخصي مرة واحدة. لمكافآت الطلب يجب تقديم الطلب أثناء تسجيل الدخول ثم اعتماده.')
        })[a]||'';
      }
      function collect(){
        const time=k=>{const s=el(k).value;return s?Number(s.slice(0,2))*60+Number(s.slice(3)):null;};
        const date=k=>el(k).value?Date.parse(el(k).value+'+03:00'):0;
        const m=method(),free=m==='delivery',a=el('audience').value,gift=free&&el('target').value==='sku';
        return {name:[el('en').value.trim(),el('ar').value.trim()],method:m,audience:a,placement:el('placement').value,
          code:el('code').value.trim().toUpperCase(),target:el('target').value,keys:[...form.querySelectorAll('[name=applies]:checked')].map(c=>c.value),
          from:date('from'),until:date('until'),days:weekdays.flatMap((d,i)=>el('day'+i).checked?[i]:[]),start:time('start'),end:time('end'),
          minimum:free?0:minor('minimum'),cap:free?0:minor('cap'),limit:Number(el('limit').value),setup:el('setup').checked,once:a==='first'||(!['all','affiliate'].includes(a)&&el('once').checked),
          maxOrder:free?minor('maxOrder'):0,referralGoal:a==='referrer'?Number(el('referralGoal').value):1,referralEvent:el('referralEvent').value,
          value:el('percent')?minor('percent'):el('amount')?minor('amount'):0,delivery:free&&!gift?minor('delivery'):0,
          zones:gift?[0,1].map(i=>({km:Number(el('km'+i).value),fee:minor('fee'+i)})):undefined,
          buy:Number(el('buy')?.value),get:Number(el('get')?.value),mix:el('mix')?.checked,repeat:el('repeat')?.checked,
          tiers:[...form.querySelectorAll('.om-step')].map(row=>({at:Math.round(Number(row.querySelector('[name=threshold]').value)*(m==='volume'?1:100)),bps:Math.round(Number(row.querySelector('[name=discount]').value)*100)}))};
      }
      function validate(v){
        if(!v.name.every(Boolean))return t('Add titles in both languages.','أضف العنوان باللغتين.');
        if(!v.days.length||(v.start===null)!==(v.end===null)||(v.start!==null&&v.start===v.end)||v.until&&v.from>=v.until)return t('Check dates, weekdays and daily hours.','راجع التواريخ والأيام والساعات اليومية.');
        if(v.target!=='all'&&(!v.keys.length||v.keys.length>100))return t('Choose 1–100 eligible products or collections.','حدد من ١ إلى ١٠٠ منتج أو مجموعة.');
        if(v.code&&!/^[A-Z0-9_-]{3,24}$/.test(v.code))return t('Check the private code.','تحقق من الرمز الخاص.');
        if(v.zones&&!Q.cleanOffer(v))return t('Check both distances and delivery fees. Use increasing distances and positive fees.','راجع المسافات المتزايدة ورسوم التوصيل الموجبة.');
        if(v.method==='delivery'&&!v.zones&&!v.delivery)return t('Set the delivery fee.','حدّد رسوم التوصيل.');
        if(!Q.cleanOffer(v))return v.tiers.length?t('Thresholds and discounts must increase at each step.','يجب أن تزيد المبالغ والنسب في كل مستوى.'):messages.rule;
        return '';
      }
      function preview(){
        toggle();
        const v=collect(),error=validate(v),o=Q.cleanOffer(v);
        $('[data-preview]').innerHTML=`<h3>${esc(shopPair(v.name)||t('Your offer','عرضك'))}</h3><p>${error?esc(error):esc(DukaanOffers.description(o))}</p>`;
        if(error){$('[data-cost]').textContent='—';return;}
        const rows=[{product:{sku:'test'},quantity:Number(el('qty').value),unit:minor('unit'),setup:0}];
        const result=Q.priceOffers([{...o,id:'test',target:o.zones?'sku':'all',keys:['test']}],rows,0,true);
        const state=Q.offerState({...o,state:'live',uses:rule.uses||0},now());
        $('[data-preview]').insertAdjacentHTML('beforeend',`<small>${shopPair(audiences[o.audience])} · ${shopPair(states[state])} · ${o.code?t('Code','رمز'):shopPair(placements[o.placement])}</small>`);
        $('[data-cost]').innerHTML=`<s>${cash(result.subtotal)}</s> <strong>${cash(result.total)}</strong><br>${t('Discount','الخصم')} · ${cash(result.promotion?.saving||0)}${o.delivery?' + '+t('Delivery ','التوصيل ')+cash(o.delivery):''}`;
        if(o.zones)$('[data-cost]').insertAdjacentHTML('beforeend',`<br>${t('Before delivery','قبل التوصيل')} · ${o.keys.length} ${t('selected','محدد')}`);
      }
      products(rule.keys);
      form.oninput=e=>{
        if(e.target.matches('[data-find]')){
          for(const row of form.querySelectorAll('.om-products label'))row.hidden=!row.textContent.toLowerCase().includes(e.target.value.toLowerCase());
          return;
        }
        if(['method','target'].includes(e.target.name))return;
        preview();
      };
      form.onchange=e=>{
        if(e.target===el('method')){
          $('[data-method]').innerHTML=fields({...defaults,method:method()});
          if(method()==='delivery'&&el('target').value!=='sku'){el('target').value='sku';products();}
        }
        if(e.target===el('target'))products();
        preview();
      };
      form.onclick=e=>{
        const op=e.target.closest('button')?.dataset.ops;
        if(op==='tier'&&form.querySelectorAll('.om-step').length<12)$('[data-tiers]').insertAdjacentHTML('beforeend',stepInput(null,method()==='volume'));
        if(op==='remove-tier'&&form.querySelectorAll('.om-step').length>1)e.target.closest('.om-step').remove();
        if(op==='tier'||op==='remove-tier')preview();
      };
      form.onsubmit=e=>{
        e.preventDefault();
        const v=collect(),err=validate(v);
        const state=e.submitter?.value==='hold'?(rule.state==='frozen'?'frozen':'draft'):'live';
        if(err){$('[data-error]').textContent=err;return;}
        const schedule=Q.offerHours(v,now());
        if(state==='live'&&v.limit&&rule.uses>=v.limit){$('[data-error]').textContent=t('The request limit is already reached. Increase it to publish.','اكتمل عدد الطلبات. ارفع الحدّ قبل النشر.');return;}
        if(state==='live'&&!schedule.active&&!schedule.next){$('[data-error]').textContent=t('No eligible dates remain. Update the schedule.','لم تتبقّ تواريخ مؤهلة. حدّث الجدول.');return;}
        if(state==='live'&&v.method==='delivery'&&!confirm(DukaanOffers.description(v)+' '+t('Publish this first-order offer?','نشر عرض الطلب الأول؟')))return;
        save({action:rule.id?'edit':'create',id:rule.id,revision:rule.revision,state,settings:Q.cleanOffer(v)});
      };
      preview();root.scrollIntoView({block:'start'});el('en').focus({preventScroll:true});
    }
    async function load(message=''){
      try{
        const [res]=await Promise.all([request(),ensureShopCatalogue(false,{revalidate:true})]);
        if(dead)return;
        offers=res.offers;delta=res.now-Date.now();dashboard(message);
      }catch(error){if(!dead)problem(error);}
    }
    async function save(payload){
      if(busy)return;
      busy=true;root.inert=true;
      try{
        await request(payload);
        search=filter='';
        await load(payload.action==='delete'?t('Offer deleted. Previous quotes are unchanged.','حُذف العرض دون تغيير عروض الأسعار السابقة.'):t('Offer saved.','تم حفظ العرض.'));
        if(!dead)root.scrollIntoView({block:'start'});
      }catch(error){if(!dead)problem(error);}
      finally{busy=false;root.inert=false;}
    }
    root.onclick=e=>{
      const control=e.target.closest('button');
      if(!control||busy)return;
      if(control.hasAttribute('data-preset'))return editor(presets[Number(control.dataset.preset)]);
      const action=control.dataset.ops;
      if(action==='reload')return load();
      if(action==='new')return editor();
      if(action==='cancel'){dashboard();root.scrollIntoView({block:'start'});return;}
      const item=offers.find(o=>o.id===control.closest('[data-key]')?.dataset.key);
      if(!item)return;
      if(action==='edit'||action==='copy')return editor(item,action==='copy');
      if(action==='delete'&&!confirm(t('Delete this offer? Saved requests keep their discounts.','حذف العرض؟ ستبقى خصومات الطلبات المحفوظة.')))return;
      if(action==='resume'){
        const status=Q.offerState({...item,state:'live'},now());
        if(status==='ended'||status==='full'){
          $('[data-error]').textContent=t('Edit the dates or request limit before publishing.','عدّل المواعيد أو حدّ الطلبات قبل النشر.');
          root.scrollIntoView({block:'start'});return;
        }
        if(!confirm(t('Publish this offer on its saved schedule?','نشر العرض حسب جدوله المحفوظ؟')+' '+DukaanOffers.description(item)))return;
      }
      if(['delete','resume','freeze'].includes(action))save({action:action==='delete'?'delete':'state',state:action==='freeze'?'frozen':'live',id:item.id,revision:item.revision});
    };
    load();
    return ()=>{dead=true;clearInterval(timer);};
  }
  return {page,mount};
})();
