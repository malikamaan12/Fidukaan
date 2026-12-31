// The server owns identity, ownership, price, commission, stock and state transitions.
const VendorSales=(()=>{
  const t=(en,ar)=>studioText(en,ar);
  const labels={payments:['Transfer approvals','اعتماد التحويلات'],transfer_approved:['Transfer approved','تم اعتماد التحويل'],transfer_rejected:['Transfer rejected','تم رفض التحويل'],products:['Seller products','منتجات البائعين'],catalogue:['Sell DUKAAN products','بيع منتجات دكان'],
    orders:['Orders','الطلبات'],contacts:['Customers','العملاء'],terms:['Seller commissions','عمولات البائعين'],
    pending:['Awaiting approval','بانتظار الموافقة'],approved:['Approved','معتمد'],rejected:['Changes needed','يحتاج تعديلات'],
    suspended:['Suspended','موقوف'],archived:['Archived','مؤرشف'],empty:['Out of stock','نفد المخزون'],
    paid:['Paid','مدفوع'],preparing:['Preparing','قيد التجهيز'],shipped:['Dispatched','تم الشحن'],completed:['Completed','مكتمل'],
    cancelled:['Cancelled','ملغى'],review:['Review product','مراجعة المنتج'],product:['Submit for approval','إرسال للمراجعة'],
    stock:['Update stock','تحديث المخزون'],archive:['Archive product','أرشفة المنتج'],contact:['Save customer','حفظ العميل'],
    order:['Place order','تسجيل الطلب'],events:['Activity','النشاط'],submitted:['Submitted','أُرسل للمراجعة'],
    refunded:['Refunded','مسترد بالكامل'],refund:['Partial refund','استرداد جزئي'],shop:['Shop purchase','شراء من المتجر'],seller:['Seller order','طلب البائع'],resale:['DUKAAN order','طلب دكان']};
  const label=key=>Object.hasOwn(labels,key)?t(...labels[key]):'—';
  const num=n=>new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB').format(n);
  const cash=n=>'<bdi>'+esc(shopMoney(n/100))+'</bdi>';
  const pct=n=>'<bdi>'+num(n/100)+'%</bdi>';
  const date=n=>new Intl.DateTimeFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB',{dateStyle:'medium',timeZone:'Asia/Qatar'}).format(n);
  const name=row=>row.title?shopPair(JSON.parse(row.title)):row.name?shopPair(row.name):t(row.name_en,row.name_ar);
  const title=(scope)=>scope==='admin'?t('Marketplace operations','إدارة سوق البائعين'):scope==='shop'?
    t('DUKAAN collection','تشكيلة دكان'):t('My store','متجري');
  const input=(key,text,value='',type='text',max=120,extra='')=>`<label>${text}<input name="${key}" type="${type}" maxlength="${max}" dir="auto" value="${esc(String(value??''))}" required ${extra}></label>`;
  const area=(key,text,value='',required=true)=>`<label class="vs-wide">${text}<textarea name="${key}" rows="3" dir="auto" maxlength="${key==='review'?300:1000}" ${required?'required':''}>${esc(value)}</textarea></label>`;
  const btn=(key,text,primary=false)=>`<button type="button" data-vs="${key}" class="${primary?'vs-primary':''}">${text}</button>`;
  const consent=()=>`<label class="vs-check vs-wide"><input type="checkbox" name="consent" required>${t('I have permission to share these details with DUKAAN for this customer.','لديّ إذن بمشاركة هذه التفاصيل مع دكان لهذا العميل.')}</label>`;
  const form=(action,content,submit=label(action))=>`<form class="vs-form" data-write="${action}" autocomplete="off">${content}
    <div class="vs-wide"><button type="submit" class="vs-primary">${submit}</button><p role="status"></p></div></form>`;
  const customer=(value={})=>input('customer',t('Customer name','اسم العميل'),value.name)+input('email',t('Email','البريد الإلكتروني'),value.email,'email',254);
  const stockInput=(n=0)=>input('stock',t('Available units','القطع المتاحة'),n,'text',7,'inputmode="numeric"');
  const quantity=()=>input('quantity',t('Quantity','الكمية'),1,'text',5,'inputmode="numeric"');
  const moneyField=(key,title,value='')=>input(key,title,value,'text',16,'inputmode="decimal"');
  const photos=(p,scope,edit=false)=>JSON.parse(p.photos||'[]').map((id,i)=>{
    const image=`<img src="/api/sales?scope=${scope}&amp;photo=${esc(id)}" loading="lazy" alt="${esc(name(p))} · ${num(i+1)}">`;
    return edit?`<label>${image}<span><input type="checkbox" name="remove" value="${esc(id)}"> ${t('Remove','إزالة')}</span></label>`:image;
  }).join('');
  function productForm(p={}){
    return form('product',input('sku',t('Seller SKU','رمز المنتج'),p.sku,'text',60,'pattern="[A-Za-z0-9][A-Za-z0-9_.\\-]*"')+
      input('price',t('Unit price · QAR','سعر القطعة · ر.ق.'),p.price?p.price/100:'','text',12,'inputmode="decimal"')+
      input('nameEn',t('Name in English','الاسم بالإنجليزية'),p.name_en)+input('nameAr',t('Name in Arabic','الاسم بالعربية'),p.name_ar)+
      area('descriptionEn',t('English description','الوصف بالإنجليزية'),p.description_en)+area('descriptionAr',t('Arabic description','الوصف بالعربية'),p.description_ar)+
      (p.id?'':stockInput())+`<div class="vs-wide">
        <div class="vs-photos">${photos(p,'vendor',true)}</div>
        <label>${t('Product photos · optional','صور المنتج · اختياري')}
          <input type="file" name="photos" accept="image/png,image/jpeg,image/webp" multiple></label>
        <small>${t('Up to 4 photos. JPG, PNG or WebP. 5 MB each, 12 MB per upload.','حتى ٤ صور بصيغة JPG أو PNG أو WebP. ٥ ميغابايت للصورة و١٢ لكل عملية رفع.')}</small>
        <div class="vs-photos" data-preview></div></div>`+`<p class="vs-wide">${t('Use unbranded photos and descriptions without contact or payment details. Listing changes require approval.','استخدم صورًا وأوصافًا دون علامات تجارية أو بيانات اتصال أو دفع. تخضع التعديلات للمراجعة.')}</p>`);
  }
  function page(scope){
    const admin=scope==='admin',shop=scope==='shop';
    const back=admin?['#/admin/partners',t('Partners','الشركاء')]:shop?['#/shop',t('Shop','المتجر')]:['#/partners',t('Dashboard','لوحة التحكم')];
    const tabs=shop?['products','orders']:admin?['products','orders','payments','terms','contacts']:['products','catalogue','orders','contacts'];
    const body=`<section class="vs" data-sales="${scope}">
      ${admin?teamNavigation('market'):''}
      <header><h1>${title(scope)}</h1><a href="${back[0]}">${back[1]}</a></header>
      <p>${shop?t('Sold and delivered by DUKAAN. We review your order and confirm shipping before payment.','يبيع دكان المنتجات ويتولى توصيلها. نراجع طلبك ونؤكد تكلفة الشحن قبل الدفع.'):
      admin?t('Review products and orders, verify payments and arrange DUKAAN delivery.','راجع المنتجات والطلبات وتحقق من الدفع ورتّب التوصيل باسم دكان.'):
      t('List your products or resell DUKAAN’s. We handle payment and delivery.','اعرض منتجاتك أو بِع منتجات دكان. نتولى تحصيل الدفعات والتوصيل.')}</p>
       ${admin?`<div class="desk-links"><a href="#/admin/market/settings">${t('Payment settings','إعدادات الدفع')}</a>
       <a href="#/admin/partners/vendors">${t('DUKAAN resale and referral rates','نسب إعادة بيع منتجات دكان والإحالة')}</a></div>`:''}
      <nav aria-label="${title(scope)}">${tabs.map(key=>btn(key,shop&&key==='products'?t('Products','المنتجات'):label(key))).join('')}</nav>
      ${admin?`<p data-pay-setup hidden role="status">${t('Customers cannot pay online yet.','الدفع الإلكتروني غير متاح للعملاء بعد.')}
        <a href="#/admin/market/settings">${t('Set up a payment method','إعداد طريقة دفع')}</a></p>`:''}
      <div data-vs-queues></div><div data-vs-tools></div><p data-vs-message role="status"></p>
      <div data-vs-results aria-live="polite"></div></section>`;
    return shop?body:`<main class="team-page vs-page">${studioNavigation(...back)}${body}${footer()}</main>`;
  }
  function mount(host=document.querySelector('[data-sales]')){
    if(location.hash==='#/shop/market/sellers')history.replaceState(history.state,'',location.pathname+location.search+'#/shop/dukaan/collection');
    const scope=host.dataset.sales,admin=scope==='admin',shop=scope==='shop',vendor=scope==='vendor';
    const results=host.querySelector('[data-vs-results]'),message=host.querySelector('[data-vs-message]'),tools=host.querySelector('[data-vs-tools]');
    let view='',page=0,data,request,selected=null,writing=false,query='',status='',alive=true;
    const endpoint='/api/sales?scope='+scope;
    const disabled=()=>vendor&&data?.status!=='active';
    function emptyLabel(){
      if(query||status)return t('No matches. Clear the filters to start over.','لا توجد نتائج. أزل التصفية للبدء من جديد.');
      if(view==='products'&&vendor&&!disabled())return t('Add your first product for DUKAAN to review.','أضف أول منتج ليراجعه فريق دكان.');
      if(view==='orders')return t('No orders yet.','لا توجد طلبات بعد.');
      if(view==='contacts')return t('No customers yet.','لا يوجد عملاء بعد.');
      if(view==='payments')return t('No transfers awaiting review.','لا توجد تحويلات بانتظار المراجعة.');
      return t('No matching records.','لا توجد نتائج مطابقة.');
    }
    const orderContact=()=>shop?input('customer',t('Your name','اسمك')):customer(selected||{});
    const details=(summary,inside)=>`<details><summary>${summary}</summary>${inside}</details>`;
    function sale(r){
      if(disabled())return '';
      if(shop&&!data.signedIn)return `<button type="button" data-rewards="join">${t('Sign in to order','سجّل الدخول للطلب')}</button>`;
      const own=view==='products';
      return details(label('order'),form('order',orderContact()+quantity()+
        `<div class="vs-wide" data-extras></div><div class="vs-wide">${btn('more',t('+ Add another product','+ إضافة منتج آخر'))}
        <small>${t('Choose up to 12 compatible items.','اختر حتى ١٢ منتجًا متوافقًا.')}</small><div data-picker></div></div>`+
        area('instructions',t('Design details and delivery instructions','تفاصيل التصميم وتعليمات التسليم'))+
        `<output class="vs-wide" aria-live="polite"></output><p class="vs-wide">${own?
          t('DUKAAN handles payment and delivery.','يتولى دكان الدفع والتوصيل.'):t('DUKAAN reviews and fulfils this order. Commission excludes setup.','يراجع دكان الطلب ويجهّزه. لا تشمل العمولة رسوم التجهيز.')}
          ${t('Shipping is confirmed before you pay DUKAAN.','يتم تأكيد الشحن قبل الدفع لدكان.')}</p>`+
        (shop?`<label class="vs-check vs-wide"><input type="checkbox" name="consent" required>${t('Use my account details and instructions for DUKAAN to process this order.','أوافق على استخدام بيانات حسابي والتعليمات لتنفيذ طلبي لدى دكان.')}</label>`:consent())));
    }
    function offer(r){
      const link=dukaanPartners.referralLink(data.code,r.sku),src=dukaanPartners.photo(r.image);
      return `${src?`<img src="${esc(src)}" width="88" height="88" loading="lazy" alt="">`:''}<h2>${esc(name(r))}</h2><bdi>${esc(r.sku)}</bdi>
        <p>${t('Per piece','للقطعة')} ${cash(r.retailMinor)} · ${t('Setup','التجهيز')} ${cash(r.setupMinor)}</p>
        <p class="vs-amount">${t('Your commission per piece','عمولتك للقطعة')} ${cash(r.profitMinor)} · ${pct(r.rule.kind==='percent'?r.rule.value:r.marginBps)}</p>
        <a href="${esc(link)}" target="_blank" rel="noopener" data-referral>${t('View product','عرض المنتج')} ↗</a>
        ${btn('copy',t('Copy referral link','نسخ رابط الإحالة'))}<div role="status"></div>${sale(r)}`;
    }
    function product(p){
      const stock=`${t('Available','متاح')} · ${num(p.stock)}`;
      const change=disabled()?'':details(t('Manage product','إدارة المنتج'),form('stock',stockInput(p.stock))+productForm(p)+
        (p.state==='archived'?'':form('archive','')));
      const approval=admin&&p.state!=='archived'?details(label('review'),`
        <p lang="en" dir="ltr">${esc(p.name_en)} · ${esc(p.description_en)}</p>
        <p lang="ar" dir="rtl">${esc(p.name_ar)} · ${esc(p.description_ar)}</p>
        ${form('review',`<label>${t('Decision','القرار')}<select name="state" required><option value="">—</option>${['approved','rejected','suspended'].map(s=>`<option value="${s}">${label(s)}</option>`).join('')}</select></label>
          <label>${t('DUKAAN share % · blank inherits seller rate','حصة دكان % · اتركها فارغة لتطبيق نسبة البائع')}
          <input name="feeBps" inputmode="decimal" value="${p.fee_bps==null?'':p.fee_bps/100}"></label>
          <p class="vs-wide">${t('Seller default','النسبة الأساسية للبائع')} · ${p.default_fee==null?t('Not set','غير محددة'):pct(p.default_fee)}</p>
          <label class="vs-check vs-wide"><input type="checkbox" name="brandReviewed">${t('Required to approve. I checked both languages and all photos for supplier branding, contact and payment details.','مطلوب للاعتماد. تحققت من خلو النص باللغتين والصور من هوية المورّد وبيانات الاتصال والدفع.')}</label>
          ${area('review',t('Feedback required for changes or suspension','الملاحظات مطلوبة للتعديل أو الإيقاف'),'',false)}`,t('Save decision','حفظ القرار'))}`):'';
      return `<div class="vs-meta"><bdi>${esc(p.sku)}</bdi><b>${shop?stock:label(p.state)}</b></div>
        <div class="vs-photos">${photos(p,scope)}</div><h2>${esc(name(p))}</h2><p>${esc(p.seller)}</p><p dir="auto">${esc(t(p.description_en,p.description_ar))}</p>
        <strong class="vs-amount">${cash(p.price)}</strong>
        ${shop?'':`<p>${stock} · ${t('DUKAAN share','حصة دكان')} ${p.fee==null?'—':pct(p.fee)}</p>${p.review?`<p dir="auto">${esc(p.review)}</p>`:''}`}
        ${admin?approval:vendor?change:''}
        ${!admin&&(shop||p.state==='approved')?(p.stock?sale(p):`<b>${label('empty')}</b>`):''}`;
    }
    const subtotal=o=>o.lines.reduce((n,l)=>n+l.unit*l.quantity+l.setup,0);
    const returned=o=>o.lines.reduce((n,l)=>n+l.refunded+l.setupRefunded,o.shipping_refunded);
    function refundForm(o){
      const field=(key,title,max)=>max?moneyField(key,title+' · '+t('up to','حتى')+' '+cash(max),'0'):'';
      return details(t('Record refund','تسجيل استرداد'),form('refund',
        `<div class="vs-wide">
        <p>${t('Enter amounts in QAR. Shipping and setup do not change commission. Only restock returned units fit for sale.','أدخل المبالغ بالريال. لا يؤثر الشحن والتجهيز على العمولة. أعد للمخزون القطع المرتجعة الصالحة للبيع فقط.')}</p>
        ${btn('full',t('Fill remaining balance','تعبئة الرصيد المتبقي'))}</div>`+
        o.lines.map((l,i)=>`<fieldset class="vs-wide"><legend>${esc(shopPair(l.name))} · ${esc(l.sku)}</legend>
          ${field('amount'+i,t('Product refund','مبلغ المنتج'),l.unit*l.quantity-l.refunded)}
          ${field('setup'+i,t('Setup refund','مبلغ التجهيز'),l.setup-l.setupRefunded)}
          ${l.productId&&l.quantity>l.restocked?input('restock'+i,t('Units to restock','قطع لإعادتها للمخزون')+' · '+num(l.quantity-l.restocked)+' '+t('max','كحد أقصى'),'0','text',5,'inputmode="numeric"'):''}</fieldset>`).join('')+
        field('shipping',t('Shipping refund','استرداد الشحن'),o.shipping-o.shipping_refunded)+
        input('reference',t('External refund reference','مرجع الاسترداد الخارجي'),'','text',90)+
        input('reason',t('Reason shared with partner','سبب يُعرض للشريك'),'','text',280)+
        `<output class="vs-wide" aria-live="polite"></output><label class="vs-check vs-wide"><input type="checkbox" name="confirmed" required>
        ${t('I verified this external refund. Update the balance and inventory.','تحقّقت من الاسترداد الخارجي. حدّث الرصيد والمخزون.')}</label>`,
        t('Record refund','تسجيل الاسترداد')));
    }
    function order(o){
      const next={pending:'approved',approved:'paid',paid:'preparing',preparing:'shipped',shipped:'completed'}[o.state];
      const seller=o.source!=='resale';
      const waiting=o.method&&o.method!=='tap'&&!o.captured_at;
      const advance=next&&admin&&!(waiting&&next==='paid');
      const cancel=admin&&!o.method&&['pending','approved'].includes(o.state);
      const total=subtotal(o)+o.shipping,paidBack=returned(o);
      const net=o.lines.reduce((n,l)=>n+l.unit*l.quantity-l.refunded,0);
      const profit=shop?0:o.lines.reduce((n,l)=>n+l.earning-l.reversed,0);
      const unpriced=o.state==='pending'||o.state==='cancelled';
      return `<div class="vs-meta">${date(o.created_at)}<b>${label(o.state)}</b></div>
        <bdi>${esc(o.id)}</bdi>
        <p>${shop?t('Sold and delivered by DUKAAN','البيع والتوصيل من دكان'):label(o.source)+' · '+esc(o.seller)+' · '+t('DUKAAN delivery','توصيل دكان')}</p>
        ${o.lines.map(l=>`<div class="vs-line"><h2>${esc(shopPair(l.name))} × ${num(l.quantity)}</h2>
          ${shop?'':'<bdi>'+esc(l.sku)+'</bdi> · '}${cash(l.unit)} × ${num(l.quantity)}${l.setup?' + '+t('Setup','التجهيز')+' '+cash(l.setup):''}
          ${l.refunded+l.setupRefunded?`<p>${t('Refunded','المسترد')} ${cash(l.refunded+l.setupRefunded)}</p>`:''}</div>`).join('')}
        <p>${t('Shipping','الشحن')} · ${unpriced?'—':cash(o.shipping)}
        ${o.shipping_refunded?' · '+t('Refunded','المسترد')+' '+cash(o.shipping_refunded):''}</p>
        <strong class="vs-amount">${unpriced?t('Subtotal before shipping','المجموع قبل الشحن'):t('Total','الإجمالي')} ${cash(total)}</strong>
        ${paidBack?`<p>${label(o.state==='refunded'?'refunded':'refund')} ${cash(paidBack)} · ${t('Net paid','صافي المدفوع')} ${cash(total-paidBack)}</p>`:''}
        ${shop||o.state==='cancelled'?'':`<p>${['pending','approved'].includes(o.state)?t('Due after payment','يستحق بعد الدفع'):t('Net earnings','صافي المستحقات')} ·
          ${seller?t('Seller proceeds','مستحقات البائع'):t('Reseller commission','عمولة المسوّق')} ${cash(profit)}
          ${seller?' · '+t('DUKAAN share','حصة دكان')+' '+cash(net-profit):''}</p>`}
        ${shop||!o.customer?'':`<p><bdi>${esc(o.customer)}</bdi> · <bdi>${esc(o.email)}</bdi></p>`}
        ${o.instructions?`<p dir="auto">${esc(o.instructions)}</p>`:''}
        ${shop&&o.state==='approved'&&o.transfer_rejected&&!o.method?`<p role="status">${t('We could not verify the previous reference. Check with DUKAAN before sending another payment.','تعذر التحقق من المرجع السابق. راجع دكان قبل إرسال دفعة أخرى.')}</p>`:''}
        ${shop&&o.state==='approved'?dukaanPaymentPanel(data.methods,o.method,o.captured_at,lang,esc):''}
        ${admin&&waiting?reviewTransfer(o):''}
        ${o.payment_ref?`<p>${t('Payment reference','مرجع الدفع')} · <bdi>${esc(o.payment_ref)}</bdi></p>`:''}
        ${advance?form('transition',`<input type="hidden" name="state" value="${next}">`+
          (next==='approved'?moneyField('shipping',t('Shipping · QAR (enter 0 if waived)','الشحن بالريال (أدخل ٠ عند الإعفاء)'))+'<output class="vs-wide" aria-live="polite"></output>':'')+
          (next==='shipped'?`<label class="vs-check vs-wide"><input name="branded" type="checkbox" required>${t('I checked DUKAAN packaging and delivery paperwork. No supplier identity is visible.','تحققت من تغليف دكان ومستندات التوصيل وعدم ظهور هوية المورّد.')}</label>`:''),
          next==='paid'?t('Verify payment with DUKAAN','التحقق من استلام دكان للدفعة'):t('Mark as','تغيير الحالة إلى')+' · '+label(next)):''}
        ${admin&&['paid','preparing','shipped','completed'].includes(o.state)?refundForm(o):''}
        ${cancel?details(t('Cancel order','إلغاء الطلب'),form('transition','<input type="hidden" name="state" value="cancelled">'+input('reason',t('Reason','السبب'),'','text',280),t('Confirm cancellation','تأكيد الإلغاء'))):''}`;
    }
    function reviewTransfer(r){
      const method={iban:'IBAN',fawran:t('Fawran','فوراً'),qr:'QR'}[r.method];
      return `<p>${method} · <bdi>${esc(r.submitted_ref)}</bdi></p>`+
        (r.captured_at?`<b>${label('transfer_approved')}</b>`:form('reviewTransfer',
          `<label>${t('Decision','القرار')}<select name="decision" required><option value="">—</option>
          <option value="approve">${t('Approve receipt','اعتماد الاستلام')}</option><option value="reject">${t('Reject reference','رفض المرجع')}</option></select></label>
          <label>${t('Amount received · QAR','المبلغ المستلم بالريال')}<input name="amount" inputmode="decimal"></label>
          <label class="vs-check vs-wide"><input name="confirmed" type="checkbox">${t('Required to approve. I matched this reference and the full amount in DUKAAN’s account.','مطلوب للاعتماد. طابقت المرجع وكامل المبلغ في حساب دكان.')}</label>`,t('Save decision','حفظ القرار')));
    }
    function render(r,i){
      let content='';
      if(view==='payments')content=`<h2>${cash(r.total)}</h2><p>${date(r.started_at)} · <bdi>${esc(r.purchase)}</bdi></p>`+reviewTransfer(r);
      if(view==='products')content=product(r);
      if(view==='catalogue')content=offer(r);
      if(view==='orders')content=order(r);
      if(view==='contacts')content=`<h2>${esc(r.name)}</h2><bdi>${esc(r.email)}</bdi><p>${esc(r.seller)}</p>
        ${vendor&&!disabled()?btn('use',t('Create DUKAAN order','إنشاء طلب دكان')):''}`;
      if(view==='terms')content=`<h2>${esc(r.name)}</h2><p>${esc(r.company)}</p>`+
        form('terms',input('feeBps',t('DUKAAN share of seller products (%)','حصة دكان من منتجات البائع (%)'),r.fee_bps===null?'':r.fee_bps/100,'text',6,'inputmode="decimal"'),t('Save seller rate','حفظ نسبة البائع'));
      return `<article data-row="${i}">${content}${admin&&!['contacts','payments'].includes(view)?btn('events',label('events'))+'<div data-log></div>':''}</article>`;
    }
    function failure(code){
      if(code==='not_authorized')return t('This account does not have access.','لا يملك هذا الحساب صلاحية الدخول.');
      if(code==='sign_in')return t('Sign in to continue.','سجّل الدخول للمتابعة.');
      if(code==='revision_conflict'||code==='unavailable')return t('Unavailable, duplicate or changed record. Refresh and check the stock, rate and reference.','السجل غير متاح أو مكرر أو تغيّر. حدّث الصفحة وراجع المخزون والنسبة والمرجع.');
      if(code==='settings_changed')return t('Payment details changed. Refresh and check with DUKAAN before paying.','تغيّرت بيانات الدفع. حدّث الصفحة وتحقق مع دكان قبل الدفع.');
      if(code==='gateway_unavailable')return t('Online checkout is unavailable. Check with DUKAAN.','الدفع الإلكتروني غير متاح. تواصل مع دكان.');
      if(code==='payment_pending')return t('Payment has not been verified. Check the order before paying again.','لم يتم التحقق من الدفعة. راجع الطلب قبل الدفع مجدداً.');
      if(code==='payment_mismatch'||code==='payment_failed')return t('Payment could not be verified. Contact DUKAAN.','تعذر التحقق من الدفع. تواصل مع دكان.');
      if(code==='invalid_reference'||code==='reference_used')return t('Check the bank reference. Use a unique reference for each payment.','راجع المرجع البنكي. استخدم مرجعًا فريدًا لكل دفعة.');
      if(code==='brand_review')return t('Complete the DUKAAN branding check before approval.','أكمل التحقق من هوية دكان قبل الاعتماد.');
      if(code==='payout_hold')return t('Resolve the pending payout hold before recording this refund.','عالج مبلغ الصرف المحجوز قبل تسجيل الاسترداد.');
      if(code==='photo_limit'||code==='invalid_photo')return t('Check the photo format, size and number of files.','تحقّق من صيغة الصور وحجمها وعددها.');
      if(code==='refund_limit')return t('Check refund amounts and restock only fully refunded units.','راجع المبالغ وأعد للمخزون القطع المستردة بالكامل فقط.');
      if(code==='missing_rate')return t('Enter DUKAAN’s share or save a seller rate before approval.','أدخل حصة دكان أو احفظ نسبة البائع قبل الموافقة.');
      if(code==='invalid_field')return t('Check required fields, quantity, price and percentage.','تحقّق من الحقول المطلوبة والكمية والسعر والنسبة.');
      return t('Could not complete the request. Try again.','تعذّر إكمال الطلب. حاول مجدداً.');
    }
    async function api(params={},body,signal){
      const res=await fetch(endpoint+'&'+new URLSearchParams(params),{cache:'no-store',signal,
        ...(body instanceof FormData?{method:'POST',body}:body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
      const result=await res.json();
      if(!res.ok)throw Error(result.error);
      return result;
    }
    function toolbar(){
      const states=view==='orders'?['pending','approved','paid','preparing','shipped','completed','cancelled','refunded']:
        view==='products'&&!shop?['pending','approved','rejected','suspended','archived','empty']:[];
      tools.innerHTML=`<form data-vs-search class="vs-tools"><label>${t('Search','بحث')}<input name="q" dir="auto" type="search" maxlength="200" value="${esc(query)}"></label>
        ${states.length?`<label>${t('Status','الحالة')}<select name="status"><option value="">${t('All','الكل')}</option>${states.map(s=>`<option value="${s}" ${s===status?'selected':''}>${label(s)}</option>`).join('')}</select></label>`:''}
        <button type="submit">${t('Apply','تطبيق')}</button>${btn('clear',t('Clear','مسح'))}${btn('refresh',t('Refresh','تحديث'))}</form>
        ${view==='catalogue'&&selected?`<p>${esc(selected.name)} · <bdi>${esc(selected.email)}</bdi> ${btn('deselect',t('Remove selection','إلغاء الاختيار'))}</p>`:''}`;
    }
    function queues(counts){
      const panel=host.querySelector('[data-vs-queues]');
      if(!counts){panel.replaceChildren();return;}
      const filters=[
        ['products','pending',counts.listings,t('Listings in review','منتجات قيد المراجعة')],
        ['products','empty',counts.depleted,t('Out of stock','نفد المخزون')],
        ['orders','pending',counts.pending,t('Orders in review','طلبات قيد المراجعة')],
        ['orders','paid',counts.paid,t('Paid, awaiting prep','مدفوع بانتظار التجهيز')]
      ];
      panel.innerHTML=filters.map(([key,state,count,title])=>
        `<button type="button" data-vs="${key}" data-filter="${state}"><strong>${num(count)}</strong>${title}</button>`).join('');
    }
    async function load(success=''){
      request?.abort();request=new AbortController();const {signal}=request;
      host.setAttribute('aria-busy','true');
      results.replaceChildren();message.textContent=t('Loading…','جارٍ التحميل…');
      try{
        const response=await api({view,page,q:query,status},null,signal);
        if(signal.aborted)return;
        data=response;queues(data.counts);
        if(admin)host.querySelector('[data-pay-setup]').hidden=data.paymentsReady!==false;
        if(!data.items.length&&page>0){page=0;return load(success);}
        const create=vendor&&!disabled()?(view==='products'?details(t('Add a product','إضافة منتج'),productForm()):
          view==='contacts'?details(t('Create customer','إضافة عميل'),form('contact',customer()+consent())):''):'';
        results.innerHTML=`${shop&&!data.signedIn?`<button type="button" data-rewards="join">${t('Sign in to order','سجّل الدخول للطلب')}</button>`:''}${create}<p>${shop&&view==='products'?t('Products','المنتجات'):label(view)} · ${num(data.total)}</p>
          ${disabled()?`<p>${t('Your account must be active to make changes.','يلزم حساب نشط لإجراء التعديلات.')}</p>`:''}
          <div class="vs-list">${data.items.map(render).join('')}</div>
          ${!data.total?`<p>${emptyLabel()}</p>`:''}
          <div class="vs-tools">${page?btn('prev',t('Previous','السابق')):''}${(page+1)*data.pageSize<data.total?btn('next',t('Next','التالي')):''}</div>`;
        for(const f of results.querySelectorAll('[data-write=order]'))calculate(f);
        message.textContent=success;
      }catch(error){
        if(signal.aborted)return;
        queues();message.textContent=failure(error.message);
        if(error.message==='sign_in'&&shop)results.innerHTML=`<button data-rewards="join">${t('Sign in','دخول')}</button>`;
        else if(error.message==='sign_in')results.innerHTML=`<a href="#/${admin?'admin':'partners'}">${t('Sign in','دخول')}</a>`;
        else results.innerHTML=btn('refresh',t('Try again','حاول مجدداً'));
      }finally{if(!signal.aborted)host.setAttribute('aria-busy','false');}
    }
    function switchView(key,success='',filter=''){
      view=key;query='';status=filter;page=0;
      for(const b of host.querySelectorAll('nav [data-vs]'))b.setAttribute('aria-pressed',String(b.dataset.vs===key));
      toolbar();load(success);
    }
    const row=el=>data.items[el.closest('[data-row]')?.dataset.row];
    function decimal(value,places=2){
      const s=shopDigits(value).replace('٫','.');
      if(!(places?/^\d+(\.\d{1,2})?$/:/^\d+$/).test(s))throw Error('invalid_field');
      return Math.round(Number(s)*10**places);
    }
    const baskets=new WeakMap();
    function basket(f){
      if(!baskets.has(f))baskets.set(f,{extra:[],options:[],page:0});
      return baskets.get(f);
    }
    async function picker(f,page=0){
      const state=basket(f),out=f.querySelector('[data-picker]'),more=f.querySelector('[data-vs=more]');
      more.disabled=true;
      out.textContent=t('Loading…','جارٍ التحميل…');
      try{
        const params={view,page};
        if(view==='products')params.bundle=row(f).id;
        const result=await api(params);
        state.page=page;
        state.options=result.items.filter(r=>![row(f),...state.extra].some(v=>v.sku===r.sku));
        out.innerHTML=(state.options.length?`<label>${t('Choose another product','اختر منتجًا آخر')}
          <select data-options>${state.options.map((r,i)=>`<option value="${i}">${esc(name(r))} · ${esc(r.sku)} · ${esc(shopMoney((r.price??r.retailMinor)/100))}</option>`).join('')}</select></label>
          ${btn('append',t('Add to this order','إضافة لهذا الطلب'),true)}`:t('No more products on this page.','لا توجد منتجات أخرى في هذه الصفحة.'))+
          (page?btn('back',t('Previous','السابق')):'')+((page+1)*result.pageSize<result.total?btn('forward',t('Next','التالي')):'');
        out.querySelector('select,button')?.focus();
      }catch(error){out.textContent=failure(error.message);}
      finally{more.disabled=false;}
    }
    function changeLines(f,b,key){
      const state=basket(f),extras=f.querySelector('[data-extras]');
      if(key==='more'||key==='back'||key==='forward')return picker(f,key==='more'?0:state.page+(key==='back'?-1:1));
      if(key==='append'){
        const r=state.options[Number(f.querySelector('[data-options]').value)];
        if(!r||state.extra.length>=11)return;
        state.extra.push(r);
        extras.insertAdjacentHTML('beforeend',`<fieldset><legend>${esc(name(r))} · ${esc(r.sku)}</legend>
          ${cash(r.price??r.retailMinor)}${r.setupMinor?' + '+t('Setup','التجهيز')+' '+cash(r.setupMinor):''}
          ${r.stock!=null?' · '+t('Available','متاح')+' '+num(r.stock):''}
          ${input('extra',t('Quantity','الكمية'),1,'text',5,'inputmode="numeric"')}
          ${btn('remove',t('Remove','إزالة'))}</fieldset>`);
        extras.lastElementChild.querySelector('input').focus();
      }else{
        const el=b.closest('fieldset');
        state.extra.splice([...extras.children].indexOf(el),1);
        el.remove();
      }
      f.querySelector('[data-picker]').replaceChildren();
      f.querySelector('[data-vs=more]').disabled=state.extra.length>=11;
      if(key==='remove')f.querySelector('[data-vs=more]').focus();
      calculate(f);
    }
    function calculate(f){
      const inputs=f.querySelectorAll('[name=quantity],[name=extra]');
      let total=0,profit=0,problem='';
      const lines=[row(f),...basket(f).extra].map((r,i)=>{
        const quantity=shopCount(inputs[i].value),unit=r.price??r.retailMinor,setup=r.setupMinor??0;
        if(!quantity)problem=t('Use 1 to 10,000 whole units.','أدخل عددًا صحيحًا من ١ إلى ١٠٬٠٠٠.');
        else if(r.stock!=null&&quantity>r.stock)problem=t('Not enough stock','المخزون غير كافٍ')+' · '+esc(name(r));
        const earning=shop?undefined:quantity*(r.profitMinor??(unit-Math.floor((unit*r.fee+5000)/10000)));
        total+=quantity*unit+setup;profit+=earning||0;
        return {quantity,unit,setup,earning,sku:r.sku,expectedRevision:r.revision,productId:view==='products'?r.id:null};
      });
      f.querySelector('output').innerHTML=problem||`${t('Subtotal before shipping','المجموع قبل الشحن')} ${cash(total)}
        ${shop?'':' · '+t('After payment you earn','مستحقاتك بعد الدفع')+' '+cash(profit)}`;
      return problem?null:lines;
    }
    function previewRefund(f,fill=false){
      const o=row(f),out=f.querySelector('output');
      try{
        const amountFor=(key,max,places=2)=>{
          const field=f.elements.namedItem(key);
          if(!field)return 0;
          if(fill&&places)field.value=String(max/100);
          const value=decimal(field.value,places);
          if(value>max)throw Error();
          return value;
        };
        const shipping=amountFor('shipping',o.shipping-o.shipping_refunded);
        let total=shipping,debit=0;
        const lines=o.lines.map((l,i)=>{
          const gross=l.unit*l.quantity;
          const amount=amountFor('amount'+i,gross-l.refunded);
          const setup=amountFor('setup'+i,l.setup-l.setupRefunded);
          const restock=amountFor('restock'+i,Math.floor((amount+l.refunded)/l.unit)-l.restocked,0);
          total+=amount+setup;
          debit+=Number((BigInt(amount+l.refunded)*BigInt(l.earning)+BigInt(gross)/2n)/BigInt(gross))-l.reversed;
          return {amount,setup,restock};
        });
        out.innerHTML=t('Refund','الاسترداد')+' '+cash(total)+' · '+t('Earnings reversed','المستحقات المخصومة')+' '+cash(debit)
          +(o.source==='resale'?'':' · '+t('DUKAAN fee reversed','عمولة دكان المخصومة')+' '+cash(lines.reduce((n,l)=>n+l.amount,0)-debit));
        return total?{shipping,lines}:null;
      }catch{out.textContent=failure('refund_limit');return null;}
    }
    host.oninput=e=>{
      const f=e.target.form;if(!f)return;
      if(['quantity','extra'].includes(e.target.name))calculate(f);
      if(f.dataset.write==='refund')previewRefund(f);
      if(f.dataset.write==='transition'&&e.target.name==='shipping'){
        const out=f.querySelector('output');
        try{out.innerHTML=t('Total with shipping','الإجمالي مع الشحن')+' '+cash(subtotal(row(f))+decimal(e.target.value));}
        catch{out.textContent=failure('invalid_field');}
      }
    };
    host.onchange=e=>{
      if(e.target.name!=='photos')return;
      const preview=e.target.form.querySelector('[data-preview]');preview.replaceChildren();
      const files=[...e.target.files];
      if(files.length>4||files.some(x=>x.size>5*1024*1024)||files.reduce((n,x)=>n+x.size,0)>12*1024*1024){
        preview.textContent=failure('photo_limit');return;
      }
      for(const file of files){
        const img=document.createElement('img');img.alt=file.name;preview.append(img);
        const reader=new FileReader();reader.onload=()=>{img.src=reader.result;};reader.readAsDataURL(file);
      }
    };
    host.onsubmit=async e=>{
      e.preventDefault();if(writing)return;
      const f=e.target,d=Object.fromEntries(new FormData(f)),action=f.dataset.write;
      if(!action){query=d.q.trim();status=d.status||'';page=0;load();return;}
      const r=row(f),feedback=f.querySelector('[role=status]');
      const payload={...d,action,id:r?.id||crypto.randomUUID(),expectedRevision:r?.revision||0};
      try{
        if('price' in d)payload.price=decimal(d.price);
        if('stock' in d)payload.stock=decimal(d.stock,0);
        if('feeBps' in d)payload.feeBps=d.feeBps===''?null:decimal(d.feeBps);
        payload.consent=d.consent==='on';
        if(action==='checkout'){payload.lang=lang;payload.settingsRevision=Number(d.settingsRevision);}
        if(action==='review')payload.brandReviewed=d.brandReviewed==='on';
        if(action==='transition')payload.branded=d.branded==='on';
        if(action==='refund'||action==='reviewTransfer')payload.confirmed=d.confirmed==='on';
        if(action==='reviewTransfer'){
          payload.attempt=r.attempt;
          if(d.decision==='approve')payload.amount=decimal(d.amount);
        }
        if(action==='order'){
          f.dataset.requestKey||=crypto.randomUUID();
          payload.requestKey=f.dataset.requestKey;
          payload.lines=calculate(f);
          if(!payload.lines)return;
        }
        if(action==='transition'&&'shipping' in d)payload.shipping=decimal(d.shipping);
        if(action==='refund'){
          const credit=previewRefund(f);
          if(!credit)throw Error('refund_limit');
          Object.assign(payload,credit);
        }
        writing=true;f.querySelector('button[type=submit]').disabled=true;
        feedback.textContent=t('Saving…','جارٍ الحفظ…');
        let body=payload;
        if(action==='product'){
          const files=f.elements.photos.files;
          payload.remove=new FormData(f).getAll('remove');
          delete payload.photos;
          if(files.length||payload.remove.length){
            body=new FormData();body.set('payload',JSON.stringify(payload));
            for(const file of files)body.append('photos',file);
          }
        }
        const saved=await api({},body);
        if(!alive)return;
        if(saved.url){location.assign(saved.url);return;}
        const success=action==='checkout'&&saved.simulated?t('Local simulation only. Use Verify payment in admin.','محاكاة محلية فقط. تحقق من الدفع في لوحة الإدارة.'):t('Saved','تم الحفظ')+(action==='order'?' · '+saved.id:'');
        if(action==='order'){selected=null;switchView('orders',success);}
        else await load(success);
        message.tabIndex=-1;message.focus();
      }catch(error){feedback.textContent=failure(error.message);}
      finally{writing=false;f.querySelector('button[type=submit]').disabled=false;}
    };
    host.onclick=async e=>{
      const b=e.target.closest('[data-vs]');if(!b||writing)return;
      const key=b.dataset.vs;
      if(['more','append','remove','back','forward'].includes(key))return changeLines(b.form,b,key);
      if(key==='full'){previewRefund(b.form,true);return;}
      if(b.dataset.filter){
        switchView(key,'',b.dataset.filter);
        tools.querySelector('input').focus();return;
      }
      if(key==='copy'){
        const url=b.closest('article').querySelector('[data-referral]').href,out=b.nextElementSibling;
        try{
          await navigator.clipboard.writeText(url);
          out.textContent=t('Referral link copied.','تم نسخ رابط الإحالة.');
        }catch{
          out.innerHTML=`<label>${t('Copy this link','انسخ هذا الرابط')}<input dir="ltr" readonly value="${esc(url)}"></label>`;
          out.querySelector('input').select();
        }
        return;
      }
      if(key==='events'){
        const r=row(b),out=b.nextElementSibling;
        b.disabled=true;
        try{
          const log=await api({view:'events',id:r.id,page:Number(b.dataset.logPage||0)});
          out.insertAdjacentHTML('beforeend',log.items.map(v=>`<p>${date(v.created_at)} · ${label(v.action)} · <bdi>${esc(v.actor)}</bdi> <bdi>${esc(v.detail)}</bdi></p>`).join('')||t('No activity.','لا يوجد نشاط.'));
          b.dataset.logPage=String(log.page+1);b.hidden=(log.page+1)*log.pageSize>=log.total;
        }catch(error){out.textContent=failure(error.message);}
        finally{b.disabled=false;}
        return;
      }
      if(key==='next'||key==='prev'){page+=key==='next'?1:-1;await load();tools.querySelector('input').focus();return;}
      if(key==='refresh'){load();return;}
      if(key==='use'){selected=row(b);switchView('catalogue');tools.querySelector('input').focus();return;}
      if(key==='deselect')selected=null;
      switchView(['deselect','clear'].includes(key)?view:key);
    };
    const memberChange=()=>{if(shop&&!writing&&!results.querySelector('details[open]'))load();};
    if(shop)window.addEventListener('dukaan-offers',memberChange);
    const orderId=admin&&studioRoute().match(/^#\/admin\/market\/orders\/([a-f0-9-]{36})$/i);
    if(orderId){view='orders';query=orderId[1];host.querySelector('nav [data-vs=orders]').setAttribute('aria-pressed','true');toolbar();load();}
    else {
      const section=studioRoute().split('/').pop();
      switchView(Array.from(host.querySelectorAll('nav [data-vs]')).some(b=>b.dataset.vs===section)?section:'products');
    }
    return ()=>{alive=false;request?.abort();window.removeEventListener('dukaan-offers',memberChange);};
  }
  return {page,mount};
})();
