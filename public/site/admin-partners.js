const dukaanStaffPartners = (() => {
  const endpoint = '/api/admin/partners';
  const t = (english,arabic) => studioText(english,arabic);
  const local = value => Array.isArray(value) ? value[lang === 'ar' ? 1 : 0] || value[0] || '' : String(value ?? '');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const roles = {influencer:['Influencer','مؤثّر'],vendor:['Vendor','بائع'],supplier:['Supplier','مورّد']};
  const statuses = {pending:['Pending review','قيد المراجعة'],active:['Active','نشط'],paused:['Paused','موقوف مؤقتاً'],declined:['Declined','مرفوض']};
  const stages = {open:['Open','مفتوحة'],quoted:['Quoted','أُرسل عرض السعر'],changes_requested:['Changes requested','تعديلات مطلوبة'],
    declined:['Declined','مرفوضة'],expired:['Expired','منتهية الصلاحية'],approved:['Customer approved','وافق العميل'],credited:['Earnings recorded','سُجّلت الأرباح']};
  const payoutMethods = {contact:['Arrange with partner','بالتنسيق مع الشريك'],bank_transfer:['Bank transfer','تحويل بنكي'],wallet:['Wallet','محفظة إلكترونية']};
  const payoutStates = {requested:['Requested','مطلوب'],approved:['Approved for transfer','معتمد للتحويل'],paid:['Paid','مدفوع'],declined:['Declined','مرفوض']};
  const queueFilters = {open:['Awaiting action','بانتظار إجراء'],...payoutStates,all:['All requests','كل الطلبات']};
  const rateKinds = {inherit:['Use account rate','استخدم نسبة الحساب'],percent:['Percentage of unit price','نسبة من سعر القطعة'],net:['Fixed partner price (QAR)','سعر ثابت للشريك (ر.ق.)']};
  const locale = () => lang === 'ar' ? 'ar-QA' : 'en-QA';
  const number = v => new Intl.NumberFormat(locale()).format(v);
  const money = minor => new Intl.NumberFormat(locale(),{style:'currency',currency:'QAR'}).format(minor / 100);
  const cash = minor => `<bdi>${escape(money(minor))}</bdi>`;
  const decimal = hundredths => (hundredths / 100).toFixed(2);
  const pct = bps => new Intl.NumberFormat(locale(),{style:'percent',maximumFractionDigits:2}).format(bps / 10000);
  const keyCache = new Map();
  let current, resume;

  function amount(text, whole = false) {
    const raw = String(text).trim().replace(/[٠-٩]/g, c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/٫/g,'.');
    if (!(whole ? /^\d+$/ : /^\d+(?:\.\d{1,2})?$/).test(raw)) return null;
    const [units,fraction=''] = raw.split('.');
    const value = whole ? Number(units) : Number(units) * 100 + Number(fraction.padEnd(2,'0'));
    return Number.isSafeInteger(value) ? value : null;
  }

  function date(time) {
    return Number.isFinite(time) ? new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Qatar'}).format(time) : '';
  }

  function requestDate(time) {
    return Number.isFinite(time) ? new Intl.DateTimeFormat(locale(),{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Qatar'}).format(time) : '';
  }

  function imageSrc(value) {
    try {
      const url = new URL(value,document.baseURI);
      return value && url.origin === location.origin && /^https?:$/.test(url.protocol) ? url.href : '';
    } catch { return ''; }
  }

  function options(map, value, all) {
    const list = all ? [['',all],...Object.entries(map)] : Object.entries(map);
    return list.map(([key,label])=>`<option value="${escape(key)}" ${value===key?'selected':''}>${escape(local(label))}</option>`).join('');
  }

  function notice(element, message, error = false) {
    element.textContent = message;
    element.classList.toggle('cat-error',error);
    element.setAttribute('role',error?'alert':'status');
  }

  function errorMessage(error) {
    const messages = {
      bad_username:['Use 3–32 letters (a–z), numbers, dots, underscores or hyphens. Start with a letter or number.','استخدم ٣ إلى ٣٢ حرفاً إنجليزياً أو رقماً أو نقطة أو شرطة أو شرطة سفلية. ابدأ بحرف أو رقم.'],
      weak:['Choose a different password of at least 15 characters.','اختر كلمة مرور مختلفة من ١٥ حرفاً على الأقل.'],
      taken:['That username is in use. Choose another.','اسم المستخدم مستخدم. اختر اسماً آخر.'],
      login_changed:['Login changed. Refresh the account before trying again.','تغيّرت بيانات الدخول. حدّث الحساب قبل المحاولة.'],
      sign_in:['Sign in to open the team workspace.','سجّل الدخول لفتح مساحة الفريق.'],not_authorized:['This workspace is available to the site administrator.','مساحة العمل هذه متاحة لمسؤول الموقع.'],
      not_found:['The selected record could not be found.','تعذّر العثور على السجل المحدد.'],duplicate_email:['A partner account already uses that email. Search for the email to open it.','هذا البريد مرتبط بحساب شريك. ابحث عنه لفتح الحساب.'],
      revision_conflict:['The saved terms have changed. Reload the saved version and review your edits.','تغيّرت الشروط المحفوظة. حمّل أحدث إصدار وراجع تعديلاتك.'],
      unavailable_sku:['This SKU is unavailable. Refresh the product prices.','رمز المنتج غير متاح. حدّث أسعار المنتجات.'],
      not_approved:['The referral needs a customer-approved quote.','تحتاج الإحالة إلى عرض سعر وافق عليه العميل.'],
      payment_pending:['Payment has not been verified by DUKAAN.','لم يتحقق دكان من استلام الدفعة بعد.'],
      gateway_unavailable:['The payment service is unavailable.','خدمة الدفع غير متاحة.'],
      payment_mismatch:['The payment details do not match this order.','بيانات الدفع لا تطابق هذا الطلب.'],
      already_confirmed:['Earnings have already been recorded for this referral. Refresh the account to view them.','سُجّلت أرباح هذه الإحالة بالفعل. حدّث الحساب لعرضها.'],
      invalid_settlement:['Check each eligible quantity and paid unit price.','تحقّق من الكمية المؤهلة وسعر القطعة المدفوع لكل بند.'],
      exceeds_quote:['The eligible goods total exceeds the approved quote subtotal.','إجمالي المنتجات المؤهلة يتجاوز المجموع الفرعي لعرض السعر المعتمد.'],
      insufficient_balance:['The recorded payout must fit the available balance.','يجب ألا تتجاوز الدفعة المسجّلة الرصيد المتاح.'],
      exceeds_original:['The revised earnings exceed the original confirmed amount.','الأرباح المعدّلة تتجاوز المبلغ المؤكّد الأصلي.'],
      unchanged_earning:['Enter a different revised amount.','أدخل مبلغاً معدّلاً مختلفاً.'],
      payout_hold:['Open payout requests reserve these earnings. Review the requests before recording the correction.','هذه الأرباح محجوزة لطلبات صرف مفتوحة. راجع الطلبات قبل تسجيل التصحيح.'],
      correction_conflict:['Another correction changed this earning. Refresh the account and review the new total.','غيّر تصحيح آخر مبلغ هذه الإحالة. حدّث الحساب وراجع المجموع الجديد.'],
      payout_state:['The request status has changed. Review its current status before taking another action.','تغيّرت حالة الطلب. راجع حالته الحالية قبل اتخاذ إجراء آخر.'],
      duplicate_reference:['This payout reference has already been recorded. Check the transaction history.','سُجّل مرجع الدفعة هذا بالفعل. راجع سجل المعاملات.'],
      request_conflict:['This transaction request is already associated with another record. Refresh the account and check its history.','طلب المعاملة مرتبط بسجل آخر. حدّث الحساب وراجع سجلّه.'],
      invalid_field:['Check the entered values and try again.','تحقّق من القيم المدخلة وحاول مجدداً.']
    };
    if (error.status===401) return local(messages.sign_in);
    if (error.status===403) return local(messages.not_authorized);
    return local(messages[error.message] || ['Could not reach the partner workspace. Try again.','تعذّر الاتصال بمساحة الشركاء. حاول مجدداً.']);
  }

  async function api(params, payload, signal) {
    const query = params ? '?' + new URLSearchParams(params) : '';
    const init = {cache:'no-store',credentials:'same-origin',signal};
    if (payload) Object.assign(init,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(payload?.action==='credentials')init.headers['X-Dukaan']='partner';
    const response = await fetch(endpoint + query,init);
    const body = await response.json().catch(()=>({}));
    if (!response.ok) throw Object.assign(new Error(body.error || ''),{status:response.status,field:body.field});
    return body;
  }

  async function payoutKey(id, amountMinor, reference) {
    const signature = new TextEncoder().encode(JSON.stringify([id,amountMinor,reference]));
    const digest = await crypto.subtle.digest('SHA-256',signature);
    const storageKey = 'dukaan.partner.payout.' + Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    let key = keyCache.get(storageKey);
    try { key ||= sessionStorage.getItem(storageKey); } catch {}
    if (!key) key = crypto.randomUUID();
    keyCache.set(storageKey,key);
    try { sessionStorage.setItem(storageKey,key); } catch {}
    return key;
  }

  const vendorRoute=()=>studioRoute()==='#/admin/partners/vendors';
  function page() {
    resume = current?.root.isConnected && current.root.hasAttribute('data-vendor-route')===vendorRoute() ? current.snapshot() : null;
    current = null;
    return `<main class="cat-page pa-page">${studioNavigation('#/admin',t('Team workspace','مساحة الفريق'))}
      <div class="cat-wrap">${teamNavigation('partners')}<header class="cat-heading">
        <h1>${t('Partners','الشركاء')}</h1>
        <a class="pa-portal" href="${portal()}" target="_blank" rel="noopener">${t('Partner portal','بوابة الشركاء')} ↗</a>
      </header>
      <div id="admin-partners" ${vendorRoute()?'data-vendor-route':''}><p class="cat-message" role="status">${t('Loading accounts…','جارٍ تحميل الحسابات…')}</p></div></div>${footer()}</main>`;
  }

  const portal=()=>'/partners'+(lang==='ar'?'?lang=ar':'');
  function workspace() {
    return `<div class="pa-top">
        <nav aria-label="${t('Partner management','إدارة الشركاء')}">
          <button type="button" data-pa-view="accounts" aria-pressed="true">${t('Accounts','الحسابات')}</button>
          <button type="button" data-pa-view="queue" aria-pressed="false">${t('Payouts','المستحقات')} <span data-pa-open-count></span></button>
          <a href="#/admin/market">${t('Marketplace','السوق')}</a>
          <a href="#/admin/customers">${t('Customers','العملاء')}</a>
          <button type="button" data-pa-view="csv" aria-pressed="false">${t('Import','استيراد')}</button>
        </nav><button type="button" class="cat-button cat-primary" data-pa-invite-open aria-controls="pa-invitation" aria-expanded="false">${t('Invite a partner','دعوة شريك')}</button></div>
      <div data-pa-csv hidden></div>
      <section class="cat-panel pa-invitation" id="pa-invitation" hidden><h2>${t('Partner invitation','دعوة الشريك')}</h2>
        <p class="cat-help">${t('After saving, create a partner login or let them claim the invitation by email.', 'بعد الحفظ، أنشئ بيانات الدخول للشريك أو دعه يقبل الدعوة عبر البريد الإلكتروني.')}</p>
        <a class="cat-text-link" href="${portal()}" target="_blank" rel="noopener">${t('Partner portal','بوابة الشركاء')} ↗</a>
        <form data-pa-invite novalidate><div class="pa-fields">
          <label class="cat-field">${t('Sign-in email','بريد تسجيل الدخول')}<input name="email" type="email" dir="ltr" maxlength="254" autocomplete="off" required></label>
          <label class="cat-field">${t('Partner name','اسم الشريك')}<input name="name" dir="auto" maxlength="120" autocomplete="off" required></label>
          <label class="cat-field">${t('Partner type','نوع الشريك')}<select name="role">${options(roles,'influencer')}</select></label>
          <label class="cat-field">${t('Default earnings rate (%)','نسبة الأرباح الأساسية (%)')}<input name="defaultPercent" inputmode="decimal" dir="ltr" value="0" required></label>
        </div><div class="pa-form-actions"><button class="cat-button cat-primary" type="submit">${t('Save invitation','حفظ الدعوة')}</button>
          <button class="cat-button" type="button" data-pa-invite-close>${t('Close','إغلاق')}</button></div><p class="cat-message" data-pa-form-message role="status"></p></form>
      </section><p class="cat-message" data-pa-message role="status"></p>
      <section class="cat-panel pa-queue" data-pa-payout-queue hidden aria-labelledby="pa-queue-title">
        <div class="pa-section-head"><h2 id="pa-queue-title">${t('Payout requests','طلبات الدفع لجميع الشركاء')}</h2>
        <button type="button" class="cat-text-link" data-pa-queue-refresh>${t('Refresh requests','تحديث الطلبات')}</button></div>
        <section class="payout-notices" data-pa-notices hidden></section>
        <section data-pa-email-delivery hidden></section>
        <div class="pa-queue-tools"><label class="cat-field">${t('Request status','حالة الطلب')}<select data-pa-queue-status>${options(queueFilters,'open')}</select></label>
          <span class="cat-count" data-pa-queue-count aria-live="polite"></span></div><p class="cat-message" data-pa-queue-message role="status"></p>
        <div data-pa-queue-list><p class="cat-help" role="status">${t('Loading requests…','جارٍ تحميل الطلبات…')}</p></div></section>
      <div data-pa-summary></div><div class="pa-columns"><section class="cat-panel pa-index" aria-labelledby="pa-list-heading"><div class="pa-section-head"><h2 id="pa-list-heading">${t('Accounts','الحسابات')}</h2>
        <button type="button" class="cat-text-link" data-pa-directory>${t('Export CSV','تصدير CSV')}</button></div>
        <div class="cat-filters"><label class="cat-field cat-search">${t('Find a partner','ابحث عن شريك')}<input type="search" data-pa-search dir="auto" maxlength="200" placeholder="${t('Name, email or code','الاسم أو البريد أو رمز الإحالة')}"></label>
          <label class="cat-field">${t('Status','الحالة')}<select data-pa-status-filter>${options(statuses,'',['All statuses','كل الحالات'])}</select></label>
          <label class="cat-field">${t('Partner type','نوع الشريك')}<select data-pa-role-filter>${options(roles,'',['All types','كل الأنواع'])}</select></label></div>
        <p data-pa-directory-message role="status" class="ops-note"></p><div data-pa-list></div></section><div data-pa-detail class="pa-detail"></div></div>`;
  }

  function pager(data, group) {
    if (!data || !data.total) return '';
    const count = Math.ceil(data.total / data.pageSize), p = data.page;
    if (count < 2) return '';
    return `<div class="cat-pager"><button type="button" class="cat-page-button" data-pa-page="${group}" data-value="${p-1}" ${p<=0?'disabled':''}>${t('Previous','السابق')}</button>
      <span>${number(p+1)} / ${number(count)}</span><button type="button" class="cat-page-button" data-pa-page="${group}" data-value="${p+1}" ${p>=count-1?'disabled':''}>${t('Next','التالي')}</button></div>`;
  }

  function listContent(data, selectedId) {
    if (!data.accounts.length) return `<p class="cat-help">${t('No matching partner accounts.','لا توجد حسابات شركاء مطابقة.')}</p>`;
    return `<p class="cat-count">${t('Matching accounts','الحسابات المطابقة')} · ${number(data.total)}</p><div class="cat-list">
      ${data.accounts.map(a=>`<button type="button" class="pa-account" data-pa-account="${escape(a.id)}" ${a.id===selectedId?'aria-current="true"':''}>
        <span><strong dir="auto">${escape(a.name || a.email)}</strong><bdi>${escape(a.email)}</bdi></span>
        <small data-state="${escape(a.status)}">${a.claimed?escape(local(statuses[a.status])):t('Invited','مدعو')}</small></button>`).join('')}</div>${pager(data,'accounts')}`;
  }

  function facts(items) {
    return `<dl class="pa-facts">${items.filter(([,val])=>val!==undefined && val!==null && val!=='').map(([label,val])=>
      `<div><dt>${label}</dt><dd dir="auto">${escape(val)}</dd></div>`).join('')}</dl>`;
  }

  function profile(data, draft) {
    const {account:a,summary} = data;
    const terms = draft.terms || {status:a.status,role:a.role,rate:decimal(a.defaultBps),revision:a.revision};
    const statusChoices = {...statuses,active:a.status==='active'?statuses.active:a.status==='paused'?['Resume account','استئناف الحساب']:['Approve and activate','الموافقة والتفعيل'],
      paused:a.status==='paused'?statuses.paused:['Pause account','إيقاف الحساب مؤقتاً'],declined:a.status==='declined'?statuses.declined:['Decline account','رفض الحساب']};
    return `<div class="cat-panel"><header class="pa-section-head"><div><h2 tabindex="-1" data-pa-name dir="auto">${escape(a.name || a.email)}</h2>
      <p class="cat-revision"><bdi>${escape(a.email)}</bdi> · ${escape(local(statuses[a.status]))}</p></div>
      <button class="cat-text-link" data-pa-refresh type="button">${t('Refresh account','تحديث الحساب')}</button></header>
      <div class="pa-claim"><span>${data.login?.username?`${t('Username','اسم المستخدم')} · <bdi>${escape(data.login.username)}</bdi>`:a.claimed?t('Email sign-in','الدخول بالبريد الإلكتروني'):t('Awaiting first sign-in','بانتظار الدخول الأول')}</span>
        <button type="button" class="cat-button" data-pa-copy>${t('Copy portal link','نسخ رابط البوابة')}</button>
        <span data-pa-copied role="status"></span></div>
      ${a.status==='active'||(a.status==='paused'&&data.login?.username)?`<details class="pa-security">
        <summary>${data.login?.username?t('Reset partner password','إعادة تعيين كلمة مرور الشريك'):t('Create partner login','إنشاء بيانات دخول الشريك')}</summary>
        <form data-pa-credentials method="post">
          <div class="pa-fields">
            <label class="cat-field">${t('Username','اسم المستخدم')}<input name="username" autocomplete="off" spellcheck="false" dir="ltr" autocapitalize="none" required minlength="3" maxlength="32" value="${escape(data.login?.username||'')}"></label>
            <label class="cat-field">${t('Password · 15+ characters','كلمة المرور · ١٥ حرفاً أو أكثر')}<input name="password" type="password" autocomplete="new-password" dir="ltr" minlength="15" maxlength="256" required></label>
            <label class="cat-field">${t('Confirm password','تأكيد كلمة المرور')}<input name="confirm" type="password" autocomplete="new-password" dir="ltr" minlength="15" maxlength="256" required></label>
          </div>
          <p class="cat-help">${t('Share the password privately. Saving signs the partner out on all devices.','شارك كلمة المرور بشكل خاص. سيؤدي الحفظ إلى تسجيل خروج الشريك من جميع الأجهزة.')}</p>
          <button type="submit" class="cat-button cat-primary">${t('Save login','حفظ بيانات الدخول')}</button>
          <p class="cat-message" data-pa-form-message role="status"></p>
        </form></details>`:''}
      <nav class="pa-shortcuts" aria-label="${t('Account sections','أقسام الحساب')}">
        <button class="cat-text-link" type="button" data-pa-jump="prices">${t('Product prices','أسعار المنتجات')}</button>
        <button class="cat-text-link" type="button" data-pa-jump="ref">${t('Referrals','الإحالات')}</button>
        <button class="cat-text-link" type="button" data-pa-jump="payout">${t('Payouts','الدفعات')}</button>
        <button class="cat-text-link pa-back-list" type="button" data-pa-jump="accounts">${t('Accounts','الحسابات')}</button></nav>
      <div class="pa-metrics">${[[t('Awaiting payment','بانتظار الدفع'),summary.pendingMinor],[t('Recorded earnings','الأرباح المسجّلة'),summary.earnedMinor],
        [t('Payouts recorded','الدفعات المسجّلة'),summary.paidMinor],[t('Net balance','صافي الرصيد'),summary.balanceMinor],
        ...(summary.recoverableMinor?[[t('Overpayment carried forward','دفعة زائدة تُخصم من الأرباح القادمة'),summary.recoverableMinor,'data-pa-recoverable']]:[]),
        [t('Held for payout requests','المبلغ المحجوز للطلبات'),summary.reservedMinor,'data-pa-reserved'],[t('Available to withdraw','المبلغ المتاح للسحب'),summary.availableMinor,'data-pa-available']].map(([label,v,attr])=>
        `<div><span>${label}</span><strong ${attr||''}>${Number.isSafeInteger(v)?cash(v):'—'}</strong></div>`).join('')}</div>
      <h3>${t('Partner profile','بيانات الشريك')}</h3>
      ${facts([[t('Account link','ربط الحساب'),a.claimed?t('Claimed by partner','ربطه الشريك'):t('Awaiting sign-in','بانتظار تسجيل الدخول')],
        [t('Referral code','رمز الإحالة'),a.code],[t('Language','اللغة'),a.locale==='ar'?'العربية':a.locale==='en'?'English':''],
        [t('Company','الشركة'),a.company],[t('Phone','الهاتف'),a.phone],[t('Website','الموقع الإلكتروني'),a.website],
        [t('Payout preference','طريقة الدفع المفضّلة'),local(payoutMethods[a.payoutMethod])],[t('Payout contact','جهة الاتصال للدفعات'),a.payoutContact],
        [t('Created','تاريخ الإنشاء'),date(a.createdAt)],[t('Updated','آخر تحديث'),date(a.updatedAt)]])}
      <form class="pa-rule" data-pa-terms data-revision="${escape(terms.revision)}" novalidate><h3>${t('Account status and terms','حالة الحساب وشروطه')}</h3>
        <div class="pa-fields"><label class="cat-field">${t('Account status','حالة الحساب')}<select name="status">${options(statusChoices,terms.status)}</select></label>
        <label class="cat-field">${t('Partner type','نوع الشريك')}<select name="role">${options(roles,terms.role)}</select></label>
        <label class="cat-field">${t('Default earnings rate (%)','نسبة الأرباح الأساسية (%)')}<input name="defaultPercent" inputmode="decimal" dir="ltr" value="${escape(terms.rate)}" required></label></div>
        <button type="submit" class="cat-button">${t('Save account terms','حفظ شروط الحساب')}</button><p class="cat-message" data-pa-form-message role="status"></p></form>
      </div>`;
  }

  function offers(draft) {
    return `<section class="cat-panel" aria-labelledby="pa-prices-title"><h2 id="pa-prices-title" tabindex="-1">${t('Product prices','أسعار المنتجات')}</h2>
      <div class="pa-product-search"><label class="cat-field">${t('Find a product','ابحث عن منتج')}<input type="search" dir="auto" data-pa-offer-search value="${escape(draft.offerSearch || '')}" placeholder="${t('SKU or product name','رمز المنتج أو اسمه')}"></label>
      <label class="cat-field">${t('Product','المنتج')}<select data-pa-sku></select></label></div>
      <div data-pa-price-editor></div></section>`;
  }

  function offerForm(offer, account, saved) {
    if (!offer) return `<p class="cat-help">${t('No matching products.','لا توجد منتجات مطابقة.')}</p>`;
    const kind = saved?.kind || (offer.overridden ? offer.rule.kind : 'inherit');
    const src = imageSrc(offer.image);
    const value = saved?.value ?? decimal(offer.rule.value);
    return `<div class="pa-offer-summary">${src?`<img alt="" src="${escape(src)}" width="92" height="72">`:''}
      <div><strong dir="auto">${escape(local(offer.name))}</strong> <bdi>${escape(offer.sku)}</bdi>
      <p class="cat-help">${offer.active?t('Visible in shop','ظاهر في المتجر'):t('Hidden in shop','مخفي في المتجر')} ·
        ${offer.overridden?t('Product-specific terms','شروط خاصة بالمنتج'):t('Account rate','نسبة الحساب')}</p></div></div>
      ${facts([[t('Retail per piece','سعر التجزئة للقطعة'),money(offer.retailMinor)],[t('Setup fee','رسوم التجهيز'),money(offer.setupMinor)],
        [t('Current partner price','سعر الشريك الحالي'),money(offer.netMinor)],[t('Earnings per piece','الربح لكل قطعة'),money(offer.profitMinor)],
        [t('Margin','هامش الربح'),pct(offer.marginBps)]])}
      <form class="pa-rule" data-pa-offer data-revision="${escape(saved?.revision ?? account.revision)}" novalidate><div class="pa-fields">
        <label class="cat-field">${t('Pricing rule','قاعدة التسعير')}<select name="kind">${options(rateKinds,kind)}</select></label>
        <label class="cat-field" data-pa-value-label ${kind==='inherit'?'hidden':''}><span>${kind==='net'?t('Partner price (QAR)','سعر الشريك (ر.ق.)'):t('Earnings rate (%)','نسبة الأرباح (%)')}</span>
          <input name="value" inputmode="decimal" dir="ltr" value="${escape(value)}"></label></div>
        <button type="submit" class="cat-button">${t('Save product terms','حفظ شروط المنتج')}</button><p class="cat-message" data-pa-form-message role="status"></p>
      </form>`;
  }

  function ruleText(rule) {
    return rule.kind==='net' ? t('Fixed partner price','سعر الشريك الثابت') + ' · ' + money(rule.value) : pct(rule.value);
  }

  function earnings(unit, rule) {
    return rule.kind==='net' ? Math.max(0,unit-rule.value) : Math.round(unit*rule.value/10000);
  }

  function settlement(ref, draft) {
    const allowed = ref.status==='approved' && ref.quoteId && Number.isSafeInteger(ref.approvedSubtotalMinor);
    const lines = ref.lines || [];
    const lineHtml = lines.map((line,i)=>{
      const saved = draft?.lines?.[i];
      return `<div class="pa-line" data-pa-line="${i}"><div><strong dir="auto">${escape(local(line.name))}</strong>
        <p class="cat-revision"><bdi>${escape(line.sku)}</bdi> · ${number(line.quantity)} × ${cash(line.retailMinor)}</p>
        <p class="cat-help">${escape(ruleText(line.rule))}</p></div>${allowed?`
        <label class="cat-field">${t('Eligible quantity','الكمية المؤهلة')}<input name="quantity" dir="ltr" inputmode="numeric" value="${escape(saved?.quantity ?? line.quantity)}" required></label>
        <label class="cat-field">${t('Paid unit base (QAR)','سعر القطعة الأساسي المدفوع (ر.ق.)')}<input name="unit" dir="ltr" inputmode="decimal" value="${escape(saved?.unit ?? decimal(line.retailMinor))}" required></label>`:''}</div>`;
    }).join('');
    if (!allowed) return `<div class="pa-read-lines">${lineHtml}</div>`;
    return `<form data-pa-confirm="${escape(ref.id)}" novalidate>
      <p class="cat-help">${t('Enter the quantities and goods prices actually paid after discounts. Exclude setup, add-ons, packaging and delivery.', 'أدخل الكميات وأسعار المنتجات المدفوعة فعلياً بعد الخصم. استبعد التجهيز والإضافات والتغليف والتوصيل.')}</p>
      <div>${lineHtml}</div><div class="pa-credit"><div><span>${t('Eligible goods total','إجمالي المنتجات المؤهلة')}</span><strong data-pa-eligible></strong></div>
        <div><span>${t('Earnings to record','الأرباح المطلوب تسجيلها')}</span><strong data-pa-credit-preview></strong></div></div>
      <p class="cat-message cat-error" data-pa-settlement-error aria-live="polite"></p>
      <label class="pa-check"><input type="checkbox" name="paymentConfirmed" ${draft?.confirmed?'checked':''}>
        ${t('I verified the completed customer payment and the eligible amounts above.','تحقّقت من إتمام دفع العميل ومن المبالغ المؤهلة أعلاه.')}</label>
      <button type="submit" class="cat-button cat-primary">${t('Confirm and record earnings','تأكيد وتسجيل الأرباح')}</button><p class="cat-message" data-pa-form-message role="status"></p></form>`;
  }

  function referrals(data, drafts) {
    const rows = data.items.map(ref => {
      const draft = drafts[ref.id];
      return `<details class="pa-ref" data-pa-referral="${escape(ref.id)}" ${draft?.open?'open':''}><summary>
        <span><bdi>${escape(ref.id)}</bdi> · ${escape(date(ref.createdAt))}</span><strong>${escape(local(stages[ref.status]))}</strong></summary>
        <a class="cat-text-link" href="#/admin/enquiry/${encodeURIComponent(ref.id)}">${t('Manage enquiry','إدارة الاستفسار')}</a>
        ${facts([[t('Estimate','التقدير'),money(ref.estimatedMinor)],[t('Recorded earnings','الأرباح المسجّلة'),ref.earnedMinor==null?'':money(ref.earnedMinor)],
          [t('Quote','عرض السعر'),ref.quoteId],[t('Approved quote subtotal','المجموع الفرعي لعرض السعر المعتمد'),ref.approvedSubtotalMinor==null?'':money(ref.approvedSubtotalMinor)]])}
        ${settlement(ref,draft)}</details>`;
    }).join('');
    return `<section class="cat-panel" aria-labelledby="pa-ref-title"><h2 id="pa-ref-title" tabindex="-1">${t('Referrals','الإحالات')} <small>${number(data.total)}</small></h2>
      ${rows||`<p class="cat-help">${t('No referrals recorded.','لا توجد إحالات مسجّلة.')}</p>`}${pager(data,'referrals')}</section>`;
  }

  function requestCard(row, scope, saved) {
    const inQueue=scope==='queue', state=row.status;
    const draft=saved?.status===state?saved:{};
    const open=state==='requested'||state==='approved';
    const message='<p class="cat-message" data-pa-form-message role="status"></p>';
    const approve=state==='requested' ? `<form data-pa-request-action="approvePayout" class="pa-approve">
      <button class="cat-button cat-primary" type="submit" data-pa-payout-approve>${t('Approve request','اعتماد الطلب')}</button>${message}</form>` : '';
    const pay=state==='approved' ? `<form data-pa-request-action="payPayout" data-pa-payout-pay class="pa-transfer" novalidate>
      <h4>${t('Record the completed transfer','تسجيل التحويل المكتمل')}</h4>
      <label class="cat-field">${t('External transfer reference','مرجع التحويل الخارجي')}<input name="reference" value="${escape(draft.reference||'')}" maxlength="120" dir="auto" required></label>
      <button class="cat-button cat-primary" type="submit" ${draft.reference?.trim()?'':'disabled'}>${t('Mark as paid','تسجيل الطلب كمدفوع')}</button>${message}</form>` : '';
    const decline=open ? `<form data-pa-request-action="declinePayout" data-pa-payout-decline class="pa-decline" novalidate>
      <label class="cat-field">${t('Reason for declining (optional)','سبب الرفض (اختياري)')}<input name="reason" value="${escape(draft.reason||'')}" maxlength="280" dir="auto"></label>
      <button class="cat-button" type="submit">${t('Decline and release funds','رفض الطلب وتحرير المبلغ')}</button>${message}</form>` : '';
    return `<details class="pa-request" data-pa-request-row="${escape(row.id)}" ${inQueue?'data-pa-queue-request':'data-pa-payout-request'}="${escape(row.id)}" data-status="${escape(state)}" ${saved?.open?'open':''}>
      <summary><span class="pa-request-primary">${inQueue?`<strong dir="auto">${escape(row.partnerName)}</strong>`:`<strong>${escape(date(row.requestedAt))}</strong>`}
        ${inQueue?`<small>${escape(local(roles[row.role]))} · ${escape(date(row.requestedAt))}</small>`:''}</span>
        <span class="pa-request-amount">${cash(row.amountMinor)}</span><span class="pa-request-state">${escape(local(payoutStates[state]))}</span></summary>
      ${facts([[t('Request ID','رقم الطلب'),row.id],[t('Requested','تاريخ الطلب'),requestDate(row.requestedAt)],
        [t('Approved','تاريخ الاعتماد'),requestDate(row.approvedAt)],[t('Paid','تاريخ الدفع'),requestDate(row.paidAt)],
        [t('Declined','تاريخ الرفض'),requestDate(row.declinedAt)],[t('Reason for declining','سبب الرفض'),row.declineReason],
        [t('Payout method at request','طريقة الدفع عند تقديم الطلب'),local(payoutMethods[row.payoutMethod])],
        [t('Payout contact at request','جهة الاتصال عند تقديم الطلب'),row.payoutContact],
        [t('External transfer reference','مرجع التحويل الخارجي'),row.reference],[t('Ledger entry','قيد الدفعة'),row.entryId]])}
      ${inQueue?`<button type="button" class="cat-text-link" data-pa-queue-partner="${escape(row.partnerId)}">${t('View partner account','عرض حساب الشريك')}</button>`:''}
      ${open?`<div class="pa-request-actions">${approve}${pay}${decline}</div>`:''}</details>`;
  }

  function requestRows(data,scope,drafts) {
    if (!data?.items?.length) return `<p class="cat-help pa-empty">${scope==='queue'?t('No payout requests match this status.','لا توجد طلبات دفع تطابق هذه الحالة.'):t('No payout requests from this partner.','لا توجد طلبات دفع لهذا الشريك.')}</p>`;
    return `<div class="pa-request-list">${data.items.map(r=>requestCard(r,scope,drafts[r.id])).join('')}</div>
      ${pager(data,scope==='queue'?'payoutQueue':'payoutRequests')}`;
  }

  function payoutHistory(data, draft, requestDrafts) {
    const entries = data.entries, balance = data.summary.availableMinor;
    const rows = entries.items.map(entry=>{
      const lines = Array.isArray(entry.lines) ? entry.lines : [];
      const caption = entry.kind==='payout' ? t('External payout','دفعة خارجية') : entry.kind==='adjustment'?t('Commission adjustment','تعديل العمولة'):t('Confirmed earnings','أرباح مؤكدة');
      const summary = `<span>${caption} · ${escape(requestDate(entry.createdAt))}</span><strong>${cash(entry.amountMinor)}</strong>`;
      const adjustment=entry.kind==='adjustment'?facts([[t('Reason shared with the partner','السبب المبيّن للشريك'),entry.reason],
        [t('Recorded by','سجّله'),entry.actor],[t('Revised earnings','الأرباح بعد التعديل'),money(entry.afterMinor)]]):'';
      const correct=entry.kind==='earning'&&entry.enquiryId&&entry.amountMinor>0?`<form data-pa-adjust="${escape(entry.id)}" class="pa-transfer">
        <h4>${t('Adjust these earnings','تعديل هذه المستحقات')}</h4>
        <p class="cat-help">${t('Current earnings','المستحقات الحالية')} ${cash(entry.correctedMinor)} · ${t('Original confirmed maximum','الحد الأقصى المؤكّد أصلاً')} ${cash(entry.amountMinor)}</p>
        <label class="cat-field">${t('Revised total earnings (QAR)','إجمالي المستحقات بعد التعديل (ر.ق.)')}<input name="target" dir="ltr" inputmode="decimal" required></label>
        <label class="cat-field">${t('Reason shared with the partner','السبب المبيّن للشريك')}<input name="reason" dir="auto" maxlength="280" required></label>
        <p class="cat-help">${t('A zero total reverses the earnings. Any amount already paid above the revised balance is offset against future earnings.','المجموع صفر يلغي المستحقات بالكامل. يُخصم أي مبلغ زائد سبق دفعه من الأرباح القادمة.')}</p>
        <button type="submit" class="cat-button">${t('Record adjustment','تسجيل التعديل')}</button><p class="cat-message" data-pa-form-message role="status"></p></form>`:'';
      return `<details class="pa-entry"><summary>${summary}</summary>
        ${facts([[t('Reference','المرجع'),entry.reference],[t('Enquiry','الاستفسار'),entry.enquiryId],[t('Quote','عرض السعر'),entry.quoteId]])}
        ${entry.kind==='earning'&&!entry.enquiryId&&entry.reference?`<a href="#/admin/market/orders/${escape(entry.reference)}">${t('View order','عرض الطلب')}</a>`:''}
        ${lines.map(line=>`<div class="pa-ledger-line"><strong dir="auto">${escape(local(line.name) || line.sku)}</strong> · <bdi>${escape(line.sku)}</bdi>
          ${Number.isSafeInteger(line.quantity)&&Number.isSafeInteger(line.unitMinor)?` · ${number(line.quantity)} × ${cash(line.unitMinor)}`:''}
          ${Number.isSafeInteger(line.amountMinor)?` · ${t('Earnings','الأرباح')} ${cash(line.amountMinor)}`:''}</div>`).join('')}${adjustment}${correct}</details>`;
    }).join('');
    return `<section class="cat-panel" aria-labelledby="pa-payout-title"><h2 id="pa-payout-title" tabindex="-1">${t('Payouts and earnings history','سجل الدفعات والأرباح')}</h2>
      <div class="pa-partner-requests"><h3>${t('Partner payout requests','طلبات دفع الشريك')}</h3>
        <p class="cat-message" data-pa-request-message role="status"></p>${requestRows(data.payoutRequests,'account',requestDrafts)}</div>
      <form class="pa-payout" data-pa-payout novalidate><h3>${t('Record a separate completed payout','تسجيل دفعة مستقلة مكتملة')}</h3>
        <p class="cat-help">${t('Enter the amount already paid outside Dukaan and its reference. For a payout request, record the transfer on that request.', 'أدخل المبلغ المدفوع خارج دكان ومرجعه. للدفعات المرتبطة بطلب، سجّل التحويل داخل الطلب نفسه.')}</p>
        <div class="pa-fields"><label class="cat-field">${t('Amount paid (QAR)','المبلغ المدفوع (ر.ق.)')}<input name="amount" inputmode="decimal" dir="ltr" required value="${escape(draft?.amount||'')}"></label>
        <label class="cat-field">${t('Payment reference','مرجع الدفعة')}<input name="reference" dir="auto" maxlength="120" required value="${escape(draft?.reference||'')}"></label></div>
        <button type="submit" class="cat-button" ${Number.isSafeInteger(balance)&&balance>0?'':'disabled'}>${t('Record completed payout','تسجيل الدفعة المكتملة')}</button>
        <p class="cat-help">${t('Available to withdraw','المبلغ المتاح للسحب')} · ${Number.isSafeInteger(balance)?cash(balance):'—'}</p><p class="cat-message" data-pa-form-message role="status"></p></form>
      <h3>${t('Transactions','المعاملات')}</h3>${rows||`<p class="cat-help">${t('No transactions recorded.','لا توجد معاملات مسجّلة.')}</p>`}${pager(entries,'entries')}</section>`;
  }

  function preview(form, ref) {
    const lines = [], inputs = form.querySelectorAll('[data-pa-line]');
    let base = 0, credit = 0, message = '';
    for (const [i,row] of Array.from(inputs).entries()) {
      const line = ref.lines[i], qty = row.querySelector('[name=quantity]'), unit = row.querySelector('[name=unit]');
      const quantity = amount(qty.value,true), unitMinor = amount(unit.value);
      const qtyOK = quantity!==null && quantity<=line.quantity, unitOK = unitMinor!==null && unitMinor<=line.retailMinor;
      qty.setAttribute('aria-invalid',String(!qtyOK)); unit.setAttribute('aria-invalid',String(!unitOK));
      if (!qtyOK || !unitOK) {
        message ||= t('Each eligible quantity and unit price must be between zero and its original value.','يجب أن تقع الكمية المؤهلة وسعر القطعة بين الصفر والقيمة الأصلية لكل منهما.');
        continue;
      }
      base += quantity * unitMinor;
      credit += quantity * earnings(unitMinor,line.rule);
      lines.push({quantity,unitMinor});
    }
    const complete = !message;
    if (complete && base > ref.approvedSubtotalMinor) message = errorMessage(new Error('exceeds_quote'));
    form.querySelector('[data-pa-eligible]').textContent = complete ? money(base) : '—';
    form.querySelector('[data-pa-credit-preview]').textContent = message ? '—' : money(credit);
    form.querySelector('[data-pa-settlement-error]').textContent = message;
    form.querySelector('[type=submit]').disabled = !!message || !form.elements.paymentConfirmed.checked;
    return {lines,message};
  }

  async function initialize(signal) {
    const root = document.getElementById('admin-partners');
    if (!root) return;
    const active=()=>root.isConnected && !signal.aborted;
    const state = resume || {search:'',status:'',role:vendorRoute()?'vendor':'',page:0,id:'',refPage:0,entryPage:0,payoutPage:0,
      queueStatus:'open',queuePage:0,queueDrafts:{},forms:{refs:{},requests:{}}};
    resume = null;
    const params = () => ({search:state.search,status:state.status,role:state.role,page:state.page});
    let list;
    try { list = await api(params(),null,signal); }
    catch (error) {
      if (!active()) return;
      root.innerHTML = `<div class="cat-panel"><p role="alert">${escape(errorMessage(error))}</p>${[401,403].includes(error.status)?'':`<button class="cat-button" type="button">${t('Try again','حاول مجدداً')}</button>`}</div>`;
      if([401,403].includes(error.status))root.querySelector('.cat-panel').append(adminSignIn(studioRoute()));
      root.querySelector('button')?.addEventListener('click',()=>{resume=state;initialize(signal);},{once:true});
      return;
    }
    if (!active()) return;
    root.innerHTML = workspace();
    const find = selector => root.querySelector(selector);
    const disposeCsv=DukaanCsvImport.mount(find('[data-pa-csv]'),'partners',async()=>{await loadList();if(state.id)await loadDetail(state.id);});
    signal.addEventListener('abort',disposeCsv,{once:true});
    const notices=dukaanPayoutNotices.mount(find('[data-pa-notices]'),'staff','team',state.notices);
    const emailDelivery=dukaanPayoutEmailDashboard.mount(find('[data-pa-email-delivery]'),state.emailDelivery);
    signal.addEventListener('abort',()=>{notices.dispose();emailDelivery.dispose();},{once:true});
    const pane = find('[data-pa-detail]'), listRoot = find('[data-pa-list]');
    const invite = find('[data-pa-invite]'), invitePanel = find('#pa-invitation');
    const message = find('[data-pa-message]'), search = find('[data-pa-search]');
    const queueRoot=find('[data-pa-queue-list]'), queueMessage=find('[data-pa-queue-message]');
    find('[data-pa-queue-status]').value=state.queueStatus;
    search.value = state.search;
    if(vendorRoute()){
      invite.elements.role.querySelector('[value=vendor]').defaultSelected=true;

    }
    function showView(view) {
      state.view=view;
      for(const el of root.querySelectorAll('[data-pa-view]'))el.setAttribute('aria-pressed',String(el.dataset.paView===view));
      find('[data-pa-csv]').hidden=view!=='csv';
      find('[data-pa-payout-queue]').hidden=view!=='queue';
      find('.pa-columns').hidden=find('[data-pa-summary]').hidden=view!=='accounts';
      if(view!=='accounts')inviteOpen(false);
    }
    function renderList() {
      const totals=list.summaryRole?list.roleSummary:list.summary;
      find('[data-pa-summary]').innerHTML=Object.entries(statuses).map(([key,label])=>
        `<button type="button" data-pa-state="${key}" aria-pressed="${state.status===key}">${escape(local(label))}<strong>${number(totals?.[key]||0)}</strong></button>`).join('');
      listRoot.innerHTML=listContent(list,state.id);
    }
    function emptyPanel() {
      pane.innerHTML=`<div class="cat-panel pa-empty"><h2>${t('Add your first partner','أضف شريكك الأول')}</h2>
        <p>${t('Enter an influencer, vendor or supplier’s email. You set their rates and review their activity here.','ادعُ مؤثراً أو بائعاً أو مورّداً عبر بريده. حدّد نسبته وراجع نشاطه هنا.')}</p>
        <button type="button" class="cat-button" data-pa-start>${t('Create invitation','إنشاء دعوة')}</button></div>`;
    }
    showView(state.view||(!location.hash&&new URLSearchParams(location.search).get('view')==='payouts'?'queue':'accounts'));
    find('[data-pa-directory]').onclick=async event=>{
      const button=event.currentTarget,notice=find('[data-pa-directory-message]');button.disabled=true;notice.textContent=t('Preparing contacts…','جارٍ إعداد جهات الاتصال…');
      try{
        const result=await api({view:'directory',search:search.value.trim(),status:find('[data-pa-status-filter]').value,role:find('[data-pa-role-filter]').value},null,signal);
        if(!active())return;
        if(!result.accounts.length){notice.textContent=t('No contacts match these filters.','لا توجد جهات اتصال مطابقة.');return;}
        DukaanOperations.download([['Name','Email','Company','Phone','Website','Type','Status','Partner code','Joined (Doha)'],...result.accounts.map(a=>[a.name,a.email,a.company,a.phone,a.website,a.role,a.status,a.code,DukaanOperations.today(new Date(a.created_at))])],`fidukaan-partners-${DukaanOperations.today()}.csv`);
        notice.textContent=t('Filtered contact list downloaded.','تم تنزيل قائمة جهات الاتصال المطابقة.');
      }catch(error){if(active())notice.textContent=error.message==='export_too_large'?t('More than 10,000 accounts match. Narrow the filters before exporting.','تطابق أكثر من ١٠٬٠٠٠ حساب. ضيّق التصفية قبل التصدير.'):errorMessage(error);}finally{button.disabled=false;}
    };
    find('[data-pa-status-filter]').value = state.status;
    find('[data-pa-role-filter]').value = state.role;
    let detail = null, queue = null, listSeq = 0, detailSeq = 0, queueSeq=0, pending = false, timer;
    signal.addEventListener('abort',()=>{clearTimeout(timer);listSeq++;detailSeq++;queueSeq++;},{once:true});

    function captureRequests(host,drafts) {
      for(const item of host.querySelectorAll('[data-pa-request-row]')) {
        const pay=item.querySelector('[data-pa-payout-pay]'), decline=item.querySelector('[data-pa-payout-decline]');
        drafts[item.dataset.paRequestRow]={status:item.dataset.status,open:item.open,reference:pay?.elements.reference.value || '',reason:decline?.elements.reason.value || ''};
      }
    }

    function capture() {
      if (!detail || detail.account.id!==state.id || pane.dataset.account!==state.id) return;
      const forms = state.forms, terms = find('[data-pa-terms]'), payout = find('[data-pa-payout]');
      if (terms?.dataset.modified) forms.terms = {status:terms.elements.status.value,role:terms.elements.role.value,
        rate:terms.elements.defaultPercent.value,revision:Number(terms.dataset.revision)};
      forms.offerSearch = find('[data-pa-offer-search]')?.value || '';
      forms.sku = find('[data-pa-sku]')?.value || '';
      rememberOffer();
      if (payout) forms.payout = {amount:payout.elements.amount.value,reference:payout.elements.reference.value};
      captureRequests(pane,forms.requests);
      for (const item of pane.querySelectorAll('[data-pa-referral]')) {
        const form = item.querySelector('[data-pa-confirm]');
        forms.refs[item.dataset.paReferral] = {open:item.open,confirmed:!!form?.elements.paymentConfirmed.checked,
          lines:form ? Array.from(form.querySelectorAll('[data-pa-line]'),r=>({quantity:r.querySelector('[name=quantity]').value,unit:r.querySelector('[name=unit]').value})) : []};
      }
    }

    current = {root,snapshot:()=>{
      capture();
      captureRequests(queueRoot,state.queueDrafts);
      state.notices=notices.snapshot();
      state.emailDelivery=emailDelivery.snapshot();
      state.inviteOpen = !invitePanel.hidden;
      state.invitation = Object.fromEntries(['email','name','role','defaultPercent'].map(k=>[k,invite.elements[k].value]));
      return state;
    }};

    function rememberOffer() {
      const form=find('[data-pa-offer]');
      if(form?.dataset.modified)state.forms.offer={sku:find('[data-pa-sku]').value,kind:form.elements.kind.value,value:form.elements.value.value,revision:Number(form.dataset.revision)};
    }

    function drawOffers(preferred, useDraft) {
      const box = find('[data-pa-offer-search]'), select = find('[data-pa-sku]');
      const needle = shopSearchText(box.value);
      const matches = detail.offers.filter(row=>[row.sku,...row.name].some(value=>shopSearchText(value).includes(needle)));
      const selected = matches.find(row=>row.sku===preferred) || matches[0];
      select.innerHTML = matches.map(o=>`<option value="${escape(o.sku)}" ${o===selected?'selected':''}>${escape(local(o.name))} · ${escape(o.sku)}</option>`).join('');
      select.disabled = !selected;
      const saved = useDraft && state.forms.offer?.sku===selected?.sku ? state.forms.offer : null;
      find('[data-pa-price-editor]').innerHTML = offerForm(selected,detail.account,saved);
      if (saved) find('[data-pa-offer]').dataset.modified='true';
    }

    function drawDetail(focus) {
      const draft = state.forms;
      pane.dataset.account = detail.account.id;
      pane.innerHTML = profile(detail,draft) + offers(draft) + referrals(detail.referrals,draft.refs) + payoutHistory(detail,draft.payout,draft.requests);
      if (draft.terms) find('[data-pa-terms]').dataset.modified = 'true';
      drawOffers(draft.sku,true);
      for (const form of pane.querySelectorAll('[data-pa-confirm]')) {
        const ref = detail.referrals.items.find(row=>row.id===form.dataset.paConfirm);
        preview(form,ref);
      }
      if (focus) find('[data-pa-name]').focus();
    }

    async function loadDetail(id,focus = false) {
      const n = ++detailSeq;
      pane.setAttribute('aria-busy','true');
      try {
        const response = await api({id,refPage:state.refPage,entryPage:state.entryPage,payoutPage:state.payoutPage},null,signal);
        if (!active() || n!==detailSeq || id!==state.id) return;
        detail = response;
        state.refPage=detail.referrals.page; state.entryPage=detail.entries.page; state.payoutPage=detail.payoutRequests?.page || 0;
        if (detail.payoutRequests?.total && !detail.payoutRequests.items.length && state.payoutPage>0) {
          state.payoutPage=Math.ceil(detail.payoutRequests.total/detail.payoutRequests.pageSize)-1;
          return loadDetail(id,focus);
        }
        drawDetail(focus);
      } catch (error) {
        if (!active() || n!==detailSeq) return;
        detail = null;
        pane.dataset.account = '';
        pane.innerHTML = `<div class="cat-panel"><p role="alert">${escape(errorMessage(error))}</p><button class="cat-button" type="button" data-pa-refresh>${t('Reload account','إعادة تحميل الحساب')}</button></div>`;
      } finally { if (active() && n===detailSeq) pane.removeAttribute('aria-busy'); }
    }

    const draftsById=new Map();
    function select(id,focus = true) {
      if (id!==state.id) {
        capture();
        if(state.id)draftsById.set(state.id,state.forms);
        state.refPage=0; state.entryPage=0; state.payoutPage=0; state.forms=draftsById.get(id)||{refs:{},requests:{}};
        detail = null;
        pane.dataset.account='';
        pane.innerHTML = `<div class="cat-panel" role="status">${t('Loading account…','جارٍ تحميل الحساب…')}</div>`;
      }
      state.id=id;
      listRoot.innerHTML=listContent(list,id);
      return loadDetail(id,focus);
    }

    async function loadList(filterChanged=false) {
      const n=++listSeq;
      listRoot.setAttribute('aria-busy','true');
      try {
        const data=await api(params(),null,signal);
        if (!active() || n!==listSeq) return;
        list=data; state.page=data.page;
        if (!data.accounts.length && data.total && state.page>0) {
          state.page=Math.max(0,Math.ceil(data.total/data.pageSize)-1); return loadList(filterChanged);
        }
        const focused=document.activeElement?.dataset?.paState;
        renderList();
        if(focused)find('[data-pa-state="'+focused+'"]')?.focus({preventScroll:true});
        // Never leave an editable account beside a different set of search results.
        if(filterChanged&&!list.accounts.some(a=>a.id===state.id)){
          if(list.accounts[0])return select(list.accounts[0].id,false);
          capture();
          if(state.id)draftsById.set(state.id,state.forms);
          ++detailSeq;
          detail=null;state.id='';pane.dataset.account='';
          pane.removeAttribute('aria-busy');
          pane.innerHTML=`<div class="cat-panel"><p class="cat-help">${t('Clear filters to see more accounts.','أزل عوامل التصفية لعرض المزيد من الحسابات.')}</p></div>`;
        }else if(!state.id&&list.accounts[0])return select(list.accounts[0].id,false);
      } catch (error) {
        if (active() && n===listSeq) listRoot.innerHTML=`<p role="alert">${escape(errorMessage(error))}</p><button type="button" class="cat-button" data-pa-retry-list>${t('Reload accounts','إعادة تحميل الحسابات')}</button>`;
      } finally { if (active() && n===listSeq) listRoot.removeAttribute('aria-busy'); }
    }

    async function loadQueue() {
      const n=++queueSeq;
      queueRoot.setAttribute('aria-busy','true');
      queueRoot.inert=true;
      try {
        const data=await api({view:'payouts',status:state.queueStatus,page:state.queuePage},null,signal);
        if(!active() || n!==queueSeq)return;
        if(!Array.isArray(data.items) || !Number.isInteger(data.total) || !(data.pageSize>0))throw new Error();
        if(data.total && !data.items.length && data.page>0){
          state.queuePage=Math.ceil(data.total/data.pageSize)-1;
          return loadQueue();
        }
        state.queuePage=data.total?data.page:0;
        queue=data;
        find('[data-pa-open-count]').textContent=data.openTotal?number(data.openTotal):'';
        queueRoot.innerHTML=requestRows(data,'queue',state.queueDrafts);
        find('[data-pa-queue-count]').textContent=t('Matching requests','الطلبات المطابقة')+' · '+number(data.total);
      } catch(error) {
        if(!active() || n!==queueSeq)return;
        queue=null;
        find('[data-pa-queue-count]').textContent='';
        queueRoot.innerHTML=`<p class="cat-message cat-error" role="alert">${escape(errorMessage(error))}</p>`;
      } finally {
        if(active() && n===queueSeq){queueRoot.removeAttribute('aria-busy');queueRoot.inert=false;}
      }
    }

    function inviteOpen(open) {
      invitePanel.hidden=!open;
      find('[data-pa-invite-open]').setAttribute('aria-expanded',String(open));
      if (open) {
        showView('accounts');
        if(!invite.elements.email.value&&!invite.elements.name.value&&state.role)invite.elements.role.value=state.role;
        invite.elements.email.focus();
      }
    }

    function filterList(delay) {
      state.search=search.value.trim();
      state.status=find('[data-pa-status-filter]').value;
      state.role=find('[data-pa-role-filter]').value;
      state.page=0; listSeq++;
      clearTimeout(timer);
      if (delay) timer=setTimeout(()=>{if(active())loadList(true);},160);
      else loadList(true);
    }

    function markBusy(value) {
      pending=value;
      root.setAttribute('aria-busy',String(value));
      const language=root.closest('.pa-page')?.querySelector('#language');
      if (language) language.disabled=value;
      if (value) {
        for (const ctl of root.querySelectorAll('button:enabled,input:enabled,select:enabled')) {
          if(ctl.closest('[data-payout-notices],[data-pa-email-delivery]'))continue;
          ctl.dataset.paLocked='true'; ctl.disabled=true;
        }
      } else {
        for (const ctl of root.querySelectorAll('[data-pa-locked]')) { ctl.disabled=false;delete ctl.dataset.paLocked; }
      }
    }

    function fail(form,field,copy) {
      const el=form.elements.namedItem(field);
      if(el){el.setAttribute('aria-invalid','true');el.focus();}
      notice(form.querySelector('[data-pa-form-message]'),copy,true);
      return null;
    }

    function validRate(form) {
      const value=amount(form.elements.defaultPercent.value);
      if(value!==null && value<=10000)return value;
      return fail(form,'defaultPercent',t('Enter a percentage from 0 to 100, with up to two decimal places.','أدخل نسبة من ٠ إلى ١٠٠ وبمنزلتين عشريتين كحد أقصى.'));
    }

    function buildPayload(form) {
      const f=form.elements;
      if(form===invite) {
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim()) || !f.email.validity.valid)return fail(form,'email',t('Enter a valid sign-in email.','أدخل بريداً صالحاً لتسجيل الدخول.'));
        if(!f.name.value.trim())return fail(form,'name',t('Enter the partner’s name.','أدخل اسم الشريك.'));
        const defaultBps=validRate(form);
        return defaultBps===null ? null : {action:'invite',email:f.email.value.trim(),name:f.name.value.trim(),role:f.role.value,defaultBps};
      }
      const id=detail?.account.id;
      if(!id || id!==state.id)return null;
      if(form.hasAttribute('data-pa-credentials')){
        if(f.password.value!==f.confirm.value)return fail(form,'confirm',t('Passwords do not match.','كلمتا المرور غير متطابقتين.'));
        return {action:'credentials',id,version:detail.login?.version||0,username:f.username.value.trim(),password:f.password.value};
      }
      if(form.hasAttribute('data-pa-terms')){
        const defaultBps=validRate(form);
        return defaultBps===null ? null : {action:'terms',id,status:f.status.value,role:f.role.value,defaultBps,expectedRevision:Number(form.dataset.revision)};
      }
      if(form.hasAttribute('data-pa-offer')){
        const sku=find('[data-pa-sku]').value, o=detail.offers.find(row=>row.sku===sku), kind=f.kind.value;
        if(!o)return null;
        const value=kind==='inherit' ? 0 : amount(f.value.value);
        if(value===null || value>(kind==='net'?o.retailMinor:10000))return fail(form,'value',kind==='net'?
          t('Enter a partner price between zero and the retail price.','أدخل سعر الشريك بين الصفر وسعر التجزئة.'):
          t('Enter a percentage between 0 and 100.','أدخل نسبة بين ٠ و١٠٠.'));
        return {action:'offer',id,sku,kind,value,expectedRevision:Number(form.dataset.revision)};
      }
      if(form.hasAttribute('data-pa-confirm')){
        const ref=detail.referrals.items.find(row=>row.id===form.dataset.paConfirm);
        if(!ref || ref.status!=='approved' || !ref.quoteId)return null;
        const result=preview(form,ref);
        if(result.message || !f.paymentConfirmed.checked)return null;
        return {action:'confirm',id,enquiryId:ref.id,quoteId:ref.quoteId,lines:result.lines};
      }
      if(form.hasAttribute('data-pa-adjust')){
        const entry=detail.entries.items.find(row=>row.id===form.dataset.paAdjust&&row.kind==='earning');
        if(!entry)return null;
        const targetMinor=amount(f.target.value),reason=f.reason.value.trim();
        if(targetMinor===null||targetMinor>entry.amountMinor)return fail(form,'target',t('Enter a total between zero and the original commission.','أدخل مجموعاً بين الصفر والعمولة الأصلية.'));
        if(targetMinor===entry.correctedMinor)return fail(form,'target',errorMessage(new Error('unchanged_earning')));
        if(!reason)return fail(form,'reason',t('Enter a reason for the partner.','اكتب سبب التعديل ليطّلع عليه الشريك.'));
        const intent=JSON.stringify([targetMinor,reason,entry.correctedMinor]);
        if(intent!==form.dataset.intent){form.dataset.intent=intent;form.dataset.key=crypto.randomUUID();}
        return {action:'adjustEarning',id,entryId:entry.id,expectedMinor:entry.correctedMinor,targetMinor,reason,requestKey:form.dataset.key};
      }
      if(form.hasAttribute('data-pa-payout')){
        const amountMinor=amount(f.amount.value),reference=f.reference.value.trim(),available=detail.summary.availableMinor;
        if(amountMinor===null || amountMinor<1 || !Number.isSafeInteger(available) || amountMinor>available)return fail(form,'amount',t('Enter a positive amount within the balance available to withdraw.','أدخل مبلغاً موجباً ضمن الرصيد المتاح للسحب.'));
        if(!reference)return fail(form,'reference',t('Enter the reference for the completed payment.','أدخل مرجع الدفعة المكتملة.'));
        return {action:'payout',id,amountMinor,reference};
      }
      return null;
    }

    async function send(form) {
      if(pending || !form.isConnected)return;
      const payload=buildPayload(form);
      if(!payload)return;
      const status=form.querySelector('[data-pa-form-message]');
      clearTimeout(timer);
      listSeq++; detailSeq++;
      listRoot.removeAttribute('aria-busy'); pane.removeAttribute('aria-busy');
      capture();
      markBusy(true);
      notice(status,t('Saving…','جارٍ الحفظ…'));
      try {
        if(payload.action==='payout')payload.requestKey=await payoutKey(payload.id,payload.amountMinor,payload.reference);
        const result=await api(null,payload);
        if(!active())return;
        const id=payload.id || result.id;
        if(payload.action==='invite'){
          invite.reset(); inviteOpen(false);state.invitation=null;
          search.value=state.search='';state.page=0;
          find('[data-pa-status-filter]').value=state.status='';
          find('[data-pa-role-filter]').value=state.role=vendorRoute()&&payload.role==='vendor'?'vendor':'';
        } else if(payload.action==='credentials')form.reset();
        else if(payload.action==='terms')delete state.forms.terms;
        else if(payload.action==='offer')delete state.forms.offer;
        else if(payload.action==='payout')delete state.forms.payout;
        else if(payload.action==='confirm')state.forms.refs[payload.enquiryId]={open:true};
        const messages={credentials:['Partner login saved.','تم حفظ بيانات دخول الشريك.'],adjustEarning:['Commission adjustment recorded.','سُجّل تعديل العمولة.'],invite:['Invitation saved.','تم حفظ الدعوة.'],terms:['Account terms saved.','تم حفظ شروط الحساب.'],
          offer:['Product terms saved.','تم حفظ شروط المنتج.'],confirm:['Referral earnings recorded.','تم تسجيل أرباح الإحالة.'],payout:['Completed payout recorded.','تم تسجيل الدفعة المكتملة.']};
        notice(message,local(messages[payload.action]));
        if(id && id!==state.id) {
          state.id=id; state.refPage=0; state.entryPage=0; state.payoutPage=0; state.forms={refs:{},requests:{}};
        }
        await Promise.all([loadList(),id?loadDetail(id,payload.action==='invite'):Promise.resolve()]);
        if (!active()) return;
        if (payload.action==='invite') {
          const link=document.createElement('a');link.href=portal();link.target='_blank';link.rel='noopener';
          link.className='cat-text-link';link.textContent=t('Partner portal','بوابة الشركاء');message.append(' ',link);
        } else if (payload.action!=='confirm') {
          const savedForm=find('[data-pa-'+payload.action+']');
          if(savedForm)notice(savedForm.querySelector('[data-pa-form-message]'),local(messages[payload.action]));
        }
      } catch(error) {
        if(!active())return;
        if(payload.action==='payout' && error.message==='insufficient_balance'){
          captureRequests(queueRoot,state.queueDrafts);
          await Promise.all([loadDetail(payload.id),loadQueue()]);
          if(active())notice(find('[data-pa-payout] [data-pa-form-message]') || message,errorMessage(error),true);
          return;
        }
        notice(status,errorMessage(error),true);
        if(error.message==='revision_conflict'){
          const button=document.createElement('button');button.type='button';button.className='cat-text-link';
          button.dataset.paReloadForm='true';button.textContent=t('Load saved terms','تحميل الشروط المحفوظة');status.append(document.createElement('br'),button);
        }
      } finally { if(active())markBusy(false); }
    }

    async function reviewRequest(form) {
      if(pending || !form.isConnected)return;
      const card=form.closest('[data-pa-request-row]'),inQueue=card.hasAttribute('data-pa-queue-request');
      const source=inQueue?queue:detail?.payoutRequests, row=source?.items.find(r=>r.id===card.dataset.paRequestRow);
      const action=form.dataset.paRequestAction;
      if(!row || row.status!==card.dataset.status || !['requested','approved'].includes(row.status))return;
      const id=inQueue?row.partnerId:detail.account.id;
      const payload={action,id,payoutRequestId:row.id};
      if(action==='approvePayout') {
        if(row.status!=='requested')return;
      } else if(action==='payPayout') {
        if(row.status!=='approved')return;
        payload.reference=form.elements.reference.value.trim();
        if(!payload.reference || payload.reference.length>120)return fail(form,'reference',t('Enter the completed transfer reference.','أدخل مرجع التحويل المكتمل.'));
      } else if(action==='declinePayout') {
        payload.expectedStatus=row.status;
        payload.reason=form.elements.reason.value.trim();
        if(payload.reason.length>280)return fail(form,'reason',t('Use up to 280 characters for the reason.','استخدم حتى ٢٨٠ حرفاً لسبب الرفض.'));
      } else return;
      const localMessage=form.querySelector('[data-pa-form-message]');
      const resultMessage=()=>inQueue?queueMessage:find('[data-pa-request-message]') || message;
      const refresh=()=>Promise.all([loadQueue(),state.id?loadDetail(state.id):Promise.resolve()]);
      capture();
      captureRequests(queueRoot,state.queueDrafts);
      detailSeq++;queueSeq++;
      pane.removeAttribute('aria-busy');queueRoot.removeAttribute('aria-busy');queueRoot.inert=false;
      markBusy(true);
      notice(localMessage,t('Saving…','جارٍ الحفظ…'));
      try {
        const result=await api(null,payload);
        dukaanPayoutNotices.changed();
        if(!active())return;
        // The partner account remains selected even when a different request is handled in the global queue.
        for(const drafts of [state.queueDrafts,state.forms.requests]){
          if(drafts[row.id]) drafts[row.id]={open:drafts[row.id].open,status:result.status};
        }
        await refresh();
        if(!active())return;
        const text=action==='approvePayout'?t('Request approved for external transfer.','اعتُمِد الطلب للتحويل الخارجي.'):
          action==='declinePayout'?t('Request declined. Funds released for withdrawal.','رُفض الطلب وأُتيح المبلغ للسحب.'):
          t('External transfer recorded.','تم تسجيل التحويل الخارجي.');
        notice(resultMessage(),text+' '+money(row.amountMinor));
      } catch(error) {
        if(!active())return;
        if(['payout_state','request_conflict','insufficient_balance','not_found'].includes(error.message)){
          await refresh();
          if(active())notice(resultMessage(),errorMessage(error),true);
        } else notice(localMessage.isConnected?localMessage:resultMessage(),errorMessage(error),true);
      } finally { if(active())markBusy(false); }
    }

    root.addEventListener('submit',event=>{
      event.preventDefault();
      if(event.target.hasAttribute('data-pa-request-action'))reviewRequest(event.target);
      else send(event.target);
    });
    root.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(!button || pending)return;
      if(button.hasAttribute('data-pa-view')){
        showView(button.dataset.paView);
        if(state.view==='queue'){captureRequests(queueRoot,state.queueDrafts);notices.refresh();emailDelivery.refresh();loadQueue();}
      }
      else if(button.hasAttribute('data-pa-start'))inviteOpen(true);
      else if(button.hasAttribute('data-pa-state')){
        find('[data-pa-status-filter]').value=state.status===button.dataset.paState?'':button.dataset.paState;
        filterList(false);
      }
      else if(button.hasAttribute('data-pa-copy')){
        const out=find('[data-pa-copied]'),value=new URL(portal(),location.origin).href;
        Promise.resolve().then(()=>navigator.clipboard.writeText(value)).then(()=>{
          out.textContent=t('Copied','تم النسخ');
        },()=>{
          const input=document.createElement('input');
          input.readOnly=true;input.dir='ltr';input.value=value;
          input.setAttribute('aria-label',t('Portal link','رابط البوابة'));
          out.replaceChildren(input);input.select();
        });
      }
      else if(button.hasAttribute('data-pa-invite-open'))inviteOpen(invitePanel.hidden);
      else if(button.hasAttribute('data-pa-invite-close')){inviteOpen(false);find('[data-pa-invite-open]').focus();}
      else if(button.hasAttribute('data-pa-queue-refresh')){
        captureRequests(queueRoot,state.queueDrafts);notices.refresh();emailDelivery.refresh();loadQueue();
      } else if(button.hasAttribute('data-pa-queue-partner')){
        showView('accounts');
        const id=button.dataset.paQueuePartner;
        if(!list.accounts.some(a=>a.id===id)){
          search.value=state.search='';state.page=0;
          find('[data-pa-status-filter]').value=state.status='';
          find('[data-pa-role-filter]').value=state.role='';
          clearTimeout(timer);loadList();
        }
        if(id===state.id && detail)find('[data-pa-name]').focus();
        else select(id);
      }
      else if(button.hasAttribute('data-pa-jump')){
        const target=button.dataset.paJump;
        (target==='accounts'?search:find('#pa-'+target+'-title'))?.focus();
      }
      else if(button.hasAttribute('data-pa-retry-list'))loadList();
      else if(button.hasAttribute('data-pa-account')) {
        const id=button.dataset.paAccount;
        if(id===state.id && detail)find('[data-pa-name]').focus();
        else select(id);
      } else if(button.hasAttribute('data-pa-page')){
        const n=Number(button.dataset.value);
        if(button.dataset.paPage==='accounts'){state.page=n;loadList(true);}
        else if(button.dataset.paPage==='payoutQueue'){captureRequests(queueRoot,state.queueDrafts);state.queuePage=n;loadQueue();}
        else {
          capture();
          if(button.dataset.paPage==='referrals')state.refPage=n;
          else if(button.dataset.paPage==='payoutRequests')state.payoutPage=n;
          else state.entryPage=n;
          loadDetail(state.id);
        }
      } else if(button.hasAttribute('data-pa-refresh')){
        capture();loadDetail(state.id);
      } else if(button.hasAttribute('data-pa-reload-form')){
        capture();
        if(button.closest('[data-pa-terms]'))delete state.forms.terms;
        if(button.closest('[data-pa-offer]'))delete state.forms.offer;
        loadDetail(state.id);
      }
    });
    root.addEventListener('input',event=>{
      const ctl=event.target, form=ctl.form;
      if(ctl===search){filterList(true);return;}
      if(ctl.matches('[data-pa-offer-search]')){
        const sku=find('[data-pa-sku]').value;
        rememberOffer();
        drawOffers(sku,true);return;
      }
      if(!form)return;
      ctl.removeAttribute('aria-invalid');
      if(form.hasAttribute('data-pa-payout-pay')){
        form.querySelector('[type=submit]').disabled=!form.elements.reference.value.trim();
        return;
      }
      if(form.hasAttribute('data-pa-terms') || form.hasAttribute('data-pa-offer'))form.dataset.modified='true';
      if(form.hasAttribute('data-pa-confirm')){
        if(ctl.name!=='paymentConfirmed')form.elements.paymentConfirmed.checked=false;
        const ref=detail.referrals.items.find(row=>row.id===form.dataset.paConfirm);
        if(ref)preview(form,ref);
      }
    });
    root.addEventListener('change',event=>{
      const ctl=event.target, form=ctl.form;
      if(ctl.matches('[data-pa-queue-status]')){
        captureRequests(queueRoot,state.queueDrafts);
        state.queueStatus=ctl.value;state.queuePage=0;
        notice(queueMessage,'');loadQueue();
      } else if(ctl.matches('[data-pa-role-filter],[data-pa-status-filter]'))filterList(false);
      else if(ctl.matches('[data-pa-sku]')){
        delete state.forms.offer;drawOffers(ctl.value,false);
      } else if(form?.hasAttribute('data-pa-offer') && ctl.name==='kind'){
        form.dataset.modified='true';
        const label=form.querySelector('[data-pa-value-label]'), kind=ctl.value;
        label.hidden=kind==='inherit';
        if(!label.hidden){
          const o=detail.offers.find(row=>row.sku===find('[data-pa-sku]').value);
          label.querySelector('span').textContent=kind==='net'?t('Partner price (QAR)','سعر الشريك (ر.ق.)'):t('Earnings rate (%)','نسبة الأرباح (%)');
          form.elements.value.value=decimal(o.rule.kind===kind ? o.rule.value : kind==='percent'?detail.account.defaultBps:o.netMinor);
        }
      } else if(form?.hasAttribute('data-pa-terms'))form.dataset.modified='true';
      else if(form?.hasAttribute('data-pa-confirm') && ctl.name==='paymentConfirmed'){
        const ref=detail.referrals.items.find(row=>row.id===form.dataset.paConfirm);
        if(ref)preview(form,ref);
      }
    });

    state.page=list.page;
    renderList();
    if(state.invitation)for(const [k,v] of Object.entries(state.invitation))invite.elements[k].value=v;
    if(state.inviteOpen)inviteOpen(true);
    const queueReady=loadQueue();
    if(state.id || list.accounts[0])await Promise.all([queueReady,select(state.id || list.accounts[0].id,false)]);
    else {
      if(!Object.keys(list.summary||{}).length)emptyPanel();
      else pane.innerHTML=`<div class="cat-panel"><p class="cat-help">${t('Clear filters to see more accounts.','أزل عوامل التصفية لعرض المزيد من الحسابات.')}</p></div>`;
      await queueReady;
    }
  }

  window.addEventListener('hashchange',()=>{if(current && !current.root.isConnected)current=null;});
  function mount() {
    const controller=new AbortController();
    initialize(controller.signal);
    return ()=>controller.abort();
  }
  return {page,mount};
})();

function adminPartnersPage() {
  return dukaanStaffPartners.page();
}

function mountAdminPartners() {
  return dukaanStaffPartners.mount();
}
