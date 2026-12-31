const dukaanPartners = (() => {
  const endpoint = '/api/partners';
  const t = (en, ar) => studioText(en, ar);
  const locale = () => lang === 'ar' ? 'ar-QA-u-nu-arab' : 'en-QA';
  const roleNames = {influencer:['Influencer','مؤثّر'], vendor:['Vendor','بائع'], supplier:['Supplier','مورّد']};
  const methods = {contact:['Arrange with the team','التنسيق مع الفريق'], bank_transfer:['Bank transfer','تحويل مصرفي'], wallet:['Digital wallet','محفظة رقمية']};
  const accountStates = {pending:['Under review','قيد المراجعة'], active:['Active','نشط'], paused:['Paused','موقوف مؤقتاً'], declined:['Declined','مرفوض']};
  const referralStates = {open:['Enquiry received','تم استلام الطلب'], quoted:['Quote sent','أُرسل عرض السعر'], changes_requested:['Changes requested','طُلب تعديل العرض'], declined:['Declined','رُفض العرض'], expired:['Expired','انتهت صلاحية العرض'], approved:['Approved','تمت الموافقة'], credited:['Earning recorded','سُجّل الربح']};
  const tabNames = {overview:['Overview','نظرة عامة'],rates:['Product rates','أسعار المنتجات'], referrals:['Referrals','الإحالات'], entries:['Transactions','المعاملات'], payouts:['Payouts','طلبات الصرف'], profile:['Profile','الملف الشخصي']};
  const earningsLabels = {recoverable:['Overpayment offset against future earnings','دفعة زائدة تُخصم من الأرباح القادمة'], available:['Available to request','المتاح للصرف'], reserved:['Held for payout','محجوز لطلبات الصرف'], balance:['Net balance','صافي الرصيد'], pending:['Pending estimates','الأرباح التقديرية المعلّقة'], earned:['Total earned','إجمالي الأرباح'], paid:['Total paid','إجمالي المدفوعات']};
  const payoutStates = {requested:['Requested','طُلب الصرف'],approved:['Approved','معتمد'],paid:['Paid','مدفوع'],declined:['Declined','مرفوض']};
  const profileFields = ['name','company','phone','website','locale','payoutMethod','payoutContact'];
  const pair = value => Array.isArray(value) ? String(value[lang === 'ar' ? 1 : 0] ?? '') : '';
  const textFor = (labels, key) => Object.hasOwn(labels, key) ? pair(labels[key]) : '—';
  const num = value => new Intl.NumberFormat(locale()).format(value);
  const cash = value => Number.isSafeInteger(value) ? new Intl.NumberFormat(locale(), {style:'currency', currency:'QAR'}).format(value / 100) : '—';
  const percentage = value => Number.isFinite(value) ? new Intl.NumberFormat(locale(), {style:'percent', maximumFractionDigits:2}).format(value / 10000) : '—';
  const bdi = value => '<bdi>' + esc(value) + '</bdi>';
  let resume = null, pendingWrite = null;

  function date(value, withTime=false) {
    if (value == null) return '—';
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return '—';
    const options={year:'numeric',month:'short',day:'numeric',timeZone:'Asia/Qatar'};
    if(withTime)Object.assign(options,{hour:'numeric',minute:'2-digit'});
    return `<time datetime="${d.toISOString()}">${esc(new Intl.DateTimeFormat(locale(),options).format(d))}</time>`;
  }

  const shopOrigin=()=>location.hostname==='fidukaan.fidukaan.workers.dev'?'https://fidukaan.com':location.origin;
  const portalPath=()=>'/partners'+(lang==='ar'?'?lang=ar':'');
  const signOut=login=>login?.username?
    `<button class="partner-exit" type="button" data-partner-logout>${t('Sign out','تسجيل الخروج')}</button>`:
    `<a class="partner-exit" href="/signout-with-chatgpt?return_to=${encodeURIComponent(portalPath())}">${t('Sign out','تسجيل الخروج')}</a>`;

  function referralLink(code, sku) {
    const link = new URL(sku?ServiceQuotes.productPath(lang,sku):'/'+lang+'/shop',shopOrigin());
    link.searchParams.set('ref', code);
    return link.href;
  }

  function photo(src) {
    return typeof src === 'string' && (/^\/api\/catalogue\/photo\?id=[a-f0-9]{64}$/.test(src) ||
      /^(?:products|shop-media)\/[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g)$/i.test(src)) ? src : '';
  }

  function signInURL() {
    const section=studioRoute().replace(/\/$/,'');
    const destination=portalPath()+(['#/partners/payouts','#/partners/store'].includes(section)?section:'');
    const url=new URL('/signin-with-chatgpt',location.origin);
    url.searchParams.set('return_to',destination);
    return url.href;
  }

  async function api(body, pages, signal) {
    const url = body ? endpoint : endpoint + '?' + new URLSearchParams({refPage:pages.referrals,refState:pages.refState||"", entryPage:pages.entries, payoutPage:pages.payouts??0});
    const options = {method:body ? 'POST' : 'GET', credentials:'same-origin', cache:'no-store', signal};
    if (body) { options.headers = {'Content-Type':'application/json'}; options.body = JSON.stringify(body); }
    const response = await fetch(url, options);
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      const error = Error(data?.error || 'request');
      Object.assign(error, {status:response.status, field:data?.field});
      throw error;
    }
    return data;
  }

  function accountBadge(status) {
    return `<span class="partner-badge" data-partner-status="${esc(status)}">${esc(textFor(accountStates,status))}</span>`;
  }

  function page() {
    return `<main class="partner-shell" data-partners>
      ${studioNavigation('#/shop/bag', t('Quote bag','سلّة عرض السعر'))}
      <div class="partner-wrap"><div data-partner-body aria-busy="true"><p role="status">${t('Loading your partner account…','جارٍ تحميل حساب الشريك…')}</p></div>
      <div class="partner-toast" data-partner-toast role="status" aria-live="polite" hidden></div></div></main>`;
  }

  function access() {
    return `<section class="partner-access partner-welcome"><div>
      <h1>${t('Partner sign in','دخول الشركاء')}</h1>
      <form method="post" data-partner-login class="partner-login">
        <label>${t('Username','اسم المستخدم')}<input name="username" autocomplete="username" autocapitalize="none" dir="ltr" spellcheck="false" maxlength="32" required></label>
        <label>${t('Password','كلمة المرور')}<span class="partner-pass"><input type="password" name="password" dir="ltr" autocomplete="current-password" maxlength="256" required>
          <button type="button" data-partner-reveal aria-pressed="false">${t('Show','إظهار')}</button></span></label>
        <div class="partner-feedback" data-password-message role="alert"></div>
        <button class="partner-button partner-accent" type="submit">${t('Sign in','تسجيل الدخول')}</button>
      </form>
      <a class="partner-first" data-partner-signin href="${esc(signInURL())}" target="_top">${t('Apply or set up with email','طلب شراكة أو إعداد الحساب بالبريد')} ↗</a>
      <details class="partner-help"><summary>${t('Forgot your password?','نسيت كلمة المرور؟')}</summary>
        ${t('Ask your DUKAAN contact to reset your partner login.','تواصل مع فريق دكان لإعادة تعيين كلمة مرور الشريك.')}</details>
      </div><img src="shop-media/marketplace/gift-box-studio-900.webp" alt="" width="660" height="440"></section>`;
  }

  function loginSettings({login,account}){
    if(!login||!(account.status==='active'||(account.status==='paused'&&login.username)))return '';
    return `<details class="partner-security" ${login.username?'':'open'}>
      <summary>${login.username?t('Change password','تغيير كلمة المرور'):t('Set up username and password','إعداد اسم المستخدم وكلمة المرور')}</summary>
      <form method="post" class="partner-login" data-partner-password>
        <label>${t('Username','اسم المستخدم')}<input name="username" dir="ltr" value="${esc(login.username)}" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="32" required ${login.username?'readonly':''}></label>
        ${login.username?`<label>${t('Current password','كلمة المرور الحالية')}<input type="password" name="currentPassword" dir="ltr" autocomplete="current-password" maxlength="256" required></label>`:''}
        <label>${t('New password · 15 characters minimum','كلمة المرور الجديدة · ١٥ حرفاً على الأقل')}<input type="password" name="password" dir="ltr" autocomplete="new-password" minlength="15" maxlength="256" required></label>
        <label>${t('Confirm new password','تأكيد كلمة المرور الجديدة')}<input type="password" name="confirm" dir="ltr" autocomplete="new-password" minlength="15" maxlength="256" required></label>
        <div class="partner-feedback" data-password-message role="alert"></div>
        <button class="partner-button" type="submit">${t('Save and sign in again','حفظ وتسجيل الدخول مجدداً')}</button>
      </form></details>`;
  }

  function option(value, label, current) {
    return `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
  }

  function profileForm(identity, account, draft) {
    const current = {...(account || {name:identity.name || '', role:'', locale:lang, payoutMethod:'contact'}), ...draft};
    function input(key, label, type, max, extra = '') {
      return `<label>${label}<input name="${key}" type="${type}" maxlength="${max}" value="${esc(current[key] || '')}" ${extra}></label>`;
    }
    const role = account ? `<label>${t('Partner type','نوع الشريك')}<input value="${esc(textFor(roleNames,account.role))}" readonly></label>` :
      `<label>${t('Partner type','نوع الشريك')}<select name="role" required>${option('',t('Choose a type','اختر النوع'),current.role)}${Object.keys(roleNames).map(k => option(k,textFor(roleNames,k),current.role)).join('')}</select></label>`;
    return `<form class="partner-form" data-partner-${account ? 'profile' : 'apply'} novalidate>
      <fieldset><legend>${t('Contact details','بيانات التواصل')}</legend><div class="partner-fields">
      ${input('name',t('Full name','الاسم الكامل'),'text',120,'autocomplete="name" dir="auto" required')}
      ${role}
      <label>${t('Account email','البريد الإلكتروني للحساب')}<input type="email" dir="ltr" value="${esc(identity.email)}" readonly></label>
      ${input('company',t('Company or brand (optional)','الشركة أو العلامة التجارية (اختياري)'),'text',160,'autocomplete="organization" dir="auto"')}
      ${input('phone',t('Phone (optional)','الهاتف (اختياري)'),'tel',40,'autocomplete="tel" dir="ltr"')}
      ${input('website',t('Website (optional)','الموقع الإلكتروني (اختياري)'),'url',500,'autocomplete="url" dir="ltr" placeholder="https://"')}
      <label>${t('Preferred language','اللغة المفضّلة')}<select name="locale">${option('en','English',current.locale)}${option('ar','العربية',current.locale)}</select></label>
      </div></fieldset>
      <fieldset><legend>${t('Payout preferences','تفضيلات استلام المستحقات')}</legend><div class="partner-fields">
        <label>${t('Preferred method','الطريقة المفضّلة')}<select name="payoutMethod">${Object.keys(methods).map(k=>option(k,textFor(methods,k),current.payoutMethod)).join('')}</select></label>
        ${input('payoutContact',t('Payout contact email (optional)','بريد التواصل بشأن المستحقات (اختياري)'),'email',254,'dir="ltr" autocomplete="off"')}
      </div></fieldset>
      <div class="partner-form-actions"><button type="submit" class="partner-button">${account ? t('Save profile','حفظ الملف الشخصي') : t('Submit application','إرسال طلب الشراكة')}</button>
      <p class="partner-feedback" role="status" data-partner-form-status></p></div></form>`;
  }

  function application(data, draft) {
    const {identity, invitation} = data;
    if (invitation) return `<section class="partner-access"><h1>${t('Your partner invitation','دعوتك للشراكة')}</h1>
      <p>${t('Dukaan has invited','وجّه دكان دعوة إلى')} ${bdi(invitation.name || identity.name || identity.email)} ${t('to join as a partner.','للانضمام كشريك.')}</p>
      <dl class="partner-invite-info"><div><dt>${t('Partner type','نوع الشريك')}</dt><dd>${esc(textFor(roleNames,invitation.role))}</dd></div><div><dt>${t('Verified email','البريد الإلكتروني الموثّق')}</dt><dd>${bdi(identity.email)}</dd></div></dl>
      <button class="partner-button partner-accent" type="button" data-partner-claim>${t('Claim invitation','قبول الدعوة')}</button><p class="partner-feedback" role="status" data-partner-form-status></p></section>`;
    return `<header class="partner-heading"><div><h1>${t('Apply to be a partner','تقدّم بطلب شراكة')}</h1>
      <p>${t('Tell the team about your business so they can review your application.','أرسل بياناتك إلى فريق دكان لمراجعة طلب الشراكة.')}</p></div></header>
      <section class="partner-panel">${profileForm(identity,null,draft)}</section>`;
  }

  function share(account) {
    if (account.status !== 'active' || !account.code) return '';
    const link=referralLink(account.code);
    return `<section class="partner-share"><div><h2>${t('Your referral link','رابط الإحالة الخاص بك')}</h2>
      <a href="${esc(link)}" rel="noopener" target="_blank" data-partner-shop-link><bdi dir="ltr">${esc(link)}</bdi> <span aria-hidden="true">↗</span></a></div>
      <div class="partner-share-actions"><button class="partner-button partner-accent" type="button" data-partner-copy="link">${t('Copy shop link','نسخ رابط المتجر')}</button>
        <button class="partner-code" type="button" data-partner-copy="code" aria-label="${esc(t('Copy referral code ','نسخ رمز الإحالة ')+account.code)}"><span>${t('Copy code','نسخ الرمز')}</span> <bdi dir="ltr" data-partner-code>${esc(account.code)}</bdi></button></div></section>`;
  }

  function header(account,login) {
    const notes = {
      pending: t('The team is reviewing your application. You can update your contact and payout details below.','يراجع الفريق طلب الشراكة. يمكنك تحديث بيانات التواصل والمستحقات أدناه.'),
      paused: t('New referrals are paused. You can still review your history and request a payout from your available balance.','تم إيقاف الإحالات الجديدة مؤقتاً. يمكنك مراجعة سجلّك وطلب صرف رصيدك المتاح.'),
      declined: t('Your application was declined. Your submitted details and account history are available below.','رُفض طلب الشراكة. يمكنك الاطّلاع على بياناتك وسجل حسابك أدناه.')
    };
    const store=account.status==='active'&&['vendor','supplier'].includes(account.role);
    return `<header class="partner-heading"><div>
      <p class="partner-identity">${esc(textFor(roleNames,account.role))}${account.company?' · '+bdi(account.company):''} ${accountBadge(account.status)}</p>
      <h1>${bdi(account.name)}</h1></div>
      <div class="partner-session">${signOut(login)}${store?`<a class="vs-entry" href="#/partners/store">${t('My store','متجري')}</a>`:''}</div></header>
      ${account.status !== 'active' ? `<p class="partner-account-note">${esc(notes[account.status] || '')}</p>` : ''}`;
  }

  function earnings(data) {
    const {account,summary}=data;
    const metrics = [['available',summary?.availableMinor],['reserved',summary?.reservedMinor],['balance',summary?.balanceMinor],['pending',summary?.pendingMinor],['earned',summary?.earnedMinor],['paid',summary?.paidMinor]];
    if(summary?.recoverableMinor)metrics.push(['recoverable',summary.recoverableMinor]);
    return `<dl class="partner-metrics">${metrics.map(([key,value])=>`<div><dt>${key==='available'?`<button class="partner-metric-link" type="button" data-partner-open-payouts>${esc(textFor(earningsLabels,key))} <span aria-hidden="true">↗</span></button>`:esc(textFor(earningsLabels,key))}</dt><dd data-partner-metric="${key}">${bdi(cash(value))}</dd></div>`).join('')}</dl>
      ${share(account)}`;
  }

  function nav(tabs, active) {
    return `<div class="partner-tabs" role="tablist" aria-label="${t('Partner workspace','مساحة الشريك')}">${tabs.map(key=>
      `<button id="partner-tab-${key}" role="tab" type="button" data-partner-tab="${key}" aria-selected="${active===key}" aria-controls="partner-content" tabindex="${active===key?0:-1}">${esc(textFor(tabNames,key))}</button>`).join('')}</div>`;
  }

  function rateTools(account, query) {
    const standard=Number.isFinite(account.defaultBps)?`<p>${t('Standard margin','هامش الربح الأساسي')} ${bdi(percentage(account.defaultBps))}</p>`:'';
    return `<div class="partner-section-heading"><div><h2>${t('Your product rates','أسعار منتجاتك')}</h2>${standard}<p>${t('Earnings use the base price paid per piece. Setup, gift packaging and delivery are priced separately.','تُحسب الأرباح على أساس سعر القطعة المدفوع. تُحتسب رسوم التجهيز وتغليف الهدايا والتوصيل بشكل منفصل.')}</p></div>
      <label class="partner-search">${t('Find a product','البحث عن منتج')}<input type="search" data-partner-rate-search value="${esc(query)}" placeholder="${t('SKU or product name','رمز المنتج أو اسمه')}"></label></div>
      <p class="partner-count" data-partner-rate-count role="status"></p><div data-partner-rate-list></div>`;
  }

  function rateTable(offers, code) {
    if (!offers.length) return '';
    const setup=offers.some(offer=>offer.setupMinor>0);
    const prices = [
      ['retailMinor',t('Retail / piece','التجزئة للقطعة')],['netMinor',t('Partner / piece','سعر الشريك للقطعة')],
      ['profitMinor',t('Earning / piece','الربح للقطعة')],['marginBps',t('Margin','هامش الربح')],
      ...(setup?[['setupMinor',t('Setup / design','التجهيز لكل تصميم')]]:[])
    ];
    return `<div class="partner-rate-table" role="table" aria-label="${t('Product rates in Qatari riyals','أسعار المنتجات بالريال القطري')}">
      <div class="partner-rate-row partner-rate-head" role="row"><span role="columnheader">${t('Product','المنتج')}</span>${prices.map(([,title])=>`<span role="columnheader">${title}</span>`).join('')}<span role="columnheader">${t('Share','مشاركة')}</span></div>
      ${offers.map(offer=>{
        const name=pair(offer.name),src=photo(offer.image),link=referralLink(code,offer.sku);
        return `<div class="partner-rate-row" role="row" data-partner-rate="${esc(offer.sku)}"><div class="partner-product" role="rowheader">
          ${src?`<img src="${esc(src)}" width="52" height="52" loading="lazy" alt="">`:''}<div><a data-partner-product-link href="${esc(link)}" target="_blank" rel="noopener">${bdi(name)}</a><small><bdi dir="ltr">${esc(offer.sku)}</bdi></small></div></div>
          ${prices.map(([key,label])=>`<div class="partner-price-cell" role="cell" data-value="${key}"><span aria-hidden="true">${label}</span>${bdi(key==='marginBps'?percentage(offer[key]):cash(offer[key]))}</div>`).join('')}
          <div class="partner-rate-action" role="cell"><button class="partner-link-btn" type="button" data-partner-copy="product" data-sku="${esc(offer.sku)}" aria-label="${esc(t('Copy referral link for ','نسخ رابط الإحالة لمنتج ')+name)}">${t('Copy link','نسخ الرابط')}</button></div></div>`;
      }).join('')}</div>`;
  }

  function lineDetails(lines) {
    if (!Array.isArray(lines) || !lines.length) return '';
    return `<ul class="partner-line-list">${lines.map(line=>`<li><div><strong>${bdi(pair(line.name)||line.sku)}</strong><small><bdi dir="ltr">${esc(line.sku || '')}</bdi></small></div>
      <div><span>${t('Quantity','الكمية')} ${bdi(num(line.quantity))}</span>
      ${Number.isSafeInteger(line.retailMinor)?`<span>${t('Retail per piece','سعر التجزئة للقطعة')} ${bdi(cash(line.retailMinor))}</span>`:''}
      ${Number.isSafeInteger(line.netMinor)?`<span>${t('Partner price per piece','سعر الشريك للقطعة')} ${bdi(cash(line.netMinor))}</span>`:''}
      ${Number.isSafeInteger(line.unitMinor)?`<span>${t('Approved price per piece','السعر المعتمد للقطعة')} ${bdi(cash(line.unitMinor))}</span>`:''}
      ${Number.isSafeInteger(line.profitMinor)?`<span>${t('Earning per piece','الربح لكل قطعة')} ${bdi(cash(line.profitMinor))}</span>`:''}
      ${Number.isSafeInteger(line.amountMinor)?`<span>${t('Line earning','ربح البند')} ${bdi(cash(line.amountMinor))}</span>`:''}</div></li>`).join('')}</ul>`;
  }

  function historyRow(kind, row) {
    if (kind==='referrals') return `<details class="partner-history-item" data-partner-referral="${esc(row.id)}"><summary>
      <div><strong>${esc(textFor(referralStates,row.status))}</strong><small>${date(row.createdAt)}</small></div>
      <div class="partner-history-value"><small>${row.earnedMinor==null?t('Estimated earning','الربح التقديري'):t('Recorded earning','الربح المسجّل')}</small><strong>${bdi(cash(row.earnedMinor??row.estimatedMinor))}</strong></div></summary>
      <div class="partner-history-detail"><p>${t('Enquiry','طلب عرض السعر')} ${bdi(row.id)}</p>${lineDetails(row.lines)}</div></details>`;
    const earning=row.kind==='earning',adjustment=row.kind==='adjustment';
    return `<details class="partner-history-item" data-partner-entry="${esc(row.id)}"><summary>
      <div><strong>${earning?(row.enquiryId?t('Referral earning','ربح الإحالة'):t('Order earning','مستحقات الطلب')):adjustment?t('Commission adjustment','تعديل العمولة'):t('Payout','دفعة مستحقات')}</strong><small>${date(row.createdAt)}</small></div>
      <div class="partner-history-value"><strong>${bdi(cash(row.amountMinor))}</strong></div></summary><div class="partner-history-detail">
      <p>${t('Transaction','المعاملة')} ${bdi(row.id)}</p>
      ${adjustment?`<p>${t('Reason from Dukaan','السبب من دكان')} · ${bdi(row.reason)}</p><p>${t('Revised earnings','الأرباح بعد التعديل')} · ${bdi(cash(row.afterMinor))}</p>`:''}
      ${earning&&row.correctedMinor!==row.amountMinor?`<p>${t('Current earnings','الأرباح الحالية')} · ${bdi(cash(row.correctedMinor))}</p>`:''}
      ${row.reference?`<p>${t('Reference','المرجع')} ${bdi(row.reference)}</p>`:''}${row.enquiryId?`<p>${t('Enquiry','طلب عرض السعر')} ${bdi(row.enquiryId)}</p>`:''}
      ${row.quoteId?`<p>${t('Quote','عرض السعر')} ${bdi(row.quoteId)}</p>`:''}${lineDetails(row.lines)}</div></details>`;
  }

  function historyPages(kind,result) {
    const pages=Math.max(1,Math.ceil(result.total/(result.pageSize||25)));
    if(pages<=1)return '';
    return `<nav class="partner-pages" aria-label="${t('History pages','صفحات السجل')}"><button type="button" data-partner-page="${kind}" data-partner-direction="prev" ${result.page<=0?'disabled':''}>${t('Previous','السابق')}</button>
      <span>${t('Page ','الصفحة ')}${num(result.page+1)} ${t('of','من')} ${num(pages)}</span><button type="button" data-partner-page="${kind}" data-partner-direction="next" ${result.page+1>=pages?'disabled':''}>${t('Next','التالي')}</button></nav>`;
  }

  function stages(data,overview=false){
    const {summary,referrals}=data;
    const counts=summary.byStage||{};
    return `<div class="vendor-stages" role="group" aria-label="${t('Filter referrals','تصفية الإحالات')}">
      ${['',...Object.keys(referralStates)].map(key=>`<button type="button" data-ref-stage="${key}" ${overview?'':'aria-pressed="'+((referrals.filter||'')===key)+'"'}>
        ${key?esc(textFor(referralStates,key)):t('All referrals','كل الإحالات')} <b>${num(key?(counts[key]||0):summary.referralCount)}</b></button>`).join('')}</div>`;
  }

  function referralOverview(data){
    return `<div class="partner-section-heading"><div><h2>${t('Referral overview','ملخّص الإحالات')}</h2>
      <p>${t('Select a stage to see referrals. Earnings are recorded after payment is confirmed.','اختر مرحلة لعرض الإحالات. تُسجّل الأرباح بعد تأكيد الدفع.')}</p></div>
      <button type="button" class="partner-link-btn" data-vendor-refresh>${t('Refresh','تحديث')}</button></div>
      ${stages(data,true)}
      `;
  }

  function historyPanel(kind, data) {
    const result=data[kind]||{items:[],total:0,page:0,pageSize:25}, items=result.items||[];
    return `<div class="partner-section-heading"><div><h2>${esc(textFor(tabNames,kind))}</h2>
      <p>${kind==='referrals'?t('Customer approval creates a pending estimate. Earnings are added to your balance when Dukaan confirms payment.','تظهر الأرباح كتقدير عند موافقة العميل على العرض وتُضاف إلى رصيدك عندما يؤكّد دكان استلام الدفعة.'):t('Review recorded earnings and payments from Dukaan.','راجع الأرباح المسجّلة والمدفوعات من دكان.')}</p></div><span class="partner-total">${t('Total','الإجمالي')} ${bdi(num(result.total))}</span></div>
      ${kind==='referrals'?stages(data):''}
      ${items.length?items.map(row=>historyRow(kind,row)).join(''):`<p class="partner-empty">${kind==='referrals'?t('No referrals yet.','لا توجد إحالات بعد.'):t('No transactions yet.','لا توجد معاملات بعد.')}</p>`}
      ${historyPages(kind,result)}`;
  }

  function amountMinor(input) {
    let amount=shopDigits(input).replace(/٫/g,'.');
    if(/^\d{1,3}(?:[,٬]\d{3})+(?:\.\d{0,2})?$/.test(amount))amount=amount.replace(/[,٬]/g,'');
    else if(/^\d*,\d{1,2}$/.test(amount))amount=amount.replace(',','.');
    if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(amount))return null;
    const [whole,fraction='']=amount.split('.');
    const value=Number(whole+fraction.padEnd(2,'0'));
    return Number.isSafeInteger(value)&&value>0?value:null;
  }

  function amountInput(value) {
    const digits=String(value).padStart(3,'0'),raw=digits.slice(0,-2)+'.'+digits.slice(-2);
    return lang==='ar'?raw.replace(/\d/g,d=>String.fromCharCode(1632+Number(d))).replace('.','٫'):raw;
  }

  const unresolved = intent => !!intent && !intent.confirmedId && !intent.rejected;
  async function payoutRecord(partnerId,change) {
    const key='partner-payout-intent/'+partnerId;
    function newest(a,b){
      if(!a)return b;
      return b&&(b.sequence||0)>(a.sequence||0)?b:a;
    }
    async function readOrChange(){
      const copies=[];
      for(const name of ['localStorage','sessionStorage']){
        try{
          const storage=window[name],raw=storage.getItem(key);
          copies.push({value:raw?JSON.parse(raw):null,save:value=>storage.setItem(key,JSON.stringify(value))});
        }catch{}
      }
      try{
        copies.push({value:history.state?.[key],save:value=>history.replaceState({...history.state,[key]:value},'')});
      }catch{}
      const backup=copies.reduce((result,copy)=>newest(result,copy.value),null);
      function updated(stored){
        const current=newest(stored,backup);
        if(!change)return current;
        const next=change(current);
        return next&&next!==current?{...next,sequence:(current?.sequence||0)+1}:current;
      }
      let value,saved=false;
      try{
        const record=await shopRecord(key,change?updated:undefined);
        value=change?record:updated(record);saved=true;
      }catch{value=updated(null);}
      if(change&&value){
        for(const copy of copies)try{copy.save(value);saved=true;}catch{}
        if(!saved)throw Error('payout_storage');
      }
      return value;
    }
    // Coordinate durable fallback copies across tabs when browser database access is restricted.
    try{if(navigator.locks)return await navigator.locks.request(key,readOrChange);}
    catch(error){if(!['SecurityError','NotAllowedError'].includes(error.name))throw error;}
    return readOrChange();
  }
  // A retry, another tab, or a remount must resolve the saved intent before issuing a new key.
  async function sendPayout(partnerId,observed,amount) {
    const intent=await payoutRecord(partnerId,current=>{
      if(unresolved(observed)||(current?.requestKey??null)!==(observed?.requestKey??null)||unresolved(current))return current;
      return {requestKey:crypto.randomUUID(),amountMinor:amount};
    });
    if(!unresolved(intent)||intent.amountMinor!==amount)return {kind:'changed',intent};
    let outcome;
    try{
      const result=await api({action:'requestPayout',amountMinor:intent.amountMinor,requestKey:intent.requestKey});
      if(typeof result.id!=='string'||!result.id||!Object.hasOwn(payoutStates,result.status))throw Error('unconfirmed');
      outcome={confirmedId:result.id};
      dukaanPayoutNotices.changed();
    } catch(error) {
      if(error.status===409&&['insufficient_balance','request_conflict'].includes(error.message))outcome={rejected:error.message};
      else if(error.status===400&&error.message==='invalid_field')outcome={rejected:'amount'};
      else throw error;
    }
    const saved=await payoutRecord(partnerId,current=>current?.requestKey===intent.requestKey?{...intent,...outcome}:current);
    return {kind:outcome.rejected||'confirmed',intent:saved};
  }

  function payoutNotice(key,intent) {
    if(key==='confirmed'&&intent?.confirmedId)return t('Payout request received. Reference ','تم استلام طلب الصرف. المرجع ')+intent.confirmedId;
    if(key==='amount')return t('Enter a positive QAR amount with up to two decimal places.','أدخل مبلغاً موجباً بالريال القطري وبمنزلتين عشريتين كحدّ أقصى.');
    if(key==='insufficient_balance')return t('This amount exceeds your available balance. Review the balance and enter a smaller amount.','يتجاوز المبلغ رصيدك المتاح. راجع الرصيد وأدخل مبلغاً أصغر.');
    if(key==='request_conflict')return t('This reference belongs to another request. Review your payout history before starting a new request.','هذا المرجع مرتبط بطلب آخر. راجع سجل الصرف قبل تقديم طلب جديد.');
    if(key==='payout_storage')return t('The request reference could not be saved on this device. Allow site storage and refresh the account to try again.','تعذّر حفظ مرجع الطلب على هذا الجهاز. اسمح بتخزين بيانات الموقع ثم حدّث الحساب للمحاولة مجدداً.');
    if(unresolved(intent)||key==='unconfirmed')return t('The result of your previous request is unconfirmed. Retry the same request to check its status.','لم تتأكّد نتيجة طلبك السابق. أعد محاولة الطلب نفسه للتحقّق من حالته.');
    if(key==='changed')return t('The request changed in another tab. Review the current details.','تغيّر الطلب في علامة تبويب أخرى. راجع التفاصيل الحالية.');
    return '';
  }

  function payoutRow(row) {
    const times=[['requested','requestedAt'],['approved','approvedAt'],['paid','paidAt'],['declined','declinedAt']];
    return `<article class="partner-payout-row" data-partner-payout-request="${esc(row.id)}"><header>
      <strong>${bdi(cash(row.amountMinor))}</strong><span class="partner-badge" data-payout-state="${esc(row.status)}">${esc(textFor(payoutStates,row.status))}</span></header>
      <dl class="partner-payout-dates">${times.filter(([,field])=>row[field]!=null).map(([key,field])=>
        `<div><dt>${esc(textFor(payoutStates,key))}</dt><dd>${date(row[field],true)}</dd></div>`).join('')}</dl>
      ${row.status==='paid'&&row.reference?`<p>${t('Transfer reference','مرجع التحويل')} <bdi dir="auto">${esc(row.reference)}</bdi></p>`:''}
      ${row.status==='declined'&&row.declineReason?`<p>${t('Reason','السبب')} <bdi dir="auto">${esc(row.declineReason)}</bdi></p>`:''}
      <details><summary>${t('Request details','تفاصيل الطلب')}</summary><p>${t('Request reference','مرجع الطلب')} ${bdi(row.id)}</p>
      ${row.payoutMethod?`<p>${t('Payout method','طريقة الصرف')} ${esc(textFor(methods,row.payoutMethod))}</p>`:''}
      ${row.payoutContact?`<p>${t('Payout contact','بريد التواصل للصرف')} ${bdi(row.payoutContact)}</p>`:''}</details></article>`;
  }

  function payoutsPanel(data,intent,typed,notice,storageError) {
    const list=data.payoutRequests||{items:[],total:0,page:0,pageSize:25};
    const available=data.summary?.availableMinor,locked=unresolved(intent);
    const canRequest=data.account.claimed!==false&&(locked||Number.isSafeInteger(available)&&available>0)&&!storageError;
    const feedback=payoutNotice(storageError?'payout_storage':notice,intent);
    return `<div class="partner-section-heading"><div><h2>${t('Request a payout','طلب صرف المستحقات')}</h2>
      <p>${t('Requested funds are held while Dukaan reviews the payout.','يُحجز المبلغ المطلوب أثناء مراجعة دكان لطلب الصرف.')}</p></div>
      <button class="partner-link-btn" type="button" data-partner-payout-refresh>${t('Refresh','تحديث')}</button></div>
      <form class="partner-payout-form" data-partner-payout-form novalidate><div>
      <label for="partner-payout-amount">${t('Amount (QAR)','المبلغ (ر.ق)')}<input id="partner-payout-amount" name="amount" type="text" dir="auto" inputmode="decimal" maxlength="24" autocomplete="off" required aria-describedby="partner-payout-available partner-payout-feedback" value="${esc(locked?amountInput(intent.amountMinor):typed)}" ${locked?'readonly':!canRequest?'disabled':''}></label>
      <button class="partner-button" type="submit" data-partner-payout-submit ${canRequest?'':'disabled'}>${locked?t('Retry same request','إعادة محاولة الطلب نفسه'):t('Request payout','إرسال طلب الصرف')}</button></div>
      <p id="partner-payout-available">${t('Available to request','المتاح للصرف')} ${bdi(cash(available))}</p>
      <p id="partner-payout-feedback" class="partner-feedback" data-partner-payout-status data-feedback="${esc(notice)}" role="status" aria-live="polite">${esc(feedback)}</p></form>
      <div class="partner-section-heading partner-payouts-heading"><div><h2>${t('Payout history','سجل طلبات الصرف')}</h2><p>${t('Times are shown in Qatar time.','تُعرض الأوقات بتوقيت قطر.')}</p></div>
      <span class="partner-total">${t('Total requests','إجمالي الطلبات')} ${bdi(num(list.total))}</span></div>
      ${list.items.length?list.items.map(payoutRow).join(''):`<p class="partner-empty">${t('No payout requests yet.','لا توجد طلبات صرف بعد.')}</p>`}${historyPages('payouts',list)}`;
  }

  function readForm(form, isApplication) {
    const values = {};
    for (const key of (isApplication ? ['role',...profileFields] : profileFields)) values[key]=form.elements[key].value.trim();
    return values;
  }

  function profileProblem(form, values) {
    if (!values.name) return ['name',t('Enter your full name.','أدخل اسمك الكامل.')];
    if (form.hasAttribute('data-partner-apply') && !Object.hasOwn(roleNames,values.role)) return ['role',t('Choose your partner type.','اختر نوع الشريك.')];
    if (values.website) {
      let valid=false;
      try { const url=new URL(values.website);valid=['http:','https:'].includes(url.protocol)&&!!url.hostname&&!url.username&&!url.password; } catch {}
      if (!valid) return ['website',t('Enter a website beginning with https:// or http://.','أدخل رابط موقع يبدأ بـ https:// أو http://.')];
    }
    if (values.payoutContact && form.elements.payoutContact.validity.typeMismatch) return ['payoutContact',t('Enter a valid payout contact email.','أدخل بريداً إلكترونياً صالحاً للتواصل بشأن المستحقات.')];
    return null;
  }

  function mount(host = document.querySelector('[data-partners]')) {
    if (!host) return ()=>{};
    const body=host.querySelector('[data-partner-body]'),toast=host.querySelector('[data-partner-toast]');
    const route=location.hash,previous=resume;
    resume=null;
    const initialTab=route.replace(/\/$/,'')==='#/partners/payouts'?'payouts':'overview';
    let alive=true,data=null,currentTab=initialTab,query='',draft=null,draftRevision=null,dirty=false,writing=false,timer=0;
    let payoutAmount='',payoutMessage='',payoutIntent=null,payoutStorageError=false;
    let notices=null,noticeAccount=null;
    let pageNumbers=previous?.pages||{referrals:0,entries:0,payouts:0},controller=null,requestNumber=0,restored=false;

    function notify(message) {
      if(!alive)return;
      clearTimeout(timer);
      toast.hidden=!message;toast.textContent=message;
      if(message)timer=setTimeout(()=>{toast.hidden=true;},4500);
    }
    function tabs() {
      const choices=['referrals','entries','payouts','profile'];
      if(data.account.status==='active')choices.unshift('rates');
      if(data.account.status==='pending')return ['profile'];
      choices.unshift('overview');
      return choices;
    }
    function rememberForm() {
      const form=body.querySelector('[data-partner-apply],[data-partner-profile]');
      if(dirty&&form)draft=readForm(form,form.hasAttribute('data-partner-apply'));
    }
    function drawRates() {
      const list=body.querySelector('[data-partner-rate-list]');if(!list)return;
      const words=shopSearchText(query).split(/\s+/).filter(Boolean);
      const offers=(data.offers||[]).filter(offer=>{
        if(offer.active===false)return false;
        const names=Array.isArray(offer.name)?offer.name:[];
        const group=Object.hasOwn(ServiceQuotes.shopGroups,offer.group)?ServiceQuotes.shopGroups[offer.group]:[];
        const text=shopSearchText([offer.sku,...names,...group].join(' '));
        return words.every(word=>text.includes(word));
      });
      const count=body.querySelector('[data-partner-rate-count]');
      count.textContent=offers.length?t('Products','المنتجات')+' · '+num(offers.length):
        words.length?t('No matching products. Try a different SKU or name.','لا توجد منتجات مطابقة. جرّب رمزاً أو اسماً آخر.'):
          t('No partner rates are available yet.','لا توجد أسعار متاحة للشركاء بعد.');
      list.innerHTML=rateTable(offers,data.account.code);
    }
    function clearNotices() {
      notices?.dispose();notices=null;noticeAccount=null;
    }
    function draw() {
      if(!data.account){
        clearNotices();
        body.innerHTML=`<div class="partner-session">${bdi(data.identity.email)} ${signOut()}</div>`+application(data,draft);
        return;
      }
      const choices=tabs();
      if(!choices.includes(currentTab))currentTab='profile';
      const content=currentTab==='overview'?referralOverview(data):currentTab==='rates'?rateTools(data.account,query):
        currentTab==='payouts'?payoutsPanel(data,payoutIntent,payoutAmount,payoutMessage,payoutStorageError):
        currentTab==='profile'?`<div class="partner-section-heading"><div><h2>${t('Your profile','ملفك الشخصي')}</h2>
          <p>${t('Partner since','تاريخ الانضمام')} ${date(data.account.createdAt)}</p></div></div>${loginSettings(data)}${profileForm(data.identity,data.account,draft)}`:
        historyPanel(currentTab,data);
      if(noticeAccount!==data.account.id||!notices){
        clearNotices();
        body.innerHTML='<div data-partner-heading></div><section class="payout-notices" data-partner-notices hidden></section><div data-partner-workspace></div>';
        noticeAccount=data.account.id;
        const saved=previous?.id===noticeAccount&&previous.email===data.identity.email?previous.notices:null;
        notices=dukaanPayoutNotices.mount(body.querySelector('[data-partner-notices]'),'partner',noticeAccount,saved);
      }
      body.querySelector('[data-partner-heading]').innerHTML=header(data.account,data.login);
      const panel=`<section id="partner-content" class="partner-panel" role="tabpanel" aria-labelledby="partner-tab-${currentTab}" tabindex="-1">${content}</section>`;
      const tabsBar=nav(choices,currentTab);
      const workspace=body.querySelector('[data-partner-workspace]');
      // Keep the notification instance mounted while switching tabs.
      workspace.innerHTML=tabsBar+(currentTab==='overview'?earnings(data)+panel:panel);
      const inbox=body.querySelector('[data-partner-notices]');
      if(currentTab==='payouts')workspace.before(inbox);
      else workspace.after(inbox);
      if(currentTab==='rates')drawRates();
    }
    function signIn() {
      clearNotices();
      data=null;draft=null;draftRevision=null;dirty=false;resume=null;
      payoutIntent=null;payoutAmount='';payoutMessage='';
      body.innerHTML=access();
    }
    async function load(focusPanel=false,quiet=false) {
      if(!alive)return;
      const seq=++requestNumber;
      controller?.abort();controller=new AbortController();
      body.setAttribute('aria-busy','true');
      for(const el of body.querySelectorAll('[data-partner-page],[data-partner-payout-refresh],[data-partner-payout-submit]'))el.disabled=true;
      try{
        const result=await api(null,pageNumbers,controller.signal);
        if(!alive||seq!==requestNumber)return;
        if(!result.identity)throw Error('identity');
        let stored=null,storageError=false;
        if(result.account)try{stored=await payoutRecord(result.account.id)||null;}catch{storageError=true;}
        if(!alive||seq!==requestNumber)return;
        if(data&&(data.identity.email!==result.identity.email||data.account?.id!==result.account?.id)){
          query='';dirty=false;draft=null;draftRevision=null;currentTab=initialTab;
          payoutAmount='';payoutMessage='';
        }
        if(!restored&&previous?.email===result.identity.email){
          currentTab=previous.tab;query=previous.query;
          const sameAccount=(result.account?.id??null)===previous.id;
          const alreadySaved=previous.draft&&result.account&&profileFields.every(k=>String(result.account[k]??'')===previous.draft[k]);
          if(sameAccount&&!alreadySaved){draft=previous.draft;dirty=!!draft;draftRevision=previous.draftRevision;}
          if(sameAccount){
            payoutAmount=previous.payoutAmount||'';payoutMessage=previous.payoutMessage||'';
            if(previous.sendingPayout&&stored?.confirmedId){payoutAmount='';payoutMessage='confirmed';}
          }
        }
        if(stored?.confirmedId&&unresolved(payoutIntent)&&payoutIntent.requestKey===stored.requestKey){
          payoutAmount='';payoutMessage='confirmed';
        }
        restored=true;data=result;payoutIntent=stored;payoutStorageError=storageError;
        pageNumbers={refState:result.referrals?.filter||'',referrals:result.referrals?.page??0,entries:result.entries?.page??0,payouts:result.payoutRequests?.page??0};
        draw();
        if(focusPanel)body.querySelector('#partner-content')?.focus();
      } catch(error) {
        if(!alive||seq!==requestNumber||error.name==='AbortError')return;
        if(error.status===401){signIn();return;}
        if(data&&(focusPanel||quiet)){
          pageNumbers={refState:data.referrals?.filter||'',referrals:data.referrals?.page??0,entries:data.entries?.page??0,payouts:data.payoutRequests?.page??0};
          draw();notify(t('Could not refresh these details. Please try again.','تعذّر تحديث هذه التفاصيل. يرجى المحاولة مجدداً.'));return;
        }
        clearNotices();data=null;body.innerHTML=`<section class="partner-panel"><h1>${t('Partner account','حساب الشريك')}</h1>
          <p role="alert">${t('Your account could not be loaded. Please try again.','تعذّر تحميل حسابك. يرجى المحاولة مجدداً.')}</p><button class="partner-button" type="button" data-partner-retry>${t('Try again','حاول مجدداً')}</button></section>`;
      } finally {if(alive&&seq===requestNumber)body.setAttribute('aria-busy','false');}
    }
    async function refreshPayouts() {
      if(!alive||writing||pendingWrite||currentTab!=='payouts'||document.hidden||body.getAttribute('aria-busy')==='true')return;
      const active=document.activeElement;
      const field=body.querySelector('[data-partner-payout-form] [name=amount]'),focused=field&&active===field;
      const selection=focused?[field.selectionStart,field.selectionEnd]:null;
      const focusTarget=['[data-partner-payout-refresh]','[data-partner-tab="payouts"]','#partner-content'].find(s=>active?.matches(s));
      await load(false,true);
      if(!alive||currentTab!=='payouts')return;
      if(focused&&(!document.activeElement||document.activeElement===document.body)){
        const next=body.querySelector('[data-partner-payout-form] [name=amount]');
        if(next&&!next.disabled){next.focus({preventScroll:true});next.setSelectionRange(...selection);}
      }else if(focusTarget&&document.activeElement===document.body)body.querySelector(focusTarget)?.focus({preventScroll:true});
    }
    async function requestPayout(form) {
      if(!data?.account||writing||pendingWrite||payoutStorageError||body.getAttribute('aria-busy')==='true')return;
      const field=form.elements.amount,feedback=form.querySelector('[data-partner-payout-status]'),button=form.querySelector('[data-partner-payout-submit]');
      const retry=unresolved(payoutIntent),amount=retry?payoutIntent.amountMinor:amountMinor(field.value);
      const available=data.summary?.availableMinor;
      if(!amount||(!retry&&(!Number.isSafeInteger(available)||amount>available))){
        payoutMessage=amount?'insufficient_balance':'amount';feedback.textContent=payoutNotice(payoutMessage,payoutIntent);
        field.setAttribute('aria-invalid','true');field.focus();return;
      }
      writing=true;field.readOnly=true;button.disabled=true;feedback.textContent=t('Checking your request…','جارٍ التحقق من طلبك…');
      const id=data.account.id,write=sendPayout(id,payoutIntent,amount);pendingWrite=write;
      try{
        const outcome=await write;
        if(!alive)return;
        payoutIntent=outcome.intent;payoutMessage=outcome.kind;
        if(outcome.kind==='confirmed'||outcome.kind==='changed'){payoutAmount='';}
        if(outcome.kind==='confirmed')pageNumbers={...pageNumbers,payouts:0};
      }catch(error){
        if(!alive)return;
        if(error.status===401){signIn();return;}
        if(error.message==='payout_storage')payoutStorageError=true;
        try{payoutIntent=await payoutRecord(id)||null;}catch{payoutStorageError=true;}
        payoutMessage=payoutStorageError?'payout_storage':'unconfirmed';
      }finally{
        if(pendingWrite===write)pendingWrite=null;
        writing=false;
      }
      if(!alive||!data?.account)return;
      // Keep a definite receipt or the saved retry actionable if the refresh also loses its connection.
      await load(false,true);
    }
    function errorMessage(error) {
      if(error.status===409)return t('Your account has changed. Reload the saved details before continuing.','تغيّر حسابك. أعد تحميل البيانات المحفوظة قبل المتابعة.');
      if(error.status===403)return t('This action is unavailable for this account.','هذا الإجراء غير متاح لهذا الحساب.');
      if(error.status===429)return t('Please wait a moment and try again.','انتظر قليلاً ثم حاول مجدداً.');
      if(error.status===400||error.status===422)return t('Check the details you entered and try again.','راجع البيانات التي أدخلتها ثم حاول مجدداً.');
      return t('Your changes could not be saved. Please try again.','تعذّر حفظ التغييرات. يرجى المحاولة مجدداً.');
    }
    async function mutate(action,form) {
      if(writing||pendingWrite||!data)return;
      const status=body.querySelector('[data-partner-form-status]');
      const payload={action};
      if(form){
        payload.profile=readForm(form,action==='apply');
        const issue=profileProblem(form,payload.profile);
        if(issue){
          status.textContent=issue[1];form.elements[issue[0]].setAttribute('aria-invalid','true');form.elements[issue[0]].focus();return;
        }
      }
      if(action==='profile')payload.expectedRevision=draftRevision??data.account.revision;
      writing=true;
      const controls=form?[...form.querySelectorAll('fieldset,[type=submit]')]:[body.querySelector('[data-partner-claim]')];
      controls.forEach(control=>{control.disabled=true;});
      status.textContent=t('Saving…','جارٍ الحفظ…');
      const write=api(payload);pendingWrite=write;
      try{
        await write;
        if(!alive)return;
        dirty=false;draft=null;draftRevision=null;
        if(action==='claim')currentTab=initialTab;
        await load();
        if(data)notify(action==='apply'?t('Application submitted.','أُرسل طلب الشراكة.'):action==='claim'?t('Invitation claimed.','تم قبول الدعوة.'):t('Profile saved.','حُفظ الملف الشخصي.'));
      } catch(error) {
        if(!alive)return;
        if(error.status===401){signIn();return;}
        status.textContent=errorMessage(error);
        const field=form?.elements.namedItem(error.field||'');
        if(field&&error.status!==409)field.setAttribute('aria-invalid','true');
        if(error.status===409){
          const reload=document.createElement('button');reload.type='button';reload.className='partner-link-btn';
          reload.dataset.partnerReload='';reload.textContent=t('Reload saved details','إعادة تحميل البيانات المحفوظة');status.append(' ',reload);
        }
      } finally {
        if(pendingWrite===write)pendingWrite=null;
        writing=false;
        if(alive)controls.forEach(control=>{control.disabled=false;});
      }
    }
    function setTab(key,focus=false) {
      if(!data?.account||writing||!tabs().includes(key))return;
      rememberForm();currentTab=key;draw();
      if(focus)body.querySelector(focus==='panel'?'#partner-content':'[aria-selected=true]')?.focus({preventScroll:focus!=='panel'});
      if(key==='payouts')refreshPayouts();
    }
    async function copy(button) {
      const {account,offers}=data||{};
      if(account?.status!=='active'||!account.code)return;
      const kind=button.dataset.partnerCopy,sku=button.dataset.sku;
      if(kind==='product'&&!(offers||[]).some(p=>p.sku===sku&&p.active!==false))return;
      const value=kind==='code'?account.code:referralLink(account.code,kind==='product'?sku:null);
      let copied=false;
      try{await navigator.clipboard.writeText(value);copied=true;}catch{}
      if(!alive)return;
      if(!copied){
        const field=document.createElement('textarea');field.value=value;field.setAttribute('readonly','');
        field.className='partner-clipboard';host.append(field);field.select();
        try{copied=document.execCommand('copy');}catch{}
        field.remove();button.focus({preventScroll:true});
      }
      if(copied){notify(kind==='code'?t('Referral code copied.','نُسخ رمز الإحالة.'):t('Referral link copied.','نُسخ رابط الإحالة.'));return;}
      host.querySelector('[data-partner-manual-copy]')?.remove();
      const own=document.createElement('div');own.className='partner-manual';own.dataset.partnerManualCopy='';
      own.innerHTML=`<label>${t('Select and copy this value','حدّد النص وانسخه')}<input dir="ltr" readonly value="${esc(value)}"></label><button type="button" class="partner-link-btn">${t('Close','إغلاق')}</button>`;
      button.closest('.partner-rate-action,.partner-share-actions').append(own);
      own.querySelector('input').focus();own.querySelector('input').select();own.querySelector('button').onclick=()=>{own.remove();button.focus();};
    }
    async function passwordAction(action,form){
      if(writing)return;
      const payload={action},fields=form?.elements;
      const feedback=form?.querySelector('[data-password-message]');
      if(fields){
        payload.username=fields.username.value.trim();
        payload.password=fields.password.value;
        if(action==='credentials'){
          if(payload.password!==fields.confirm.value){
            feedback.textContent=t('Passwords do not match.','كلمتا المرور غير متطابقتين.');fields.confirm.focus();return;
          }
          payload.version=data.login.version;
          payload.currentPassword=fields.currentPassword?.value;
        }
        feedback.textContent='';
      }
      writing=true;
      const button=form?.querySelector('[type=submit]')||body.querySelector('[data-partner-logout]');
      button.disabled=true;
      try{
        const response=await fetch(action==='credentials'?endpoint:endpoint+'/auth',{
          method:'POST',credentials:'same-origin',cache:'no-store',
          headers:{'Content-Type':'application/json','X-Dukaan':'partner'},body:JSON.stringify(payload)
        });
        const result=await response.json();
        if(!response.ok||!result.ok)throw Error(result.error);
        if(!alive)return;
        form?.reset();
        if(action==='login'){
          currentTab=initialTab;query='';pageNumbers={referrals:0,entries:0,payouts:0};
          await load(true);
        }else{
          if(action==='credentials'&&location.hostname==='fidukaan.fidukaan.workers.dev'){
            location.replace(shopOrigin()+portalPath());return;
          }
          ++requestNumber;controller?.abort();signIn();body.setAttribute('aria-busy','false');
          const field=body.querySelector('[name=username]');
          field.value=payload.username||'';field.focus();
          if(action==='credentials')notify(t('Password saved. Sign in again.','تم حفظ كلمة المرور. سجّل الدخول مجدداً.'));
        }
      }catch(error){
        if(!alive)return;
        const messages={
          incorrect:t('Check your username and password.','تحقق من اسم المستخدم وكلمة المرور.'),
          wrong_password:t('Check your current password.','تحقق من كلمة المرور الحالية.'),
          bad_username:t('Use 3–32 letters (a–z), numbers, dots, underscores or hyphens. Start with a letter or number.','استخدم ٣ إلى ٣٢ حرفاً إنجليزياً أو رقماً أو نقطة أو شرطة أو شرطة سفلية. ابدأ بحرف أو رقم.'),
          weak:t('Choose a different password of at least 15 characters.','اختر كلمة مرور مختلفة من ١٥ حرفاً على الأقل.'),
          taken:t('Choose another username.','اختر اسم مستخدم آخر.'),
          slow:t('Too many attempts. Try again in 15 minutes.','محاولات كثيرة. حاول بعد ١٥ دقيقة.'),
          login_changed:t('Login changed. Refresh to sign in again.','تغيّرت بيانات الدخول. حدّث الصفحة لتسجيل الدخول مجدداً.')
        };
        const message=messages[error.message]||t('Could not complete your request. Try again.','تعذّر إكمال الطلب. حاول مجدداً.');
        if(feedback)feedback.textContent=message;else notify(message);
      }finally{writing=false;button.disabled=false;}
    }
    function click(event) {
      const button=event.target.closest('button');if(!button||!host.contains(button)||button.disabled)return;
      if(button.hasAttribute('data-partner-logout')){passwordAction('logout');return;}
      if(button.hasAttribute('data-partner-reveal')){
        const field=button.form.elements.password,show=field.type==='password';
        field.type=show?'text':'password';button.setAttribute('aria-pressed',String(show));
        button.textContent=show?t('Hide','إخفاء'):t('Show','إظهار');return;
      }
      if(button.hasAttribute('data-partner-retry')||button.hasAttribute('data-partner-reload')){
        dirty=false;draft=null;draftRevision=null;load();return;
      }
      if(button.hasAttribute('data-partner-claim')){mutate('claim');return;}
      if(button.hasAttribute('data-vendor-refresh')){notices?.refresh();load(true);return;}

      if(button.hasAttribute('data-ref-stage')){
        pageNumbers={...pageNumbers,refState:button.dataset.refStage,referrals:0};
        currentTab='referrals';load(true);return;
      }
      if(button.hasAttribute('data-partner-open-payouts')){setTab('payouts','panel');return;}
      if(button.hasAttribute('data-partner-payout-refresh')){notices?.refresh();refreshPayouts();return;}
      if(button.hasAttribute('data-partner-tab')){setTab(button.dataset.partnerTab,true);return;}
      if(button.hasAttribute('data-partner-copy')){copy(button);return;}
      if(button.hasAttribute('data-partner-page')){
        const key=button.dataset.partnerPage;
        pageNumbers={...pageNumbers,[key]:pageNumbers[key]+(button.dataset.partnerDirection==='next'?1:-1)};
        load(true);
      }
    }
    function input(event) {
      if(event.target.closest('[data-partner-payout-form]')&&event.target.name==='amount'){
        payoutAmount=event.target.value;payoutMessage='';event.target.removeAttribute('aria-invalid');
        body.querySelector('[data-partner-payout-status]').textContent='';return;
      }
      if(event.target.hasAttribute('data-partner-rate-search')){query=event.target.value;drawRates();return;}
      if(event.target.closest('[data-partner-profile],[data-partner-apply]')){
        if(!dirty)draftRevision=data?.account?.revision??null;
        dirty=true;event.target.removeAttribute('aria-invalid');
        const status=body.querySelector('[data-partner-form-status]');
        if(status&&!status.querySelector('[data-partner-reload]'))status.textContent='';
      }
    }
    function submit(event) {
      const form=event.target;
      if(form.matches('[data-partner-login],[data-partner-password]')){
        event.preventDefault();passwordAction(form.hasAttribute('data-partner-login')?'login':'credentials',form);return;
      }
      if(form.matches('[data-partner-payout-form]')){event.preventDefault();requestPayout(form);return;}
      if(!form.matches('[data-partner-profile],[data-partner-apply]'))return;
      event.preventDefault();mutate(form.hasAttribute('data-partner-apply')?'apply':'profile',form);
    }
    function keys(event) {
      const target=event.target.closest('[data-partner-tab]');if(!target||writing)return;
      const options=tabs(),at=options.indexOf(currentTab),dir=lang==='ar'?-1:1;
      const offset={ArrowRight:dir,ArrowLeft:-dir,Home:-at,End:options.length-1-at}[event.key];
      if(offset===undefined)return;event.preventDefault();setTab(options[(at+offset+options.length)%options.length],true);
    }
    host.addEventListener('click',click);host.addEventListener('input',input);host.addEventListener('submit',submit);host.addEventListener('keydown',keys);
    window.addEventListener('focus',refreshPayouts);document.addEventListener('visibilitychange',refreshPayouts);
    if(pendingWrite)pendingWrite.catch(()=>{}).then(()=>load());else load();
    return ()=>{
      rememberForm();
      resume=location.hash===route&&data?{email:data.identity.email,id:data.account?.id??null,draftRevision,tab:currentTab,query,pages:pageNumbers,draft,payoutAmount,payoutMessage,sendingPayout:writing&&currentTab==='payouts',notices:notices?.snapshot()}:null;
      alive=false;controller?.abort();clearTimeout(timer);clearNotices();
      host.removeEventListener('click',click);host.removeEventListener('input',input);host.removeEventListener('submit',submit);host.removeEventListener('keydown',keys);
      window.removeEventListener('focus',refreshPayouts);document.removeEventListener('visibilitychange',refreshPayouts);
    };
  }
  return {page,mount,referralLink,photo};
})();

function partnersPage(){return dukaanPartners.page();}
function mountPartners(host){return dukaanPartners.mount(host);}
