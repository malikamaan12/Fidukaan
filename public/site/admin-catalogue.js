/* Staff product catalogue. Product identity and edit revisions are issued by the server. */
const dukaanCatalogueAdmin = (() => {
  const t = (english, arabic) => studioText(english, arabic);
  const pair = values => values?.[lang === 'ar' ? 1 : 0] || '';
  const groups = ['uv', 'print', 'gifts', 'jewellery', 'decor'];
  const groupName = key => pair(ServiceQuotes.shopGroups[key]);
  const endpoint = '/api/admin/catalogue';
  const pageSize = 8;
  const galleryLimit = 4;
  const exportLimit = 100;
  const maxImageBytes = 5 * 1024 * 1024;
  const skuPattern = /^[a-z\d](?:[a-z\d_-]{0,62}[a-z\d])?$/i;
  const csvHeader = 'sku,template,name_en,name_ar,description_en,description_ar,unit_qar,setup_qar,active,featured,sale_price_qar,clearance,category_id,subcategory_id,revision';
  const noCategoryFilter=',none';
  let previousMount;
  let resume;

  function html(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  }

  function imageUrl(path) {
    if (!path) return '';
    try {
      const url = new URL(path, document.baseURI);
      return url.origin === location.origin && /^https?:$/.test(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function numberText(value) {
    return new Intl.NumberFormat(lang === 'ar' ? 'ar-QA' : 'en-QA').format(value);
  }

  function decimal(value) {
    const input = String(value).trim().replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 1632))
      .replace(/[۰-۹]/g, n => String(n.charCodeAt(0) - 1776)).replace(/٫/g, '.');
    if (!/^\d+(?:\.\d{1,2})?$/.test(input)) return NaN;
    const amount = Number(input);
    return amount <= 1000000 ? amount : NaN;
  }

  const money = minor => new Intl.NumberFormat(lang === 'ar' ? 'ar-QA' : 'en-QA', {style:'currency',currency:'QAR'}).format(minor / 100);
  const onSale = product => Number.isFinite(product.salePrice) && product.salePrice >= 0 && product.salePrice < product.unit;
  const saleFromRate = (unitMinor,bps) => Math.round(unitMinor * (10000 - bps) / 10000);

  // The discount is saved as one QAR price. Keep the input the operator last edited
  // authoritative while its companion field and the savings preview update.
  function draftOffer(draft) {
    const fromRate = draft.saleBasis === 'percent';
    const field = fromRate ? 'salePercent' : 'salePrice';
    const raw = String(draft[field] ?? '').trim();
    if (!raw) return {};
    const unit = decimal(draft.unit), value = decimal(raw);
    if (!Number.isFinite(unit)) return {field:'unit',error:priceHelp()};
    if (!Number.isFinite(value) || (fromRate && (value <= 0 || value > 100))) {
      return {field,error:fromRate ? percentHelp() : saleHelp()};
    }
    const regular = Math.round(unit * 100);
    const sale = fromRate ? saleFromRate(regular,Math.round(value * 100)) : Math.round(value * 100);
    if (sale >= regular) return {field,error:fromRate ?
      t('Choose a percentage that reduces the unit price by at least QAR 0.01.','اختر نسبة تخفّض سعر القطعة بمقدار ٠٫٠١ ر.ق. على الأقل.') : saleHelp()};
    return {regular,sale,saving:regular-sale};
  }

  function option(value, text, selected) {
    return `<option value="${html(value)}"${value === selected ? ' selected' : ''}>${html(text)}</option>`;
  }

  function categoryOptions(records,selected) {
    return records.map(record=>option(record.id,pair(record.name),selected)).join('');
  }

  function notify(element, message, error = false) {
    element.textContent = message;
    element.classList.toggle('cat-error', error);
    element.setAttribute('role', error ? 'alert' : 'status');
  }

  async function request(body,query) {
    const init = {cache:'no-store', credentials:'same-origin'};
    if (body) {
      init.method = 'POST';
      if (body instanceof FormData) init.body = body;
      else {
        init.headers = {'Content-Type':'application/json'};
        init.body = JSON.stringify(body);
      }
    }
    const response = await fetch(query?endpoint+'?'+new URLSearchParams(query):endpoint, init);
    if (response.ok && (body?.action === 'export'||query?.view==='moveHistory'&&query.format==='csv')) {
      if (!/^text\/csv\b/i.test(response.headers.get('content-type') || '')) throw new Error('invalid_export');
      const file=await response.blob();
      if(!file.size)throw new Error('invalid_export');
      return file;
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(String(result.error || ''));
      Object.assign(error, {status:response.status, field:result.field, row:result.row,skus:Array.isArray(result.skus)?result.skus.filter(sku=>typeof sku==='string'):[]});
      throw error;
    }
    return result;
  }

  function fieldTitle(key) {
    const labels = {
      sku: ['SKU', 'رمز المنتج'], template: ['Design template', 'قالب التخصيص'],
      categoryId:['Category','الفئة'],subcategoryId:['Subcategory','الفئة الفرعية'],
      category_id:['Category ID','معرّف الفئة'],subcategory_id:['Subcategory ID','معرّف الفئة الفرعية'],
      name_en: ['English name', 'الاسم بالإنجليزية'], name_ar: ['Arabic name', 'الاسم بالعربية'],
      description_en: ['English description', 'الوصف بالإنجليزية'], description_ar: ['Arabic description', 'الوصف بالعربية'],
      name: ['Product names', 'أسماء المنتج'], description: ['Descriptions', 'أوصاف المنتج'],
      unit: ['Regular unit price', 'سعر القطعة الأصلي'], setup: ['Setup fee', 'رسوم التجهيز'],
      unit_qar: ['Regular unit price', 'سعر القطعة الأصلي'], setup_qar: ['Setup fee', 'رسوم التجهيز'],
      salePrice:['Sale unit price','سعر القطعة بعد الخصم'], sale_price_qar:['Sale unit price','سعر القطعة بعد الخصم'],
      necklaceRatesMinor:['Necklace option prices','أسعار خيارات القلادة'], necklaceOptions:['Custom necklace options','خيارات القلادة المخصّصة'],
      chainStockEdits:['Combination stock','مخزون التركيبات'],stock:['Stock quantity','كمية المخزون'],
      chainThresholdEdits:['Stock alert thresholds','حدود تنبيهات المخزون'],threshold:['Low-stock threshold','حدّ تنبيه انخفاض المخزون'],
      salePercent:['Discount','نسبة الخصم'], clearance:['Clearance','تصفية'],
      active: ['Visibility', 'حالة العرض'], featured: ['Featured product','منتج مميّز'], revision: ['Revision', 'رقم الإصدار'],
      image: ['Product photo', 'صورة المنتج'], photo: ['Product photo', 'صورة المنتج'],
      gallery: ['Product photos','صور المنتج'], skus: ['Selected SKUs','رموز المنتجات المختارة'], csv: ['CSV file', 'ملف CSV']
    };
    return pair(labels[key]) || String(key || '');
  }

  function errorText(error) {
    const code = String(error.message || '').toLowerCase();
    let reason;
    if (error.status === 403 || error.status === 401) reason = L().unauth;
    else if (code === 'duplicate_row') reason = t('This SKU appears more than once in the CSV. Keep one row per SKU.', 'تكرّر هذا الرمز في ملف CSV. احتفظ بصف واحد لكل رمز منتج.');
    else if (code === 'duplicate_sku') reason = t('This SKU already exists. Select it to edit the product, or choose a different SKU.', 'هذا الرمز موجود بالفعل. اختره لتعديل المنتج، أو استخدم رمزاً آخر.');
    else if (code === 'reserved_sku') reason = t('The shop uses this code for navigation. Choose a different SKU.', 'هذا الرمز مستخدم للتنقّل في المتجر. اختر رمزاً آخر.');
    else if (code === 'invalid_sku') reason = skuHelp();
    else if (code === 'duplicate_category') reason=t('A name at this level is already in use. Check both names and choose a different name.','أحد الاسمين مستخدم بالفعل في هذا المستوى. راجع الاسمين واختر اسماً مختلفاً.');
    else if (code === 'invalid_category') reason=t('Choose an existing category or leave the category unassigned.','اختر فئة موجودة أو اترك المنتج بلا فئة.');
    else if (code === 'invalid_subcategory') reason=t('Choose a subcategory belonging to the selected category.','اختر فئة فرعية تندرج ضمن الفئة المحددة.');
    else if (code === 'taxonomy_conflict') reason=t('The categories changed while you were editing. Review the latest list before saving your names.','تغيّرت الفئات أثناء التعديل. راجع القائمة المحدّثة قبل حفظ الاسمين.');
    else if (code === 'stock_conflict') reason=t('A stock count changed while this product was open. Load the latest saved version, check the current quantity and reapply your edits.',
      'تغيّرت إحدى كميات المخزون أثناء تعديل المنتج. حمّل أحدث إصدار محفوظ، وراجع الكمية الحالية ثم أعد تطبيق تعديلاتك.');
    else if (code === 'threshold_conflict') reason=t('A stock alert threshold changed while this product was open. Load the latest saved version, review the current threshold and reapply your edits.',
      'تغيّر أحد حدود تنبيهات المخزون أثناء تعديل المنتج. حمّل أحدث إصدار محفوظ، وراجع الحدّ الحالي ثم أعد تطبيق تعديلاتك.');
    else if (code === 'revision_conflict' || error.status === 409) reason = t('The saved revision has changed. Review the latest version before applying your changes.', 'تغيّر الإصدار المحفوظ. راجع أحدث إصدار قبل تطبيق تعديلاتك.');
    else if (code === 'invalid_header') reason = t('Use the column names and order in the CSV template.', 'استخدم أسماء الأعمدة وترتيبها كما في قالب CSV.');
    else if (code === 'file_too_large') reason = t('Upload a CSV file of 1 MB or less.', 'ارفع ملف CSV بحجم ١ ميغابايت أو أقل.');
    else if (code === 'invalid_chain_asset') reason=t('A chain photo or model could not be found. Upload it again and save the product.','تعذّر العثور على صورة السلسلة أو نموذجها. أعد رفع الملف ثم احفظ المنتج.');
    else if (code === 'invalid_font') reason=t('Upload the font again before saving this necklace.','أعد رفع ملف الخط قبل حفظ هذه القلادة.');
    else if (code === 'gallery_limit') reason = galleryHelp();
    else if (code === 'invalid_gallery') reason = t('Check the photo selection and save again.', 'تحقّق من الصور المختارة وأعد الحفظ.');
    else if (/photo|image/.test(code)) reason = imageHelp();
    else if (code === 'template_locked') reason = t('A built-in product keeps its original design template.', 'يحتفظ المنتج الأساسي بقالب تخصيصه الأصلي.');
    else if (/template/.test(code)) reason = t('Choose a valid design template for this SKU.', 'اختر قالب تخصيص صالحاً لهذا الرمز.');
    else if (error.field === 'revision') reason = t('Leave the revision blank for a new SKU or enter the saved revision for an update.', 'اترك رقم الإصدار فارغاً للمنتج الجديد أو أدخل رقم الإصدار المحفوظ للتحديث.');
    else if (code === 'too_many_rows') reason = t('Upload up to 100 product rows at a time.', 'ارفع حتى ١٠٠ صف منتج في كل مرة.');
    else if (/csv|rows|encoding/.test(code)) reason = t('Check the CSV format and upload up to 100 product rows in UTF-8.', 'تحقّق من تنسيق CSV وارفع حتى ١٠٠ صف منتج بترميز UTF-8.');
    else if (['unit','unit_qar','setup','setup_qar'].includes(error.field)) reason = priceHelp();
    else if (['salePrice','sale_price_qar'].includes(error.field) || code === 'invalid_sale_price') reason = saleHelp();
    else if (error.field === 'clearance' || code === 'invalid_clearance') reason = t('Clearance must be true or false. A clearance item needs a sale price below its regular unit price.','استخدم true أو false للتصفية. يتطلب منتج التصفية سعر بيع أقل من سعر القطعة الأصلي.');
    else if (error.field === 'active') reason = t('Enter true for visible or false for hidden.', 'أدخل true للعرض أو false للإخفاء.');
    else if (error.field === 'featured') reason = t('Enter true to feature the product or false to remove it from featured products.', 'أدخل true لتمييز المنتج أو false لإزالته من المنتجات المميّزة.');
    else if (error.field === 'name') reason = t('Enter a name in each language, up to 120 characters each.', 'أدخل اسماً بكل لغة، وبحد أقصى ١٢٠ حرفاً لكل اسم.');
    else if (error.field === 'description') reason = t('Enter a description in each language, up to 1,000 characters each.', 'أدخل وصفاً بكل لغة، وبحد أقصى ١٠٠٠ حرف لكل وصف.');
    else if (error.status === 400 || error.status === 422) reason = t('Check the product details and try again.', 'تحقّق من تفاصيل المنتج وحاول مجدداً.');
    else reason = t('Could not reach the catalogue. Please try again.', 'تعذّر الاتصال بالكتالوج. حاول مجدداً.');
    const where = [];
    if (Number.isInteger(error.row)) where.push(t('Row ', 'الصف ') + numberText(error.row));
    if (error.field) where.push(fieldTitle(error.field));
    return where.length ? where.join(' · ') + ' — ' + reason : reason;
  }

  function imageHelp() {
    return t('JPG, PNG or WebP. Up to 5 MB and 20 megapixels per photo.', 'صور JPG أو PNG أو WebP. حتى ٥ ميغابايت و٢٠ ميغابكسل لكل صورة.');
  }

  function galleryHelp() {
    return t('Choose up to four photos including the cover.', 'اختر حتى أربع صور شاملةً صورة الغلاف.');
  }

  function skuHelp() {
    return t('Use 1–64 English letters or digits. Hyphens and underscores may go between letters or digits.', 'استخدم من ١ إلى ٦٤ حرفاً إنجليزياً أو رقماً. يمكن وضع الشرطة أو الشرطة السفلية بين الحروف والأرقام.');
  }

  function priceHelp() {
    return t('Enter a QAR amount from 0 to 1,000,000 with up to two decimal places.', 'أدخل مبلغاً بين ٠ ومليون ريال قطري، وبمنزلتين عشريتين كحد أقصى.');
  }

  function saleHelp() {
    return t('Enter a QAR amount below the regular unit price with up to two decimal places. A sale price of zero is allowed.',
      'أدخل مبلغاً أقل من سعر القطعة الأصلي، وبمنزلتين عشريتين كحد أقصى. يمكن أن يكون سعر البيع صفراً.');
  }

  function percentHelp() {
    return t('Enter a discount from 0.01% to 100%, with up to two decimal places.',
      'أدخل نسبة خصم من ٠٫٠١٪ إلى ١٠٠٪، وبمنزلتين عشريتين كحد أقصى.');
  }

  function page() {
    resume = previousMount?.root.isConnected ? previousMount.snapshot() : null;
    previousMount?.release();
    previousMount = null;
    return `<main class="cat-page">${studioNavigation('#/admin', t('Team workspace','مساحة الفريق'))}
      <div class="cat-wrap">${teamNavigation('catalogue')}<div id="admin-catalogue"><p class="cat-message" role="status">${t('Loading products…','جارٍ تحميل المنتجات…')}</p></div></div>
      ${footer()}</main>`;
  }

  function categoryManagerMarkup() {
    const languages=lang==='ar'?['ar','en']:['en','ar'];
    return `<section class="cat-panel cat-category-panel" id="cat-category-panel" aria-labelledby="cat-category-title" hidden>
      <h2 id="cat-category-title">${t('Manage categories','إدارة الفئات')}</h2>
      <form data-catalogue-category-form novalidate><fieldset class="cat-category-controls">
        <div class="cat-category-fields"><label class="cat-field">${t('Parent category','الفئة الرئيسية')}
          <select data-catalogue-category-parent></select></label>
          <label class="cat-field"><span data-catalogue-category-target-label></span><select data-catalogue-category-target></select></label></div>
        <div class="cat-category-fields">${languages.map(code=>`<label class="cat-field">${fieldTitle('name_'+code)}
          <input name="category_name_${code}" lang="${code}" dir="${code==='ar'?'rtl':'ltr'}" maxlength="80" required></label>`).join('')}</div>
        <div class="cat-category-ids" data-catalogue-category-ids></div>
        <button type="submit" class="cat-button cat-primary" data-catalogue-category-save></button>
      </fieldset><p data-catalogue-category-message class="cat-message" role="status"></p></form></section>`;
  }

  function moveMarkup() {
    return `<section class="cat-move" aria-labelledby="cat-move-heading"><h3 id="cat-move-heading">${t('Move products','نقل المنتجات')}</h3>
      <div class="cat-move-scopes">
        <label><input type="checkbox" data-catalogue-select-filtered>${t('Select all filtered results','تحديد كل النتائج المطابقة')}<span data-catalogue-filtered-size></span></label></div>
      <div class="cat-move-summary"><p class="cat-count" id="cat-move-selection" data-catalogue-selection-count role="status" aria-atomic="true"></p>
        <button type="button" class="cat-text-link" data-catalogue-clear-selection hidden>${t('Clear selection','مسح التحديد')}</button></div>
      <fieldset class="cat-move-destination" data-catalogue-move-target hidden><legend>${t('Destination','الوجهة')}</legend>
        <div class="cat-move-path"><label class="cat-field">${fieldTitle('categoryId')}<select data-catalogue-move-category required></select></label>
          <label class="cat-field">${t('Subcategory (optional)','الفئة الفرعية (اختياري)')}<select data-catalogue-move-subcategory></select></label></div>
        <p class="cat-help" data-catalogue-move-guard hidden></p>
        <button type="button" class="cat-text-link" data-catalogue-move-exclude-editor hidden></button>
        <button type="button" class="cat-text-link" data-catalogue-move-remove-missing hidden></button>
        <button type="button" class="cat-button cat-primary" data-catalogue-move aria-describedby="cat-move-selection"></button></fieldset>
      <p class="cat-message" data-catalogue-move-status role="status" tabindex="-1"></p>
      <p class="cat-help" data-catalogue-move-stale role="status" hidden></p>
      <details class="cat-move-conflicts" data-catalogue-move-conflicts hidden><summary></summary><p dir="ltr"></p></details>
      <button type="button" class="cat-text-link" data-catalogue-move-refresh hidden>${t('Reload product details','تحميل أحدث بيانات المنتجات')}</button>
    </section>`;
  }

  function workspace(availabilityPanel) {
    return `<div class="cat-directory">
    <header class="cat-heading">
      <h1>${t('Catalogue','الكتالوج')}</h1>
      <div class="cat-main-actions">
      <button type="button" class="cat-button cat-tools-toggle" aria-expanded="false" aria-controls="cat-tools" data-cat-tools>${t('Tools','أدوات')} <span aria-hidden="true">⌄</span></button>
      <button type="button" class="cat-button cat-primary" data-catalogue-new><span aria-hidden="true">+</span> ${t('Add product','أضف منتجاً')}</button>
      </div>
    </header>
    <div id="cat-tools" hidden>
    <div class="cat-actions">
      <button type="button" class="cat-button" data-catalogue-categories aria-expanded="false" aria-controls="cat-category-panel">${t('Manage categories','إدارة الفئات')}</button>
      <button type="button" class="cat-button" data-catalogue-history-toggle aria-expanded="false" aria-controls="cat-move-history">${t('Move history','سجل النقل')}</button>
      <button type="button" class="cat-button" data-catalogue-import aria-expanded="false" aria-controls="cat-import-panel">${t('Import CSV','استيراد CSV')}</button>
      <a href="/${lang}/shop" class="cat-text-link" target="_blank" rel="noopener">${t('View shop','عرض المتجر')} ↗</a></div>
    <div class="cat-export-tools">
          <label class="cat-field" data-catalogue-export-range hidden>${t('CSV batch','دفعة التصدير')}<select data-catalogue-export-batch></select></label>
          <button type="button" class="cat-page-button" data-catalogue-export>${t('Export results (CSV)','تصدير النتائج (CSV)')}</button>
        </div><p data-catalogue-export-status role="status" class="cat-message"></p>
    ${availabilityPanel}
    ${categoryManagerMarkup()}
    <section id="cat-move-history" class="cat-panel cat-history" data-catalogue-history aria-labelledby="cat-history-title" hidden></section>
    <section class="cat-panel cat-import-panel" id="cat-import-panel" hidden>
      <h2>${t('Import products','استيراد منتجات')}</h2>
      <p class="cat-help">${t('Use one row per product, up to 100 rows. For new SKUs leave the revision empty. For updates, use the revision shown in the product editor.', 'استخدم صفاً لكل منتج وبحد أقصى ١٠٠ صف. اترك الإصدار فارغاً للمنتجات الجديدة. للتحديث استخدم رقم الإصدار الظاهر في محرّر المنتج.')}</p>
      <p class="cat-help">${t('Enter a lower unit price in','أدخل سعر القطعة المخفّض في')} <bdi dir="ltr">sale_price_qar</bdi>.
        ${t('For clearance, set','للتصفية، اضبط')} <bdi dir="ltr">clearance</bdi> ${t('to','على')} <bdi dir="ltr">true</bdi>.
        ${t('To remove a discount, leave the sale price empty and set clearance to','لإلغاء الخصم، اترك السعر المخفّض فارغاً واضبط التصفية على')} <bdi dir="ltr">false</bdi>.</p>
      <p class="cat-help">${t('Copy IDs from Manage categories. Leave both ID cells empty to clear a product’s category. Older files without these columns keep saved assignments.',
        'انسخ المعرّفات من إدارة الفئات. اترك خليّتَي المعرّف فارغتين لإلغاء تصنيف المنتج. تحتفظ الملفات القديمة التي لا تتضمّن هذين العمودين بالتصنيفات المحفوظة.')}</p>
      <div class="cat-import-tools"><label class="cat-field">${t('CSV file (UTF-8)','ملف CSV بترميز UTF-8')}
        <span class="cat-file-picker"><span aria-hidden="true">${t('Choose a CSV file','اختر ملف CSV')}</span><input type="file" data-catalogue-csv accept=".csv,text/csv"></span>
      </label><button type="button" class="cat-text-link" data-catalogue-template>${t('Download CSV template','تنزيل قالب CSV')}</button></div>
      <p data-catalogue-import-status class="cat-message" role="status"></p>
      <div class="cat-import-buttons"><button type="button" class="cat-button cat-primary" data-catalogue-import-confirm disabled>${t('Import products','استيراد المنتجات')}</button>
      <button type="button" class="cat-button" data-catalogue-import-check hidden>${t('Check file again','إعادة فحص الملف')}</button></div>
    </section>
    </div>
    <p data-catalogue-status-message class="cat-message" role="status"></p>
    <section class="cat-index" aria-label="${t('Products','المنتجات')}">
        <div class="cat-quick" role="group" aria-label="${t('Product status','حالة المنتج')}" data-catalogue-readiness-summary></div>
        <div class="cat-finder">
          <label class="cat-field cat-search"><span class="cat-sr-only">${t('Search products','البحث في المنتجات')}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/></svg>
          <input type="search" dir="auto" data-catalogue-search placeholder="${t('Search by name or SKU','ابحث بالاسم أو الرمز')}"></label>
          <button type="button" class="cat-button" data-cat-filter-toggle aria-expanded="false" aria-controls="cat-more-filters">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h6m4 0h8M3 17h10m4 0h4"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/></svg>
            ${t('Filters','تصفية')}<span data-cat-filter-count></span>
          </button>
          <button type="button" class="cat-text-link" data-catalogue-clear-filters hidden>${t('Clear','مسح')}</button>
        </div>
        <div class="cat-filters" id="cat-more-filters" hidden>
          <label class="cat-field">${t('Collection','المجموعة')}<select data-catalogue-collection>
            ${option('',t('All collections','كل المجموعات'),'')}${Object.keys(ServiceQuotes.shopGroups).map(key=>option(key,groupName(key),'')).join('')}</select></label>
          <label class="cat-field">${t('Visibility','حالة العرض')}<select data-catalogue-status>
            ${option('',t('All products','كل المنتجات'),'')}${option('visible',t('Visible','ظاهر'),'')}${option('open',t('Available','متاح'),'')}${option('soon',t('Coming soon','قريبًا'),'')}${option('hidden',t('Hidden','مخفي'),'')}</select></label>
          <label class="cat-field">${fieldTitle('categoryId')}<select data-catalogue-category-filter></select></label>
          <label class="cat-field">${fieldTitle('subcategoryId')}<select data-catalogue-subcategory-filter></select></label>
          <label class="cat-field">${t("Readiness","جاهزية المنتج")}<select data-catalogue-readiness>${option("",t("All products","كل المنتجات"),"")}${option("attention",t("Needs review","يحتاج إلى مراجعة"),"")}${Object.entries(DukaanOperations.readinessLabels).map(([key,label])=>option(key,pair(label),"")).join("")}</select></label>
          <label class="cat-field cat-promotion-filter">${t('Promotion','العروض')}<select data-catalogue-promotion>
            ${option('',t('All products','كل المنتجات'),'')}${option('newUntil',t('New arrivals','وصل حديثاً'),'')}${option('trendingUntil',t('Trending picks','مختارات رائجة'),'')}${option('sale',t('On sale','عليها خصم'),'')}${option('clearance',t('Clearance','تصفية'),'')}${option('regular',t('Regular price only','بالسعر الأصلي فقط'),'')}</select></label>
        </div>
        <div class="cat-list-meta">
          <label><input type="checkbox" data-catalogue-select-page>${t('Select page','تحديد الصفحة')} <span data-catalogue-page-size></span></label>
          <p class="cat-count" data-catalogue-count aria-live="polite"></p>
        </div>
        ${moveMarkup()}
        <div class="cat-list" data-catalogue-list></div>
        <div class="cat-pager" data-catalogue-pager></div>
      </section>
    </div>
      <section class="cat-panel cat-editor" data-catalogue-editor aria-labelledby="cat-editor-title" hidden></section>`;
  }

  function chainStockLevels(options) {
    const levels=new Map();
    for(const [chainStyle,option] of Object.entries(options?.chainStyle??{})){
      for(const row of option.combinations??[]){
        const key=ServiceQuotes.chainStockKey({chainStyle,chainLength:row.length,metalColour:row.metal,finish:row.finish});
        if(key)levels.set(key,row.stock??null);
      }
    }
    return levels;
  }

  function chainStockEdits(draft,levels) {
    const edits=[];
    // Compare only surviving identities to the counts read when this draft opened.
    // Removed identities are retired by the server together with the changed design.
    for(const [key,quantity] of levels){
      const expected=draft.chainStockAtRead.get(key)??null;
      if(quantity!==expected)edits.push({key,expected,quantity});
    }
    return edits;
  }

  function chainThresholdEdits(draft,levels) {
    const edits=[];
    for(const [key,quantity] of levels){
      if(quantity===null)continue;
      const expected=draft.chainThresholdsAtRead.get(key)??null;
      const threshold=draft.chainAlertThresholds[key]??null;
      if(threshold!==expected)edits.push({key,expected,threshold});
    }
    return edits;
  }

  function emptyDraft(template) {
    return {sku:'', template:template.sku, name:['',''], description:['',''], unit:String(template.unit),
      categoryId:template.categoryId??null,subcategoryId:template.categoryId?template.subcategoryId??null:null,categoryFromTemplate:true,
      setup:String(template.setup), salePrice:'',salePercent:'',saleBasis:'price',clearance:false,
      active:false, featured:false, revision:null, gallery:['template'],chainStockAtRead:new Map(),
      chainAlertThresholds:{},chainThresholdsAtRead:new Map()};
  }

  function draftFrom(product, templates) {
    const template = templates.find(row => row.sku === product.template);
    const paths = product.gallery?.length ? product.gallery : [product.image];
    const gallery = paths.map(path => !path || path === template.image ? 'template' : path);
    return {...product, name:[...product.name], description:[...product.description],
      categoryId:product.categoryId??null,subcategoryId:product.categoryId?product.subcategoryId??null:null,categoryFromTemplate:false,
      unit:String(product.unit), setup:String(product.setup), salePrice:product.salePrice==null?'':String(product.salePrice),
      salePercent:'',saleBasis:'price',clearance:!!product.clearance,featured:!!product.featured, gallery,
      chainStockAtRead:chainStockLevels(product.necklaceOptions),chainAlertThresholds:{...product.chainAlertThresholds},
      chainThresholdsAtRead:new Map(Object.entries(product.chainAlertThresholds??{}))};
  }

  function downloadBlob(file, name) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadTemplate(template) {
    const sample = ['DUK-SAMPLE-01',template.sku,'Sample product','منتج تجريبي',
      'A customisable sample item.','قطعة تجريبية قابلة للتخصيص.',String(template.unit),String(template.setup),'false','false','','false',
      template.categoryId??'',template.categoryId?template.subcategoryId??'':'',''];
    const csv = '\uFEFF' + csvHeader + '\r\n' + sample.join(',') + '\r\n';
    downloadBlob(new Blob([csv], {type:'text/csv;charset=utf-8'}),'dukaan-product-template.csv');
  }

  function necklacePrices(draft) {
    if (draft.template!=='name-necklace') return '';
    const q=ServiceQuotes;
    const groups=Object.entries(q.necklaceChoices).map(([group,choices])=>{
      const controls=Object.entries(choices).map(([code,label])=>{
        const key=group+'-'+code;
        const value=draft.feeInputs?.[key]??String((draft.necklaceRatesMinor?.[group]?.[code]??0)/100);
        return `<label class="cat-field">${html(pair(label))}
          <span class="cat-price-input"><input name="fee-${key}" data-necklace-rate="${group}" data-rate-code="${code}" inputmode="decimal" dir="ltr" value="${html(value)}" aria-describedby="cat-necklace-help"><span>${t('QAR','ر.ق.')}</span></span></label>`;
      }).join('');
      return `<fieldset class="cat-rate-group"><legend>${group==='chainStyle'?t('Standard chain fees','رسوم السلاسل بالتسعير العادي'):html(pair(q.necklaceChoiceLabels[group]))}</legend><div>${controls}</div></fieldset>`;
    }).join('');
    return `<fieldset class="cat-necklace-prices"><legend>${fieldTitle('necklaceRatesMinor')}</legend>
      <p id="cat-necklace-help" class="cat-help">${t('Set the extra price per necklace. Enter 0 to include an option. Lettering is charged only for scripts in the name. For length and finish prices, edit a chain style below.','أدخل السعر الإضافي لكل قلادة، أو ٠ لتضمين الخيار في السعر الأساسي. تُحتسب رسوم الخطوط المستخدمة في الاسم فقط. لتسعير الأطوال والتشطيبات، عدّل نمط السلسلة أدناه.')}</p>${groups}</fieldset><div data-necklace-options-editor>${necklaceAdminMarkup(draft,lang)}</div>`;
  }

  function editorMarkup(draft, templates) {
    const selected = templates.find(item => item.sku === draft.template);
    const existing = draft.revision !== null;
    const builtIn = existing && templates.some(item => item.sku.toLowerCase() === draft.sku.toLowerCase());
    const languages = lang === 'ar' ? ['ar','en'] : ['en','ar'];
    function languageFields(language) {
      const arabic = language === 'ar', index = arabic ? 1 : 0, dir = arabic ? 'rtl' : 'ltr';
      return `<div class="cat-language-fields"><label class="cat-field">${fieldTitle('name_' + language)}
        <input name="name_${language}" lang="${language}" dir="${dir}" value="${html(draft.name[index])}" maxlength="120" required></label>
        <label class="cat-field">${fieldTitle('description_' + language)}<textarea name="description_${language}" lang="${language}" dir="${dir}" rows="3" maxlength="1000" required>${html(draft.description[index])}</textarea></label></div>`;
    }
    return `<div class="cat-editor-head"><div><h2 id="cat-editor-title" tabindex="-1">${existing?html(pair(draft.name))||t('Edit product','تعديل المنتج'):t('New product','منتج جديد')}</h2>
      ${existing?`<p class="cat-revision"><bdi>${html(draft.sku)}</bdi> · ${t('Revision ','الإصدار ')}${numberText(draft.revision)}</p>`:''}</div>
      <button type="button" class="cat-text-link cat-browse" data-catalogue-browse>${t('Back to products','العودة للمنتجات')}</button></div>
      <div class="cat-message" data-catalogue-stale-editor hidden>${t('The category change was saved. Reload this product’s details to continue editing.','تم حفظ تغيير الفئة. حمّل أحدث بيانات هذا المنتج لمواصلة تعديله.')}
        <button type="button" class="cat-text-link" data-catalogue-refresh-editor>${t('Reload product details','تحميل أحدث بيانات المنتج')}</button></div>
      <form data-catalogue-form novalidate><fieldset class="cat-form-controls">
        <details class="cat-fold" ${existing?'':'open'}><summary>${t('SKU and design template','رمز المنتج وقالب التصميم')}</summary>
        <div class="cat-identity">
          <label class="cat-field">${t('SKU','رمز المنتج (SKU)')}<input name="sku" value="${html(draft.sku)}" dir="ltr" maxlength="64" spellcheck="false" autocapitalize="off" autocomplete="off" ${existing?'readonly':'required'}></label>
          <label class="cat-field">${t('Base design type','نوع التصميم الأساسي')}<select name="collection" ${builtIn?'disabled':''}>
            ${groups.map(key=>option(key,groupName(key),selected.group)).join('')}</select></label>
          <label class="cat-field">${fieldTitle('template')}<select name="template" ${builtIn?'disabled':''}>
            ${templates.filter(item=>item.group===selected.group).map(item=>option(item.sku,pair(item.name),draft.template)).join('')}</select>
            <bdi class="cat-template-code" data-catalogue-template-code>${html(draft.template)}</bdi></label>
        </div></details>
        <div class="cat-block"><h3>${t('Product details','تفاصيل المنتج')}</h3>
          <div class="cat-category-fields"><label class="cat-field">${fieldTitle('categoryId')}<select name="categoryId"></select></label>
            <label class="cat-field">${fieldTitle('subcategoryId')}<select name="subcategoryId"></select></label></div>
          <div class="cat-language-grid">${languages.map(languageFields).join('')}</div></div>
        <div class="cat-block"><h3>${t('Pricing','الأسعار')}</h3><div class="cat-prices">
          ${['unit','setup'].map(key=>`<label class="cat-field">${fieldTitle(key)} <span class="cat-price-input"><input name="${key}" value="${html(draft[key])}" inputmode="decimal" dir="ltr" required><span>${t('QAR','ر.ق.')}</span></span></label>`).join('')}
        </div>
        <details class="cat-fold" ${draft.salePrice||draft.salePercent||draft.merchandising?.newUntil||draft.merchandising?.trendingUntil?'open':''}>
        <summary>${t('Discounts and promotions','الخصومات والعروض')}</summary>
        <fieldset class="cat-offer"><legend>${t('Discount and clearance','الخصم والتصفية')}</legend>
          <p class="cat-help" id="cat-offer-help">${t('Enter a sale price or percentage to discount the unit price and enable clearance. Setup is charged separately.',
            'أدخل سعراً مخفّضاً أو نسبة خصم لتخفيض سعر القطعة وإتاحة خيار التصفية. تُحسب رسوم التجهيز على حدة.')}</p>
          <div class="cat-prices">${['salePrice','salePercent'].map(key=>`<label class="cat-field">${fieldTitle(key)}
            <span class="cat-price-input"><input name="${key}" value="${html(draft[key] ?? '')}" inputmode="decimal" dir="ltr" aria-describedby="cat-offer-help"><span>${key==='salePrice'?t('QAR','ر.ق.'):t('%','٪')}</span></span></label>`).join('')}</div>
          <div class="cat-offer-summary" data-catalogue-offer-summary role="status" aria-live="polite" aria-atomic="true"></div>
          <div class="cat-offer-actions"><label class="cat-publish cat-clearance"><input type="checkbox" name="clearance" ${draft.clearance?'checked':''} aria-describedby="cat-offer-help"><span>${t('Mark as clearance','عرض ضمن التصفية')}</span></label>
          <button type="button" class="cat-text-link" data-catalogue-remove-discount hidden>${t('Remove discount','إلغاء الخصم')}</button></div>
        </fieldset>
        <div class="cat-merchandising">${[['newUntil',t('Show as new until','إظهار كمنتج جديد حتى')],['trendingUntil',t('Show in trending picks until','إظهار ضمن مختارات رائجة حتى')]].map(([key,label])=>`<label class="cat-field">${label}<input type="date" name="${key}" value="${html(draft.merchandising?.[key]||'')}"></label>`).join('')}</div>
        </details></div>
        <div data-catalogue-necklace-prices>${necklacePrices(draft)}</div>
        <details class="cat-fold" data-cat-options ${draft.template==='catalogue-print'?'':'hidden'} ${existing?'':'open'}>
          <summary>${t('Sizes, colours and collections','المقاسات والألوان والمجموعات')}</summary>
          <div data-catalogue-print-options>${cataloguePrintAdmin.markup(draft)}</div>
        </details>
        <details class="cat-fold" ${existing?'':'open'}><summary>${t('Photos','الصور')}</summary>
        <fieldset class="cat-gallery-controls" data-catalogue-gallery-controls>
          <legend>${t('Product photos','صور المنتج')}</legend>
          <p class="cat-help" id="cat-photo-help">${galleryHelp()} ${imageHelp()}</p>
          <div class="cat-photo-row">
            <div class="cat-photo"><img data-catalogue-photo-preview alt="${t('Cover photo preview','معاينة صورة الغلاف')}"></div>
            <div><label class="cat-field">${t('Replace cover photo','استبدال صورة الغلاف')}<span class="cat-file-picker"><span aria-hidden="true">${t('Choose a photo','اختر صورة')}</span><input type="file" name="image" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-describedby="cat-photo-help"></span></label>
            <p class="cat-file-name" data-catalogue-photo-name dir="auto"></p><button type="button" class="cat-text-link" data-catalogue-reset-photo hidden>${t('Use template photo as cover','استخدام صورة القالب غلافاً')}</button></div>
          </div>
          <ol class="cat-gallery-list" data-catalogue-gallery aria-label="${t('Photo order','ترتيب الصور')}"></ol>
          <label class="cat-field cat-add-photos">${t('Add gallery photos','إضافة صور إلى المعرض')}<span class="cat-file-picker"><span aria-hidden="true">${t('Choose photos','اختر صوراً')}</span><input type="file" name="galleryPhotos" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-describedby="cat-photo-help cat-gallery-count"></span></label>
          <p class="cat-help" id="cat-gallery-count"></p><span class="cat-sr-only" role="status" data-catalogue-gallery-status></span>
        </fieldset></details>
        <div class="cat-publication"><label class="cat-publish"><input type="checkbox" name="active" ${draft.active?'checked':''}><span>${t('Visible in the shop','عرض المنتج في المتجر')}</span></label>
        <label class="cat-publish"><input type="checkbox" name="featured" ${draft.featured?'checked':''}><span>${t('Feature this product in the shop','تمييز هذا المنتج في المتجر')}</span></label></div>
      </fieldset>
      <div class="cat-save-row"><button type="submit" class="cat-button cat-primary" data-catalogue-save>${t('Save product','احفظ المنتج')}</button>
        <button type="button" class="cat-text-link" data-catalogue-browse>${t('Back to products','العودة للمنتجات')}</button>
        <a data-catalogue-view target="_blank" rel="noopener" class="cat-text-link" ${existing && draft.active?`href="/site/?lang=${lang}#/shop/${encodeURIComponent(draft.sku)}"`:'hidden'}>${t('View product','عرض المنتج')} <span aria-hidden="true">↗</span></a></div>
      <p class="cat-message" data-catalogue-form-status role="status"></p><button type="button" data-catalogue-latest class="cat-text-link" hidden>${t('Load the latest saved version','تحميل أحدث إصدار محفوظ')}</button>
      </form>`;
  }

  async function mount() {
    const root = document.getElementById('admin-catalogue');
    if (!root) return;
    const savedState = resume;
    resume = null;
    let products, templates, taxonomy, availability;
    try {
      ({products,templates,taxonomy={revision:0,categories:[]},availability}=await request());
      if (!Array.isArray(products) || !Array.isArray(templates) || !templates.length || !Array.isArray(taxonomy?.categories)) throw new Error();
    } catch (error) {
      if (!root.isConnected) return;
      const denied = error.status === 401 || error.status === 403;
      root.innerHTML = `<div class="cat-panel cat-load-error"><p role="alert">${html(errorText(error))}</p>
        ${denied?'':`<button type="button" class="cat-button" data-catalogue-retry>${t('Try again','حاول مجدداً')}</button>`}</div>`;
      root.querySelector('[data-catalogue-retry]')?.addEventListener('click', () => {
        resume = savedState;
        root.textContent = t('Loading products…','جارٍ تحميل المنتجات…');
        mount();
      });
      return;
    }
    if (!root.isConnected) return;
    root.innerHTML = workspace(`<details class="cat-panel cat-availability">
      <summary>${t('Shop availability','توافر المتجر')} <span data-open-count></span></summary>
      <p>${t('Switch a collection on to take orders. Closed collections stay visible as “Coming soon”. Changes save immediately.','فعّل المجموعة لتلقّي الطلبات. تظهر المجموعات المغلقة بعبارة «قريبًا». تُحفظ التغييرات فورًا.')}</p>
      <div class="cat-switch-grid" data-shop-switches></div>
      <p>${t('An item can be ordered through any open collection it belongs to. Turn an item off here to pause it everywhere. Hidden products stay hidden.','يمكن طلب القطعة من أي مجموعة مفتوحة تنتمي إليها. أوقف القطعة هنا لإيقاف طلبها في كل المجموعات. تبقى المنتجات المخفية مخفية.')}</p>
      <div class="cat-pause-item"><label>${t('Individual item','منتج محدد')}<select data-pick-product></select></label>
        <div data-item-switch></div></div>
      <div role="status" class="cat-message" data-availability-status></div>
    </details>`);
    const find = selector => root.querySelector(selector);
    const editor = find('[data-catalogue-editor]');
    const search = find('[data-catalogue-search]');
    const collection = find('[data-catalogue-collection]');
    const status = find('[data-catalogue-status]');
    const promotion = find('[data-catalogue-promotion]');
    const readinessFilter=find('[data-catalogue-readiness]');
    const categoryFilter=find('[data-catalogue-category-filter]'),subcategoryFilter=find('[data-catalogue-subcategory-filter]');
    const categoryPanel=find('#cat-category-panel'),categoryForm=find('[data-catalogue-category-form]');
    const managerParent=find('[data-catalogue-category-parent]'),managerTarget=find('[data-catalogue-category-target]');
    const managerNames=['en','ar'].map(code=>categoryForm.elements.namedItem('category_name_'+code));
    const managerMessage=find('[data-catalogue-category-message]');
    const moveParent=find('[data-catalogue-move-category]'),moveChild=find('[data-catalogue-move-subcategory]');
    const selectPage=find('[data-catalogue-select-page]'),selectFiltered=find('[data-catalogue-select-filtered]');
    const move=savedState?.move||{selected:new Map(),categoryId:null,subcategoryId:null,notice:null,needsLatest:false,missing:[]};
    const staleProducts=new Set();
    let listedRows=[],selectedInFilter=0;
    let historyPanel,historyExportPending=false;
    const bulkPanel = find('#cat-import-panel');
    const bulkStatus = find('[data-catalogue-import-status]');
    const confirmImport = find('[data-catalogue-import-confirm]');
    const checkImport = find('[data-catalogue-import-check]');
    const templateMap = new Map(templates.map(item => [item.sku, item]));
    const templateFor = () => templateMap.get(draft.template);
    const routeSku=location.hash.split('/')[3]||new URLSearchParams(location.search).get('sku');
    const linked=products.find(p=>p.sku.toLowerCase()===routeSku?.toLowerCase());
    const initial=linked||products.find(item=>item.active&&ServiceQuotes.shopProductOpen(item,availability))||products[0];
    const tools=find('[data-cat-tools]'),filters=find('[data-cat-filter-toggle]');
    function expand(button,open){
      button.setAttribute('aria-expanded',String(open));
      find('#'+button.getAttribute('aria-controls')).hidden=!open;
    }
    expand(tools,!!savedState?.toolsOpen);
    expand(filters,!!savedState?.filtersOpen);
    const directory=find('.cat-directory');
    function showEditor(open,focus=false){
      directory.hidden=open;
      editor.hidden=!open;
      if(!focus)return;
      const target=open?find('#cat-editor-title'):find('[data-catalogue-row][aria-current]')||search;
      target.focus({preventScroll:true});
      if(open)root.scrollIntoView({block:'start'});
      else target.scrollIntoView({block:'nearest'});
    }
    showEditor(savedState?.editing??!!linked);
    const visibility=item=>!item.active?'hidden':ServiceQuotes.shopProductOpen(item,availability)?'open':'soon';
    let draft = savedState?.draft || (initial ? draftFrom(initial,templates) : emptyDraft(templates[0]));
    let dirty = savedState?.dirty || false, customEditor;
    let listPage = savedState?.listPage || 0;
    let exportBatch = savedState?.exportBatch || 0, exportPending = false;
    const photoUrls = new Map();
    let photoCheck = 0, photoPending = false, busy = false;
    let csvFile = null, csvCheck = 0, csvReady = false;
    let manager=savedState?.categoryManager||{parentId:null,id:null,names:['',''],revision:taxonomy.revision,dirty:false};
    const getForm = () => find('[data-catalogue-form]');
    const bySku = sku => products.find(row => row.sku.toLowerCase() === sku.toLowerCase());
    if(savedState?.staleProducts?.has(draft.sku)&&!dirty&&draft.revision!==null){
      const full=bySku(draft.sku);
      if(full)draft=draftFrom(full,templates);
    }
    search.value = savedState?.search || '';
    collection.value = savedState?.collection || '';
    status.value = savedState?.status || '';
    promotion.value = savedState?.promotion || '';
    readinessFilter.value=savedState?.readiness||'';
    const categoryById=id=>taxonomy.categories.find(category=>category.id===id);

    function drawMoveDestination() {
      const parent=categoryById(move.categoryId);
      move.categoryId=parent?.id??null;
      if(!parent?.subcategories.some(child=>child.id===move.subcategoryId))move.subcategoryId=null;
      moveParent.innerHTML=option('',t('Choose a category','اختر فئة'),move.categoryId??'')+categoryOptions(taxonomy.categories,move.categoryId);
      moveChild.innerHTML=option('',t('No subcategory','بلا فئة فرعية'),move.subcategoryId??'')+categoryOptions(parent?.subcategories??[],move.subcategoryId);
      moveChild.disabled=!parent?.subcategories.length;
    }

    function drawMoveNotice() {
      const notice=move.notice,skuList=notice?.skus??[];
      let message='',error=false;
      if(notice?.kind==='moving')message=t('Moving products…','جارٍ نقل المنتجات…');
      else if(notice?.kind==='saved'){
        const path=notice.names.map(pair).join(' / ');
        message=t('Moved','تم نقل')+' '+numberText(notice.moved)+' · '+t('Already at destination','في الوجهة مسبقاً')+' '+numberText(notice.unchanged)+' · '+path;
      }else if(notice?.kind==='conflict'){
        error=true;
        message=move.needsLatest?t('Some selected products changed. Reload their latest details before moving them.','تغيّرت بعض المنتجات المحدّدة. حمّل أحدث بياناتها قبل نقلها.'):
          t('Some selected products changed. The list has been refreshed. Review the selection and choose Move again.','تغيّرت بعض المنتجات المحدّدة. حُدّثت القائمة. راجع التحديد ثم اضغط على نقل مجدداً.');
      }else if(notice?.kind==='error'){
        error=true;
        message=notice.code==='invalid_category'||notice.code==='invalid_subcategory'?t('Choose a valid destination category and subcategory.','اختر فئة وجهة صالحة وفئة فرعية تابعة لها.'):
          notice.status>=400&&notice.status<500?errorText({message:notice.code,status:notice.status}):
          t('The move could not be confirmed. Your selection and destination have been kept.','تعذّر تأكيد النقل. احتُفظ بالتحديد والوجهة.');
      }
      notify(find('[data-catalogue-move-status]'),message,error);
      const details=find('[data-catalogue-move-conflicts]');
      details.hidden=!skuList.length;
      if(skuList.length){
        details.querySelector('summary').textContent=t('Changed SKUs','رموز المنتجات التي تغيّرت')+' · '+numberText(skuList.length);
        details.querySelector('p').textContent=skuList.join(', ');
      }else details.open=false;
      const refreshNote=find('[data-catalogue-move-stale]');
      const refreshMessage=move.refreshFailed&&move.undoRefreshPending?t('The undo was recorded. Reload product details to see the latest catalogue.','سُجّل التراجع. أعد تحميل بيانات المنتجات لعرض أحدث نسخة من الكتالوج.'):
        move.refreshFailed&&staleProducts.size?t('The move was saved. The latest product details could not be loaded. Reload them to edit the affected SKUs.','تم حفظ النقل. تعذّر تحميل أحدث بيانات المنتجات. أعد تحميلها لتعديل الرموز المعنيّة.'):
        move.refreshFailed&&move.needsLatest?t('The latest product details could not be loaded. Try reloading them again.','تعذّر تحميل أحدث بيانات المنتجات. أعد محاولة التحميل.'):'';
      refreshNote.hidden=!refreshMessage;
      if(refreshNote.textContent!==refreshMessage)refreshNote.textContent=refreshMessage;
      find('[data-catalogue-move-refresh]').hidden=!move.needsLatest&&!staleProducts.size&&!move.undoRefreshPending;
    }

    const pageRows=()=>listedRows.slice(listPage*pageSize,(listPage+1)*pageSize);
    const dirtySelectedEditor=()=>draft.revision!==null&&move.selected.has(draft.sku)&&(dirty||photoPending||customEditor?.pending());

    function drawMoveAction() {
      const total=move.selected.size,blocked=!!dirtySelectedEditor();
      const guard=find('[data-catalogue-move-guard]'),exclude=find('[data-catalogue-move-exclude-editor]');
      const removeMissing=find('[data-catalogue-move-remove-missing]');
      const staleSelected=staleProducts.size&&Array.from(staleProducts).some(sku=>move.selected.has(sku));
      let advice='';
      if(blocked)advice=t('Save your edits to ','احفظ تعديلاتك على ')+draft.sku+t(' before moving it.',' قبل نقله.');
      else if(move.missing.length)advice=t('Some selected SKUs are no longer in the catalogue.','لم تعد بعض رموز المنتجات المحدّدة موجودة في الكتالوج.');
      else if(staleSelected)advice=t('Reload the saved product details before moving these SKUs again.','حمّل أحدث بيانات المنتجات المحفوظة قبل نقل هذه الرموز مرة أخرى.');
      if(guard.textContent!==advice)guard.textContent=advice;
      guard.hidden=!advice;
      exclude.hidden=!blocked;
      if(blocked)exclude.textContent=t('Remove from selection','استبعاد من التحديد')+' · '+draft.sku;
      removeMissing.hidden=!move.missing.length;
      if(move.missing.length)removeMissing.textContent=t('Remove missing SKUs','استبعاد الرموز غير الموجودة')+' · '+numberText(move.missing.length);
      const button=find('[data-catalogue-move]');
      button.textContent=lang==='ar'?'نقل المنتجات المحدّدة ('+numberText(total)+')':'Move '+numberText(total)+(total===1?' product':' products');
      button.disabled=busy||!total||!move.categoryId||blocked||!!move.missing.length||!!staleSelected||move.needsLatest;
      const target=find('[data-catalogue-move-target]');
      target.hidden=!total;target.disabled=busy;
      find('[data-catalogue-move-refresh]').disabled=busy;
    }

    function selectionControls() {
      const shown=pageRows(),pageCount=shown.filter(row=>move.selected.has(row.sku)).length;
      for(const [box,count,all] of [[selectPage,pageCount,shown.length],[selectFiltered,selectedInFilter,listedRows.length]]){
        box.checked=all>0&&count===all;box.indeterminate=count>0&&count<all;box.disabled=busy||!all;
      }
      for(const input of root.querySelectorAll('[data-catalogue-select-sku]')){
        input.checked=move.selected.has(input.dataset.catalogueSelectSku);input.disabled=busy;
      }
      find('[data-catalogue-page-size]').textContent='('+numberText(shown.length)+')';
      find('[data-catalogue-filtered-size]').textContent='('+numberText(listedRows.length)+')';
      const total=move.selected.size,summary=find('[data-catalogue-selection-count]');
      find('.cat-move').hidden=!total&&!move.notice&&!move.needsLatest;
      const label=t('Selected','المحدّد')+' '+numberText(total)+' · '+t('Outside these filters','خارج نتائج التصفية')+' '+numberText(total-selectedInFilter);
      if(summary.textContent!==label)summary.textContent=label;
      const clear=find('[data-catalogue-clear-selection]');clear.hidden=!total;clear.disabled=busy;
      drawMoveAction();
    }

    function selectionChanged() {
      if(!move.selected.size){move.needsLatest=false;move.missing=[];}
      if(!move.needsLatest)move.notice=null;
      drawMoveNotice();selectionControls();
    }

    function selectRows(rows,checked) {
      for(const item of rows){
        if(checked&&!move.selected.has(item.sku)){move.selected.set(item.sku,item.revision);selectedInFilter++;}
        else if(!checked&&move.selected.delete(item.sku))selectedInFilter--;
      }
      selectionChanged();
    }

    function reconcileSelection(rebase) {
      const absent=new Set(move.selected.keys());
      if(absent.size)for(const item of products){
        if(absent.delete(item.sku)&&rebase)move.selected.set(item.sku,item.revision);
      }
      move.missing=[...absent];
      if(rebase)move.needsLatest=false;
    }

    async function refreshMoveProducts() {
      let latest;
      try{
        latest=await request();
        if(!Array.isArray(latest.products))throw new Error('invalid_catalogue');
      }catch(error){
        move.refreshFailed=true;throw error;
      }
      if(!root.isConnected)return;
      move.refreshFailed=false;move.undoRefreshPending=false;historyPanel?.catalogueReloaded();
      products=latest.products;
      const current=draft.revision!==null?bySku(draft.sku):null;
      const refreshEditor=current&&!dirty&&!photoPending&&!customEditor?.pending()&&(staleProducts.has(current.sku)||current.revision!==draft.revision);
      staleProducts.clear();reconcileSelection(move.needsLatest);
      applyTaxonomy(latest.taxonomy);
      if(refreshEditor)selectProduct(current,false);else drawList();
      drawMoveNotice();
    }

    async function reloadMove() {
      if(busy)return;
      busy=true;locks();
      try{await refreshMoveProducts();}
      catch{if(root.isConnected)drawMoveNotice();}
      finally{busy=false;if(root.isConnected)locks();}
    }

    // History and bulk moves return only category fields. Keep form revisions tied to complete records.
    function applyCategoryPatches(rows) {
      const patches=new Map(rows.map(row=>[row.sku,row]));
      for(const item of products){
        const patch=patches.get(item.sku);
        if(patch){item.categoryId=patch.categoryId;item.subcategoryId=patch.subcategoryId;staleProducts.add(item.sku);}
      }
    }

    async function undoCatalogueMove(moveId,hasSku) {
      if(busy)throw new Error('catalogue_busy');
      busy=true;locks();
      try{
        if(draft.revision!==null&&(dirty||photoPending||customEditor?.pending())){
          let affected;
          try{affected=await hasSku(draft.sku);}
          catch{throw new Error('history_unavailable');}
          if(affected)throw Object.assign(new Error('dirty_editor'),{sku:draft.sku});
        }
        if(!root.isConnected)throw new Error('history_unavailable');
        const result=await request({action:'undoMove',moveId});
        if(result.moveId!==moveId||!Array.isArray(result.products)||!Number.isInteger(result.restored)||!Number.isFinite(result.undoneAt))throw new Error('invalid_undo_response');
        window.dispatchEvent(new Event('dukaan-catalogue-changed'));
        if(!root.isConnected)return result;
        applyCategoryPatches(result.products);move.notice=null;move.undoRefreshPending=true;
        const cleanDraftSku=draft.revision!==null&&!dirty&&!photoPending&&!customEditor?.pending()?draft.sku:null;
        try{await refreshMoveProducts();}
        catch{
          // A replay may return no patches. Affected open forms keep their original revision during recovery.
          if(cleanDraftSku&&result.alreadyUndone&&!result.products.length){
            try{if(await hasSku(cleanDraftSku))staleProducts.add(cleanDraftSku);}
            catch{staleProducts.add(cleanDraftSku);}
          }
          if(root.isConnected){drawList();drawMoveNotice();}
        }
        return {...result,refreshFailed:move.refreshFailed};
      }finally{
        busy=false;if(root.isConnected)locks();
      }
    }

    async function moveProducts() {
      drawMoveAction();
      if(find('[data-catalogue-move]').disabled)return;
      const parent=categoryById(move.categoryId),child=parent?.subcategories.find(row=>row.id===move.subcategoryId);
      if(!parent||move.subcategoryId&&!child)return;
      const items=Array.from(move.selected,([sku,expectedRevision])=>({sku,expectedRevision}));
      busy=true;move.notice={kind:'moving'};locks();drawMoveNotice();
      try{
        const result=await request({action:'moveProducts',items,categoryId:parent.id,subcategoryId:child?.id??null});
        if(!Array.isArray(result.products)||result.products.length!==items.length||!Number.isInteger(result.moved)||!Number.isInteger(result.unchanged))throw new Error('invalid_bulk_response');
        window.dispatchEvent(new Event('dukaan-catalogue-changed'));
        if(!root.isConnected)return;
        applyCategoryPatches(result.products);
        if(result.moveId)historyPanel?.newMove();
        move.selected.clear();move.missing=[];move.needsLatest=false;
        move.notice={kind:'saved',moved:result.moved,unchanged:result.unchanged,names:[parent.name,...(child?[child.name]:[])]};
        drawList();drawMoveNotice();
        try{await refreshMoveProducts();}
        catch{if(root.isConnected)drawMoveNotice();}
      }catch(error){
        if(!root.isConnected)return;
        if(error.message==='bulk_conflict'){
          move.needsLatest=true;move.notice={kind:'conflict',skus:error.skus??[]};drawMoveNotice();
          try{await refreshMoveProducts();}
          catch{if(root.isConnected)drawMoveNotice();}
        }else{
          move.notice={kind:'error',code:error.message,status:error.status};drawMoveNotice();
        }
      }finally{
        busy=false;
        if(root.isConnected){locks();find('[data-catalogue-move-status]').focus({preventScroll:true});}
      }
    }

    function drawCategoryFilters(parentId=categoryFilter.value,childId=subcategoryFilter.value) {
      categoryFilter.innerHTML=option('',t('All categories','كل الفئات'),parentId)+option(noCategoryFilter,t('Uncategorised','بلا فئة'),parentId)+categoryOptions(taxonomy.categories,parentId);
      const parent=categoryById(categoryFilter.value);
      subcategoryFilter.innerHTML=option('',t('All subcategories','كل الفئات الفرعية'),childId)+(parent?
        option(noCategoryFilter,t('No subcategory','بلا فئة فرعية'),childId)+categoryOptions(parent.subcategories,childId):'');
      subcategoryFilter.disabled=!parent;
    }

    function drawAssignment() {
      const form=getForm();
      if(!form)return;
      const parent=categoryById(draft.categoryId);
      draft.categoryId=parent?.id??null;
      if(!parent?.subcategories.some(child=>child.id===draft.subcategoryId))draft.subcategoryId=null;
      const parentInput=form.elements.categoryId,childInput=form.elements.subcategoryId;
      parentInput.innerHTML=option('',t('Uncategorised','بلا فئة'),draft.categoryId??'')+categoryOptions(taxonomy.categories,draft.categoryId);
      childInput.innerHTML=option('',t('No subcategory','بلا فئة فرعية'),draft.subcategoryId??'')+categoryOptions(parent?.subcategories??[],draft.subcategoryId);
      childInput.disabled=!parent?.subcategories.length;
    }

    function selectAssignment(input) {
      draft.categoryFromTemplate=false;
      if(input.name==='categoryId'){
        if(draft.categoryId!==(input.value||null))draft.subcategoryId=null;
        draft.categoryId=input.value||null;
      }else draft.subcategoryId=input.value||null;
      input.removeAttribute('aria-invalid');
      drawAssignment();
      dirty=true;
    }

    function drawCategoryManager() {
      const parent=categoryById(manager.parentId),siblings=manager.parentId?parent?.subcategories??[]:taxonomy.categories;
      const selected=siblings.find(entry=>entry.id===manager.id);
      const child=!!manager.parentId;
      const newLabel=child?t('New subcategory','فئة فرعية جديدة'):t('New category','فئة جديدة');
      managerParent.innerHTML=option('',t('None (top-level category)','بلا فئة رئيسية (فئة مستقلة)'),manager.parentId??'')+categoryOptions(taxonomy.categories,manager.parentId);
      find('[data-catalogue-category-target-label]').textContent=fieldTitle(child?'subcategoryId':'categoryId');
      managerTarget.innerHTML=option('',newLabel,manager.id??'')+categoryOptions(siblings,manager.id);
      if(!manager.dirty){
        manager.names=[...(selected?.name??['',''])];
        manager.revision=taxonomy.revision;
      }
      managerNames.forEach((input,i)=>{input.value=manager.names[i];input.removeAttribute('aria-invalid');});
      find('[data-catalogue-category-save]').textContent=manager.id?t('Save names','حفظ الاسمين'):
        child?t('Create subcategory','إنشاء فئة فرعية'):t('Create category','إنشاء فئة');
      const ids={category_id:parent?.id??(!child?selected?.id:null),subcategory_id:child?selected?.id:null};
      find('[data-catalogue-category-ids]').innerHTML=Object.entries(ids).filter(([,id])=>id).map(([key,id])=>`<div>
        <label class="cat-field">${fieldTitle(key)}<input readonly dir="ltr" data-catalogue-category-id="${key}" value="${html(id)}"></label>
        <button type="button" class="cat-text-link" data-catalogue-category-copy="${key}" aria-label="${html(t('Copy ','نسخ ')+fieldTitle(key))}">${t('Copy','نسخ')}</button></div>`).join('');
    }

    function pickManagerEntry(parentId,id) {
      manager={parentId:parentId||null,id:id||null,names:['',''],revision:taxonomy.revision,dirty:false};
      drawCategoryManager();
      notify(managerMessage,'');
    }

    function captureManagerNames() {
      const names=managerNames.map(input=>input.value);
      if(names.some((value,i)=>value!==manager.names[i])){
        manager.names=names;
        manager.dirty=true;
      }
    }

    function applyTaxonomy(next) {
      if(!Array.isArray(next?.categories)||!Number.isInteger(next.revision)||next.revision<taxonomy.revision)return;
      taxonomy=next;
      historyPanel?.categoriesChanged();
      drawCategoryFilters();
      drawMoveDestination();
      drawAssignment();
      drawCategoryManager();
      drawList();
    }

    async function saveCategory() {
      if(busy)return;
      captureManagerNames();
      const names=manager.names.map(name=>name.trim());
      const invalid=names.findIndex(name=>!name||name.length>80);
      if(invalid!==-1){
        managerNames[invalid].setAttribute('aria-invalid','true');managerNames[invalid].focus();
        notify(managerMessage,t('Enter both names, up to 80 characters each.','أدخل الاسمين، بحدّ أقصى ٨٠ حرفاً لكل اسم.'),true);return;
      }
      busy=true;locks();
      notify(managerMessage,t('Saving names…','جارٍ حفظ الاسمين…'));
      try{
        const result=await request({action:'saveCategory',...(manager.id?{id:manager.id}:{}),parentId:manager.parentId,name:names,expectedRevision:manager.revision});
        window.dispatchEvent(new Event('dukaan-catalogue-changed'));
        if(!root.isConnected)return;
        manager={...manager,id:result.id,dirty:false};
        applyTaxonomy(result.taxonomy);
        notify(managerMessage,t('Names saved.','تم حفظ الاسمين.'));
      }catch(error){
        if(!root.isConnected)return;
        if(error.message==='taxonomy_conflict'){
          try{
            const latest=await request();
            if(!root.isConnected)return;
            applyTaxonomy(latest.taxonomy);
            manager.revision=taxonomy.revision;
          }catch{
            if(root.isConnected)notify(managerMessage,t('Your names are kept. The category list could not be refreshed. Try saving again.','احتفظنا بالاسمين. تعذّر تحديث قائمة الفئات. حاول الحفظ مرة أخرى.'),true);
            return;
          }
        }
        const message=error.message==='invalid_field'&&error.field==='name'?t('Enter both names, up to 80 characters each.','أدخل الاسمين، بحدّ أقصى ٨٠ حرفاً لكل اسم.'):
          errorText({message:error.message,status:error.status});
        notify(managerMessage,message,true);
      }finally{
        busy=false;
        if(root.isConnected)locks();
      }
    }

    async function copyCategoryId(key) {
      if(!['category_id','subcategory_id'].includes(key))return;
      const input=find('[data-catalogue-category-id="'+key+'"]');
      if(!input)return;
      try{
        await navigator.clipboard.writeText(input.value);
        if(input.isConnected)notify(managerMessage,t('ID copied.','تم نسخ المعرّف.'));
      }catch{
        if(!input.isConnected)return;
        input.focus();input.select();
        notify(managerMessage,t('ID selected. Use your device’s Copy command.','المعرّف محدّد. استخدم أمر النسخ في جهازك.'));
      }
    }

    function releasePhoto() {
      for (const url of photoUrls.values()) URL.revokeObjectURL(url);
      photoUrls.clear();
    }

    function readFields() {
      cataloguePrintAdmin.read(getForm(),draft);
      const f = getForm().elements;
      const categoryId=f.categoryId.value||null;
      const child=f.subcategoryId.value;
      const subcategoryId=categoryId===draft.categoryId&&categoryById(categoryId)?.subcategories.some(record=>record.id===child)?child:null;
      if(categoryId!==draft.categoryId||subcategoryId!==draft.subcategoryId){
        draft.categoryFromTemplate=false;draft.categoryId=categoryId;draft.subcategoryId=subcategoryId;
      }
      Object.assign(draft, {sku:f.sku.value.trim(), name:[f.name_en.value,f.name_ar.value],
        description:[f.description_en.value,f.description_ar.value], unit:f.unit.value, setup:f.setup.value,
        salePrice:f.salePrice.value,salePercent:f.salePercent.value,active:f.active.checked, featured:f.featured.checked});
      if (!f.clearance.disabled) draft.clearance=f.clearance.checked;
      for(const input of getForm().querySelectorAll('[data-necklace-rate]')) (draft.feeInputs??={})[input.name.slice(4)]=input.value;
    }

    previousMount = {root, snapshot:() => {
      readFields();
      captureManagerNames();
      return {draft, dirty, editing:!editor.hidden,toolsOpen:!find('#cat-tools').hidden,filtersOpen:!find('#cat-more-filters').hidden,listPage, exportBatch, search:search.value, collection:collection.value, status:status.value,promotion:promotion.value,readiness:readinessFilter.value,
        move,staleProducts,moveHistory:historyPanel?.snapshot(),
        categoryFilter:categoryFilter.value,subcategoryFilter:subcategoryFilter.value,categoryManager:manager,categoryOpen:!categoryPanel.hidden,
        bulkOpen:!bulkPanel.hidden, csvFile};
    }, release:()=>{customEditor?.();historyPanel?.release();releasePhoto();}};

    function matchingProducts() {
      const needle = shopSearchText(search.value);
      return products.filter(item => (!collection.value || ServiceQuotes.catalogueCollections(item).includes(collection.value))
        && (!status.value || (status.value==='visible'?item.active:visibility(item)===status.value))
        && (!readinessFilter.value || (readinessFilter.value==='attention'?DukaanOperations.readiness(item).length:DukaanOperations.readiness(item).includes(readinessFilter.value)))
        && (!categoryFilter.value || (categoryFilter.value===noCategoryFilter?!item.categoryId:item.categoryId===categoryFilter.value))
        && (!subcategoryFilter.value || (subcategoryFilter.value===noCategoryFilter?!item.subcategoryId:item.subcategoryId===subcategoryFilter.value))
        && (!promotion.value || (['newUntil','trendingUntil'].includes(promotion.value)?ServiceQuotes.productPromotion(item,promotion.value):promotion.value==='regular' ? !onSale(item) : onSale(item) && (promotion.value!=='clearance' || item.clearance)))
        && (!needle || [item.sku,...item.name].some(value=>shopSearchText(value).includes(needle))));
    }

    function exportControls(rows) {
      const batches = Math.ceil(rows.length / exportLimit);
      exportBatch = Math.min(exportBatch,Math.max(0,batches - 1));
      const batch = find('[data-catalogue-export-batch]');
      find('[data-catalogue-export-range]').hidden = batches < 2;
      batch.innerHTML = Array.from({length:batches}, (_,i) => {
        const first = i * exportLimit + 1, last = Math.min(rows.length,first + exportLimit - 1);
        return option(String(i),numberText(first) + '–' + numberText(last),String(exportBatch));
      }).join('');
      batch.disabled = busy || exportPending;
      find('[data-catalogue-export]').disabled = busy || exportPending || !rows.length;
    }

    const switches=find('[data-shop-switches]'), picker=find('[data-pick-product]');
    const availabilityStatus=find('[data-availability-status]');
    let savingAvailability=false;
    function availabilitySwitch(scope,key,label,enabled) {
      return `<label class="cat-availability-toggle">
        <input type="checkbox" role="switch" data-scope="${scope}" data-switch-key="${html(key)}" ${enabled?'checked':''} ${savingAvailability?'disabled':''}>
        <span>${html(label)}</span></label>`;
    }
    function drawItemSwitch() {
      const item=products.find(product=>product.sku===picker.value);
      const allowed=item&&!availability.paused.includes(item.sku.toLowerCase());
      find('[data-item-switch]').innerHTML=item?availabilitySwitch('product',item.sku,
        allowed?t('Enabled for open collections','مفعّل في المجموعات المفتوحة'):t('Paused everywhere','متوقف في كل المجموعات'),allowed):'';
    }
    function drawAvailability() {
      if(!availability)return;
      const keys=Object.keys(ServiceQuotes.shopGroups);
      const count=products.filter(p=>ServiceQuotes.shopProductOpen(p,availability)).length;
      find('[data-open-count]').textContent=t(
        `${availability.enabled.length} of ${keys.length} collections open · ${count} items available`,
        `${numberText(availability.enabled.length)} من ${numberText(keys.length)} مجموعات مفتوحة · ${numberText(count)} منتج متاح`);
      switches.innerHTML=keys.map(key=>availabilitySwitch('collection',key,groupName(key),availability.enabled.includes(key))).join('');
      const selected=picker.value;
      picker.innerHTML=products.filter(p=>p.active).sort((a,b)=>pair(a.name).localeCompare(pair(b.name),lang))
        .map(p=>`<option value="${html(p.sku)}" ${p.sku===selected?'selected':''}>${html(pair(p.name))} · ${html(p.sku)}${availability.paused.includes(p.sku.toLowerCase())?' · '+t('Paused','متوقف'):''}</option>`).join('');
      drawItemSwitch();
    }
    picker.addEventListener('change',drawItemSwitch);
    find('.cat-availability').addEventListener('change',async event=>{
      const input=event.target;
      if(!input.matches('input[data-switch-key]')||savingAvailability)return;
      const {scope,switchKey:key}=input.dataset;
      savingAvailability=true;
      find('.cat-availability').querySelectorAll('input,select').forEach(el=>el.disabled=true);
      availabilityStatus.textContent=t('Saving…','جارٍ الحفظ…');
      try{
        const result=await request({action:'availability',scope,key,enabled:input.checked,expectedRevision:availability.revision});
        availability=result.availability;
        window.dispatchEvent(new Event('dukaan-catalogue-changed'));
        availabilityStatus.textContent=t('Saved. The shop is updated.','تم الحفظ وتحديث المتجر.');
      }catch(error){
        availabilityStatus.textContent=t('Could not save. Check the switch and try again.','تعذّر الحفظ. راجع المفتاح وحاول مجددًا.');
        try{
          availability=(await request()).availability;
          if(error.status===409)availabilityStatus.textContent=t('Another change was saved first. Review the latest settings and try again.','حُفظ تعديل آخر قبلك. راجع الإعدادات الحالية وحاول مجددًا.');
        }catch{}
      }finally{
        savingAvailability=false;
        picker.disabled=false;
        if(root.isConnected){
          drawList();
          [...root.querySelectorAll('[data-switch-key]')].find(el=>el.dataset.scope===scope&&el.dataset.switchKey===key)?.focus({preventScroll:true});
        }
      }
    });

    function drawList() {
      drawAvailability();
      const quick=find('[data-catalogue-readiness-summary]');
      const modes=[['',t('All','الكل')],['open',t('Available','متاح')],['soon',t('Coming soon','قريبًا')],['hidden',t('Hidden','مخفي')],['review',t('Review','مراجعة')]];
      if(!quick.childElementCount)quick.innerHTML=modes.map(([key,label])=>`<button type="button" data-cat-quick="${key}">${label} <span></span></button>`).join('');
      const totals={'':products.length,open:0,soon:0,hidden:0,review:0};
      for(const item of products){
        totals[visibility(item)]++;
        if(DukaanOperations.readiness(item).length)totals.review++;
      }
      const active=readinessFilter.value==='attention'&&!status.value?'review':readinessFilter.value?null:status.value;
      for(const button of quick.children){
        const key=button.dataset.catQuick;
        button.setAttribute('aria-pressed',String(active===key));
        button.querySelector('span').textContent=numberText(totals[key]);
      }
      const extra=[collection,promotion,categoryFilter,subcategoryFilter].filter(f=>f.value).length+
        (active===null||active==='visible'?Number(!!status.value)+Number(!!readinessFilter.value):0);
      find('[data-cat-filter-count]').textContent=extra?' ('+numberText(extra)+')':'';
      const rows = matchingProducts();
      // Keep the shop-facing selection first without reordering the stored catalogue.
      const priority={open:0,soon:1,hidden:2};
      rows.sort((a,b)=>priority[visibility(a)]-priority[visibility(b)]);
      listedRows=rows;
      selectedInFilter=move.selected.size?rows.reduce((sum,row)=>sum+Number(move.selected.has(row.sku)),0):0;
      find('[data-catalogue-clear-filters]').hidden=![search.value,collection.value,status.value,promotion.value,readinessFilter.value,categoryFilter.value,subcategoryFilter.value].some(Boolean);
      exportControls(rows);
      const pages = Math.max(1,Math.ceil(rows.length / pageSize));
      listPage = Math.max(0, Math.min(pages - 1,listPage));
      const start = rows.length ? listPage * pageSize + 1 : 0;
      const end = Math.min(rows.length, (listPage + 1) * pageSize);
      const range = start === end ? numberText(start) : numberText(start) + '–' + numberText(end);
      find('[data-catalogue-count]').textContent = t('Showing ','عرض ') + range + t(' of ',' من أصل ') + numberText(rows.length);
      find('[data-catalogue-list]').innerHTML = rows.length ? rows.slice(listPage*pageSize,(listPage+1)*pageSize).map(item => {
        const src = imageUrl(item.image);
        const discounted=onSale(item);
        const category=categoryById(item.categoryId),child=category?.subcategories.find(record=>record.id===item.subcategoryId);
        const path=[category,child].filter(Boolean).map(record=>pair(record.name)).join(' / ');
        return `<div class="cat-selectable-row"><label class="cat-row-check">
          <input type="checkbox" data-catalogue-select-sku="${html(item.sku)}" aria-label="${html(t('Select ','تحديد ')+pair(item.name)+' · '+item.sku)}"></label>
          <button type="button" class="cat-item" data-catalogue-row="${html(item.sku)}"
          ${draft.revision !== null && draft.sku === item.sku?'aria-current="true"':''}>
          ${src?`<img src="${html(src)}" alt="" loading="lazy" width="54" height="54">`:'<span class="cat-item-no-image"></span>'}
          <span class="cat-item-text"><strong dir="auto">${html(pair(item.name))}</strong><span><bdi>${html(item.sku)}</bdi></span>
          ${DukaanOperations.readiness(item).map(key=>`<span class="ops-tag">${html(pair(DukaanOperations.readinessLabels[key]))}</span>`).join('')}</span>
          <span class="cat-path" dir="auto">${html(path||groupName(item.group)||'')}</span>
          <span class="cat-item-prices">
            ${discounted?`<del><bdi>${html(money(Math.round(item.unit*100)))}</bdi></del>`:''}
            <bdi>${html(money(Math.round((discounted?item.salePrice:item.unit)*100)))}</bdi>
            ${item.printDetails?.quoteOnly?`<small>${t('By quote','حسب الطلب')}</small>`:''}
          </span>
          <span class="cat-item-states"><span class="cat-state ${ServiceQuotes.shopProductOpen(item,availability)?'visible':''}">${!item.active?t('Hidden','مخفي'):ServiceQuotes.shopProductOpen(item,availability)?t('Available','متاح'):t('Coming soon','قريبًا')}</span>
            ${discounted?`<span class="cat-promo-badge ${item.clearance?'is-clearance':''}">${item.clearance?t('Clearance','تصفية'):t('On sale','عليه خصم')}</span>`:''}
            ${item.featured?`<span class="cat-featured">${t('Featured','مميّز')}</span>`:''}</span>
          <span class="cat-edit-arrow" aria-hidden="true">›</span>
        </button></div>`;
      }).join('') : `<p class="cat-empty">${t('No products match these filters.','لا توجد منتجات تطابق عوامل التصفية.')}</p>`;
      find('[data-catalogue-pager]').innerHTML = pages > 1 ?
        `<button type="button" class="cat-page-button" data-catalogue-step="-1" ${listPage===0?'disabled':''}>${t('Previous','السابق')}</button>
        <span>${numberText(listPage+1)} / ${numberText(pages)}</span>
        <button type="button" class="cat-page-button" data-catalogue-step="1" ${listPage===pages-1?'disabled':''}>${t('Next','التالي')}</button>` : '';
      selectionControls();
    }

    function photoSrc(entry) {
      if (!(entry instanceof File)) return imageUrl(entry === 'template' ? templateFor().image : entry);
      if (!photoUrls.has(entry)) photoUrls.set(entry, URL.createObjectURL(entry));
      return photoUrls.get(entry);
    }

    function drawPhoto() {
      for (const [file,url] of photoUrls) {
        if (!draft.gallery.includes(file)) {
          URL.revokeObjectURL(url);
          photoUrls.delete(file);
        }
      }
      const cover = draft.gallery[0];
      const src = photoSrc(cover);
      const image = find('[data-catalogue-photo-preview]');
      if (src) image.src = src;
      else image.removeAttribute('src');
      image.hidden = !src;
      find('[data-catalogue-photo-name]').textContent = cover instanceof File ? cover.name : '';
      find('[data-catalogue-reset-photo]').hidden = cover === 'template';
      find('[data-catalogue-gallery]').innerHTML = draft.gallery.map((entry, index) => {
        const label = index === 0 ? t('Cover photo','صورة الغلاف') : t('Photo ','الصورة ') + numberText(index + 1);
        const button = (action, text, disabled = false) => `<button type="button"
          data-catalogue-gallery-${action}="${index}" aria-label="${html(text + ' · ' + label)}" ${disabled?'disabled':''}>${html(text)}</button>`;
        return `<li data-catalogue-gallery-item="${index}" tabindex="-1">
          <img src="${html(photoSrc(entry))}" alt="" width="120" height="90">
          <strong>${html(label)}</strong>${entry instanceof File?`<bdi class="cat-gallery-name">${html(entry.name)}</bdi>`:''}
          <div class="cat-photo-actions">
            ${index?button('cover',t('Make cover','تعيين كغلاف')):''}
            ${draft.gallery.length > 1 ? button('earlier',t('Earlier','تقديم'),index === 0) + button('later',t('Later','تأخير'),index === draft.gallery.length - 1) : ''}
            ${button('remove',t('Remove','إزالة'),draft.gallery.length === 1 && entry === 'template')}
          </div></li>`;
      }).join('');
      getForm().elements.galleryPhotos.disabled = draft.gallery.length >= galleryLimit;
      find('#cat-gallery-count').textContent = numberText(draft.gallery.length) + t(' of 4 photos',' من ٤ صور');
    }

    function changeGallery(button) {
      const card = button.closest('[data-catalogue-gallery-item]');
      const index = Number(card.dataset.catalogueGalleryItem);
      const action = ['cover','earlier','later','remove'].find(key => button.hasAttribute('data-catalogue-gallery-' + key));
      if (!action || photoPending || busy) return;
      const gallery = draft.gallery;
      let next;
      if (action === 'remove') {
        gallery.splice(index,1);
        if (!gallery.length) gallery.push('template');
        next = Math.min(index,gallery.length - 1);
      } else {
        next = action === 'cover' ? 0 : index + (action === 'earlier' ? -1 : 1);
        if (next < 0 || next >= gallery.length) return;
        gallery.splice(next,0,gallery.splice(index,1)[0]);
      }
      dirty = true;
      drawPhoto();
      const target = find(`[data-catalogue-gallery-item="${next}"]`);
      const focus = target.querySelector(`[data-catalogue-gallery-${action}]:not(:disabled)`) || target;
      focus.focus();
      const message = action === 'remove' ? t('Photo removed.','تمت إزالة الصورة.') :
        next === 0 ? t('Cover photo updated.','تم تحديث صورة الغلاف.') :
        t('Photo moved to position ','نُقلت الصورة إلى الموضع ') + numberText(next + 1);
      find('[data-catalogue-gallery-status]').textContent = message;
    }

    function useTemplateCover() {
      const index = draft.gallery.indexOf('template');
      if (index > 0) draft.gallery.splice(index,1);
      else draft.gallery.shift();
      draft.gallery.unshift('template');
      dirty = true;
      drawPhoto();
      find('[data-catalogue-gallery-item="0"]').focus();
      find('[data-catalogue-gallery-status]').textContent = t('Cover photo updated.','تم تحديث صورة الغلاف.');
    }

    function locks() {
      const form = getForm();
      historyPanel?.sync(busy);
      const staleEditor=draft.revision!==null&&staleProducts.has(draft.sku);
      form.querySelector('.cat-form-controls').disabled = busy||staleEditor;
      find('[data-catalogue-stale-editor]').hidden=!staleEditor;
      find('[data-catalogue-refresh-editor]').disabled=busy;
      find('[data-catalogue-gallery-controls]').disabled = photoPending;
      find('[data-catalogue-save]').disabled = busy || photoPending || staleEditor;
      find('[data-catalogue-new]').disabled = busy;
      find('[data-catalogue-import]').disabled = busy;
      find('[data-catalogue-categories]').disabled=busy;
      categoryForm.querySelector('fieldset').disabled=busy;
      find('[data-catalogue-csv]').disabled = busy;
      confirmImport.disabled = busy || !csvReady;
      checkImport.disabled = busy;
      const language = root.closest('.cat-page')?.querySelector('#language');
      if (language) language.disabled = busy || photoPending || exportPending || historyExportPending;
      exportControls(listedRows);
      selectionControls();
      form.setAttribute('aria-busy',String(busy || photoPending));
    }

    function drawOffer() {
      const f=getForm().elements;
      const offer=draftOffer(draft),valid=offer.sale!=null;
      if (draft.saleBasis==='percent') {
        draft.salePrice=f.salePrice.value=valid?String(offer.sale/100):'';
      } else {
        const bps=valid?Math.round(offer.saving*10000/offer.regular):0;
        // Only fill the companion field when its two-decimal rate reproduces the exact QAR price.
        const equivalent=valid&&bps>0&&saleFromRate(offer.regular,bps)===offer.sale;
        draft.salePercent=f.salePercent.value=equivalent?String(bps/100):'';
      }
      f.clearance.disabled=!valid;
      f.clearance.checked=valid&&!!draft.clearance;
      find('[data-catalogue-remove-discount]').hidden=!(f.salePrice.value.trim()||f.salePercent.value.trim()||draft.clearance);
      const summary=find('[data-catalogue-offer-summary]');
      const signature=JSON.stringify([offer.regular,offer.sale,offer.error]);
      if (summary.dataset.signature===signature) return;
      summary.dataset.signature=signature;
      summary.hidden=!valid&&!offer.error;
      summary.classList.toggle('cat-offer-warning',!!offer.error);
      if (!valid) {summary.textContent=offer.error||'';return;}
      summary.innerHTML=`<dl><div><dt>${fieldTitle('unit')}</dt><dd><del><bdi>${html(money(offer.regular))}</bdi></del></dd></div>
        <div><dt>${fieldTitle('salePrice')}</dt><dd><bdi>${html(money(offer.sale))}</bdi></dd></div>
        <div><dt>${t('Saving per item','التوفير لكل قطعة')}</dt><dd><bdi>${html(money(offer.saving))}</bdi></dd></div></dl>`;
    }

    function editField(input) {
      if (input.name==='salePrice'||input.name==='salePercent') draft.saleBasis=input.name==='salePercent'?'percent':'price';
      input.removeAttribute('aria-invalid');
      readFields();
      if (['unit','salePrice','salePercent'].includes(input.name)) {
        const f=getForm().elements;
        f.salePrice.removeAttribute('aria-invalid');f.salePercent.removeAttribute('aria-invalid');
        drawOffer();
      }
      dirty=true;
    }

    function removeDiscount() {
      const f=getForm().elements;
      f.salePrice.value=f.salePercent.value='';
      f.clearance.checked=draft.clearance=false;
      editField(f.salePrice);
      notify(find('[data-catalogue-form-status]'),t('Save the product to apply its regular price.','احفظ المنتج لتطبيق سعره الأصلي.'));
      f.salePrice.focus();
    }

    function bindOptions() {
      customEditor?.();
      const target=find('[data-necklace-options-editor]');
      customEditor=target?mountNecklaceAdmin(target,draft,{locale:lang,onChange:()=>{
        dirty=true;
        for(const field of getForm().querySelectorAll('[data-necklace-rate="chainStyle"]')){
          const amount=draft.feeInputs?.['chainStyle-'+field.dataset.rateCode];
          if(amount!==undefined)field.value=amount;
        }
      }}):null;
    }

    function drawEditor(focus = false) {
      editor.innerHTML = editorMarkup(draft,templates);
      drawAssignment();
      bindOptions();
      drawOffer();
      drawPhoto();
      locks();
      if (focus) showEditor(true,true);
    }

    function selectProduct(product, focus = true) {
      photoCheck++;
      photoPending = false;
      dirty = false;
      draft = product ? draftFrom(product,templates) : emptyDraft(templates[0]);
      drawEditor(focus);
      drawList();
    }

    function canLeaveDraft() {
      return !busy && (!(dirty || photoPending || customEditor?.pending()) || window.confirm(t('Discard your unsaved product changes?', 'هل تريد تجاهل التعديلات غير المحفوظة على المنتج؟')));
    }

    function invalid(field, message) {
      const control = getForm().elements.namedItem(field);
      if (control) {
        const group=control.closest('details.cat-fold');
        if(group)group.open=true;
        control.setAttribute('aria-invalid','true');
        control.focus();
      }
      notify(find('[data-catalogue-form-status]'), message, true);
      return false;
    }

    function validDraft() {
      const f = getForm().elements;
      if (!skuPattern.test(draft.sku)) return invalid('sku',skuHelp());
      const fields = ['name_en','name_ar','description_en','description_ar'];
      for (const key of fields) {
        if (!f[key].value.trim()) return invalid(key, t('Enter the ', 'يرجى إدخال ') + fieldTitle(key) + '.');
      }
      for (const key of ['unit','setup']) {
        if (!Number.isFinite(decimal(draft[key]))) return invalid(key,fieldTitle(key) + ' — ' + priceHelp());
      }
      for(const input of getForm().querySelectorAll('[data-necklace-rate]')) {
        if(!Number.isFinite(decimal(input.value)))return invalid(input.name,priceHelp());
      }
      const offer=draftOffer(draft);
      if (offer.error) return invalid(offer.field,offer.error);
      return true;
    }

    async function validatePhoto(file) {
      const allowed = /\.(?:png|jpe?g|webp)$/i.test(file.name) && (!file.type || ['image/png','image/jpeg','image/webp'].includes(file.type));
      if (!allowed || !file.size || file.size > maxImageBytes) throw new Error('invalid_photo');
      const url = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 20000000) throw new Error('invalid_photo');
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    async function selectPhotos(input) {
      const files = Array.from(input.files);
      if (!files.length || busy || photoPending) return;
      const replace = input.name === 'image';
      input.value = '';
      if (!replace && draft.gallery.length + files.length > galleryLimit) {
        invalid(input.name,galleryHelp());
        return;
      }
      const check = ++photoCheck;
      photoPending = true;
      locks();
      try {
        for (const file of files) {
          await validatePhoto(file);
          if (check !== photoCheck || !root.isConnected) return;
        }
        if (replace) draft.gallery[0] = files[0];
        else draft.gallery.push(...files);
        dirty = true;
        input.removeAttribute('aria-invalid');
        notify(find('[data-catalogue-form-status]'),'');
        drawPhoto();
        find('[data-catalogue-gallery-status]').textContent = replace ?
          t('Cover photo updated.','تم تحديث صورة الغلاف.') : t('Photos added.','أُضيفت الصور.');
      } catch {
        if (check !== photoCheck || !root.isConnected) return;
        invalid(input.name,imageHelp());
      } finally {
        if (check === photoCheck && root.isConnected) {
          photoPending = false;
          locks();
        }
      }
    }

    function editTemplate(control) {
      const old = templateFor();
      const f = getForm().elements;
      if (control.name === 'collection') {
        const options = templates.filter(item=>item.group === control.value);
        f.template.innerHTML = options.map(item=>option(item.sku,pair(item.name),options[0].sku)).join('');
      }
      draft.template = f.template.value;
      find('[data-cat-options]').hidden=draft.template!=='catalogue-print';
      find('[data-catalogue-print-options]').innerHTML=cataloguePrintAdmin.markup(draft);
      find('[data-catalogue-necklace-prices]').innerHTML=necklacePrices(draft);
      bindOptions();
      find('[data-catalogue-template-code]').textContent = draft.template;
      const next = templateFor();
      if (draft.revision === null) {
        if(draft.categoryFromTemplate){
          draft.categoryId=next.categoryId??null;draft.subcategoryId=next.subcategoryId??null;
          drawAssignment();
        }
        for (const key of ['unit','setup']) {
          if (decimal(f[key].value) === old[key]) f[key].value = draft[key] = String(next[key]);
        }
      }
      dirty = true;
      drawOffer();
      drawPhoto();
    }

    async function saveProduct() {
      if (busy || photoPending || draft.revision!==null&&staleProducts.has(draft.sku) || (customEditor && !customEditor.beforeSave())) return;
      readFields();
      if (!validDraft()) return;
      const {sale}=draftOffer(draft);
      const product = {sku:draft.sku, template:draft.template, name:draft.name.map(s=>s.trim()),
        merchandising:draft.merchandising,
        categoryId:draft.categoryId,subcategoryId:draft.subcategoryId,
        description:draft.description.map(s=>s.trim()), unit:decimal(draft.unit), setup:decimal(draft.setup),
        salePrice:sale==null?null:sale/100,clearance:sale!=null&&draft.clearance===true,active:draft.active, featured:draft.featured};
      if(draft.template==='catalogue-print'){
        product.printDetails=cataloguePrintAdmin.value(draft);
        if(!product.printDetails)return invalid('print-materials',t('Check each option line, the extra QAR price and the standard dimensions. The first option must have zero extra cost and the first size must be 100%.','راجع أسطر الخيارات والسعر الإضافي والأبعاد القياسية. يجب أن تكون تكلفة الخيار الأول صفراً والمقاس الأول 100%.'));
      }
      if(draft.template==='name-necklace') {
        product.chainMediaVersion=1;
        product.chainCombinationVersion=1;
        product.chainStockVersion=1;
        product.chainAlertVersion=1;
        const levels=chainStockLevels(draft.necklaceOptions);
        product.chainStockEdits=chainStockEdits(draft,levels);
        product.chainThresholdEdits=chainThresholdEdits(draft,levels);
        product.necklaceOptions=draft.necklaceOptions??{};
        product.necklaceRatesMinor={};
        for(const input of getForm().querySelectorAll('[data-necklace-rate]')) {
          const minor=Math.round(decimal(input.value)*100);
          if(minor)(product.necklaceRatesMinor[input.dataset.necklaceRate]??={})[input.dataset.rateCode]=minor;
        }
        for(const [group,options] of Object.entries(product.necklaceOptions)) {
          for(const code of Object.keys(options)) {
            const raw=draft.feeInputs?.[group+'-'+code]??String((draft.necklaceRatesMinor?.[group]?.[code]??0)/100);
            const minor=Math.round(decimal(raw)*100);
            if(!Number.isSafeInteger(minor))return invalid('necklaceOptions',priceHelp());
            if(minor)(product.necklaceRatesMinor[group]??={})[code]=minor;
          }
        }
      }
      const uploads = [];
      const gallery = draft.gallery.map(entry => {
        if (!(entry instanceof File)) return entry;
        uploads.push(entry);
        return {upload:uploads.length - 1};
      });
      const payload = {action:'save', product, expectedRevision:draft.revision, gallery};
      let body = payload;
      if (uploads.length) {
        body = new FormData();
        body.set('payload',JSON.stringify(payload));
        for (const file of uploads) body.append('galleryPhoto',file);
      }
      busy = true;
      locks();
      notify(find('[data-catalogue-form-status]'),t('Saving product…','جارٍ حفظ المنتج…'));
      find('[data-catalogue-latest]').hidden = true;
      try {
        const {product:saved} = await request(body);
        window.dispatchEvent(new Event('dukaan-catalogue-changed'));
        if (!root.isConnected) return;
        const index = products.findIndex(item=>item.sku.toLowerCase() === saved.sku.toLowerCase());
        if (index === -1) {
          products = [saved,...products];
          listPage = 0;
        }
        else products[index] = saved;
        if(move.selected.has(saved.sku))move.selected.set(saved.sku,saved.revision);
        selectProduct(saved,false);
        notify(find('[data-catalogue-form-status]'),t('Product saved.','تم حفظ المنتج.'));
      } catch (error) {
        if (!root.isConnected) return;
        notify(find('[data-catalogue-form-status]'),errorText(error),true);
        const field = ({unit_qar:'unit',setup_qar:'setup',sale_price_qar:'salePrice',photo:'image',gallery:'galleryPhotos'})[error.field] || error.field;
        const control = field && getForm().elements.namedItem(field);
        if (control) {
          const group=control.closest('details.cat-fold');
          if(group)group.open=true;
          control.setAttribute('aria-invalid','true');
          control.focus();
        }
        find('[data-catalogue-latest]').hidden = error.status !== 409 && !['stock_conflict','threshold_conflict'].includes(error.message);
      } finally {
        busy = false;
        if (root.isConnected) locks();
      }
    }

    async function reloadSelected() {
      if (busy) return;
      const sku = draft.sku;
      busy = true;
      locks();
      try {
        const data = await request();
        if (!root.isConnected) return;
        products = data.products;
        staleProducts.clear();move.undoRefreshPending=false;move.refreshFailed=false;historyPanel?.catalogueReloaded();reconcileSelection(move.needsLatest);drawMoveNotice();
        applyTaxonomy(data.taxonomy);
        const saved = bySku(sku);
        if (saved) {
          if(move.selected.has(saved.sku))move.selected.set(saved.sku,saved.revision);
          selectProduct(saved);
          notify(find('[data-catalogue-form-status]'),t('Loaded the latest saved version.','تم تحميل أحدث إصدار محفوظ.'));
        } else {
          drawList();
          notify(find('[data-catalogue-form-status]'),t('This SKU is no longer in the catalogue.','لم يعد هذا الرمز موجوداً في الكتالوج.'),true);
        }
      } catch (error) {
        if (root.isConnected) notify(find('[data-catalogue-form-status]'),errorText(error),true);
      } finally {
        busy = false;
        if (root.isConnected) locks();
      }
    }

    function importSummary(result) {
      return lang === 'ar'
        ? `منتجات جديدة ${numberText(result.created)} · منتجات محدّثة ${numberText(result.updated)}`
        : `${numberText(result.created)} new · ${numberText(result.updated)} updated`;
    }

    async function runImport(preview) {
      if (busy || !csvFile || (!preview && !csvReady)) return;
      const check = ++csvCheck;
      const file = csvFile;
      csvReady = false;
      checkImport.hidden = true;
      if (!preview) busy = true;
      locks();
      const body = new FormData();
      body.set('payload',JSON.stringify({action:'import',preview}));
      body.set('csv',file);
      notify(bulkStatus,preview?t('Checking file…','جارٍ فحص الملف…'):t('Importing products…','جارٍ استيراد المنتجات…'));
      try {
        if (!file.size || file.size > 1024 * 1024) {
          throw Object.assign(new Error(file.size ? 'file_too_large' : 'invalid_csv'), {status:400});
        }
        const result = await request(body);
        if (!preview) window.dispatchEvent(new Event('dukaan-catalogue-changed'));
        if (!root.isConnected || check !== csvCheck) return;
        if (preview) {
          csvReady = true;
          notify(bulkStatus,file.name + ' · ' + importSummary(result));
        } else {
          csvFile = null;
          find('[data-catalogue-csv]').value = '';
          notify(bulkStatus,t('Import complete. ','اكتمل الاستيراد. ') + importSummary(result));
          try {
            const data = await request();
            if (!root.isConnected) return;
            products = data.products;
            staleProducts.clear();move.undoRefreshPending=false;move.refreshFailed=false;historyPanel?.catalogueReloaded();reconcileSelection(move.needsLatest);drawMoveNotice();
            applyTaxonomy(data.taxonomy);
            if (!dirty && !customEditor?.pending() && draft.revision !== null) selectProduct(bySku(draft.sku) || products[0],false);
            else drawList();
          } catch {
            if (root.isConnected) notify(find('[data-catalogue-status-message]'),
              t('Products were imported. Reload the page to refresh the list.','تم استيراد المنتجات. أعد تحميل الصفحة لتحديث القائمة.'));
          }
        }
      } catch (error) {
        if (!root.isConnected || check !== csvCheck) return;
        notify(bulkStatus,errorText(error),true);
        checkImport.hidden = false;
      } finally {
        if (!preview) busy = false;
        if (root.isConnected && check === csvCheck) locks();
      }
    }

    function setBulkOpen(open) {
      bulkPanel.hidden = !open;
      find('[data-catalogue-import]').setAttribute('aria-expanded',String(open));
      if (open) find('[data-catalogue-csv]').focus();
    }

    async function exportProducts() {
      if (busy || exportPending) return;
      const offset = exportBatch * exportLimit;
      const skus = listedRows.slice(offset,offset + exportLimit).map(item => item.sku);
      if (!skus.length) return;
      exportPending = true;
      locks();
      const message = find('[data-catalogue-export-status]');
      notify(message,t('Preparing CSV…','جارٍ تجهيز ملف CSV…'));
      try {
        const file = await request({action:'export',skus});
        if (!root.isConnected) return;
        downloadBlob(file,`dukaan-products-${offset + 1}-${offset + skus.length}.csv`);
        notify(message,t('Exported product rows','صفوف المنتجات المصدّرة') + ' · ' + numberText(skus.length));
      } catch (error) {
        if (root.isConnected) notify(message,errorText(error),true);
      } finally {
        exportPending = false;
        if (root.isConnected) locks();
      }
    }

    function filtersChanged() {
      listPage = 0;
      exportBatch = 0;
      notify(find('[data-catalogue-export-status]'),'');
      drawList();
    }

    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || busy) return;
      if(button===filters||button===tools){
        expand(button,button.getAttribute('aria-expanded')!=='true');
      }else if(button.hasAttribute('data-cat-quick')){
        const key=button.dataset.catQuick;
        status.value=key==='review'?'':key;
        readinessFilter.value=key==='review'?'attention':'';
        filtersChanged();
      }else if (button.hasAttribute('data-catalogue-new')) {
        if (canLeaveDraft()) selectProduct(null);
      } else if (button.hasAttribute('data-catalogue-row')) {
        const item = bySku(button.dataset.catalogueRow);
        if (item && draft.revision !== null && draft.sku === item.sku) showEditor(true,true);
        else if (item && canLeaveDraft()) selectProduct(item);
      } else if (button.hasAttribute('data-catalogue-step')) {
        listPage += Number(button.dataset.catalogueStep);
        drawList();
        find('[data-catalogue-row]')?.focus();
      } else if (button.hasAttribute('data-catalogue-browse')) {
        if(!canLeaveDraft())return;
        if(dirty||photoPending||customEditor?.pending())selectProduct(bySku(draft.sku)||products[0],false);
        showEditor(false,true);
      }
      else if(button.hasAttribute('data-catalogue-clear-selection')){
        move.selected.clear();selectedInFilter=0;selectionChanged();
        (selectPage.disabled?search:selectPage).focus();
      }
      else if(button.hasAttribute('data-catalogue-move-exclude-editor')){
        if(move.selected.delete(draft.sku)&&listedRows.some(row=>row.sku===draft.sku))selectedInFilter--;
        selectionChanged();
        (move.selected.size?moveParent:search).focus();
      }
      else if(button.hasAttribute('data-catalogue-move-remove-missing')){
        for(const sku of move.missing)move.selected.delete(sku);
        move.missing=[];selectionChanged();
        (move.selected.size?moveParent:search).focus();
      }
      else if(button.hasAttribute('data-catalogue-move'))moveProducts();
      else if(button.hasAttribute('data-catalogue-move-refresh')||button.hasAttribute('data-catalogue-refresh-editor'))reloadMove();
      else if (button.hasAttribute('data-catalogue-categories')) {
        categoryPanel.hidden=!categoryPanel.hidden;
        button.setAttribute('aria-expanded',String(!categoryPanel.hidden));
        if(!categoryPanel.hidden)managerParent.focus();
      }
      else if(button.hasAttribute('data-catalogue-category-copy'))copyCategoryId(button.dataset.catalogueCategoryCopy);
      else if(button.hasAttribute('data-catalogue-clear-filters')){
        for(const control of [search,collection,status,promotion,readinessFilter])control.value='';
        drawCategoryFilters('','');filtersChanged();search.focus();
      }
      else if (button.hasAttribute('data-catalogue-import')) setBulkOpen(bulkPanel.hidden);
      else if (button.hasAttribute('data-catalogue-template')) downloadTemplate(templateFor());
      else if (button.hasAttribute('data-catalogue-import-check')) runImport(true);
      else if (button.hasAttribute('data-catalogue-import-confirm')) runImport(false);
      else if (button.hasAttribute('data-catalogue-latest')) reloadSelected();
      else if (button.hasAttribute('data-catalogue-export')) exportProducts();
      else if (button.hasAttribute('data-catalogue-remove-discount')) removeDiscount();
      else if (button.hasAttribute('data-catalogue-reset-photo')) useTemplateCover();
      else if (button.closest('[data-catalogue-gallery-item]')) changeGallery(button);
    });
    root.addEventListener('input', event => {
      const input = event.target;
      if (input === search) {
        filtersChanged();
      } else if(managerNames.includes(input)){
        captureManagerNames();input.removeAttribute('aria-invalid');
        if(managerMessage.textContent)notify(managerMessage,'');
      } else if (input.form === getForm() && input.type !== 'file' && !['categoryId','subcategoryId'].includes(input.name) && !input.closest('[data-necklace-options-editor]')) {
        editField(input);
      }
    });
    root.addEventListener('change', event => {
      const input = event.target;
      if(input===selectPage||input===selectFiltered){
        if(!busy)selectRows(input===selectPage?pageRows():listedRows,input.checked);
      }else if(input.hasAttribute('data-catalogue-select-sku')){
        const row=pageRows().find(item=>item.sku===input.dataset.catalogueSelectSku);
        if(row&&!busy)selectRows([row],input.checked);
      }else if(input===moveParent||input===moveChild){
        if(busy)return;
        if(input===moveParent){move.categoryId=input.value||null;move.subcategoryId=null;}
        else move.subcategoryId=input.value||null;
        drawMoveDestination();drawMoveAction();
      }else if(input===managerParent)pickManagerEntry(input.value,null);
      else if(input===managerTarget)pickManagerEntry(manager.parentId,input.value);
      else if(input===categoryFilter){
        drawCategoryFilters(input.value,'');filtersChanged();
      }else if (input === collection || input === status || input === promotion || input===readinessFilter || input===subcategoryFilter) {
        filtersChanged();
      } else if (input.matches('[data-catalogue-export-batch]')) {
        exportBatch = Number(input.value);
        notify(find('[data-catalogue-export-status]'),'');
      } else if (input.matches('[data-catalogue-csv]')) {
        csvFile = input.files[0] || null;
        if (csvFile) runImport(true);
        else {
          csvCheck++;
          csvReady = false;
          checkImport.hidden = true;
          notify(bulkStatus,'');
          locks();
        }
      } else if (input.form === getForm() && !input.closest('[data-necklace-options-editor]')) {
        if (input.name === 'image' || input.name === 'galleryPhotos') selectPhotos(input);
        else if (input.name === 'collection' || input.name === 'template') editTemplate(input);
        else if(input.name==='categoryId'||input.name==='subcategoryId')selectAssignment(input);
        else editField(input);
      }
    });
    root.addEventListener('submit', event => {
      if(event.target===categoryForm){event.preventDefault();saveCategory();}
      else if(event.target===getForm()){event.preventDefault();saveProduct();}
    });
    // The necklace editor handles its own field events. Check its pending state after the edit has settled.
    for(const event of ['input','change','click'])root.addEventListener(event,e=>{
      if(move.selected.has(draft.sku)&&e.target.closest('[data-catalogue-form]')){
        requestAnimationFrame(()=>{if(root.isConnected)drawMoveAction();});
      }
    },true);
    drawCategoryFilters(savedState?.categoryFilter||'',savedState?.subcategoryFilter||'');
    historyPanel=window.DukaanCatalogueMoveHistory?.mount(root,{lang,t,html,saved:savedState?.moveHistory,
      categories:()=>taxonomy.categories,read:params=>request(undefined,{view:'moveHistory',...params}),downloadBlob,
      exporting:value=>{historyExportPending=value;if(root.isConnected&&getForm())locks();},undo:undoCatalogueMove});
    move.refreshFailed=false;move.undoRefreshPending=false;drawMoveDestination();reconcileSelection(move.needsLatest);drawMoveNotice();
    drawCategoryManager();
    categoryPanel.hidden=!savedState?.categoryOpen;
    find('[data-catalogue-categories]').setAttribute('aria-expanded',String(!categoryPanel.hidden));
    drawList();
    drawEditor();
    if (savedState?.bulkOpen) {
      bulkPanel.hidden = false;
      find('[data-catalogue-import]').setAttribute('aria-expanded','true');
      if (savedState.csvFile) {
        csvFile = savedState.csvFile;
        runImport(true);
      }
    }
  }

  window.addEventListener('hashchange', () => {
    if (previousMount && !previousMount.root.isConnected) {
      previousMount.release();
      previousMount = null;
    }
  });
  return {page,mount};
})();

function adminCataloguePage() {
  return dukaanCatalogueAdmin.page();
}

function mountAdminCatalogue() {
  return dukaanCatalogueAdmin.mount();
}
