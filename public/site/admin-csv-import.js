/* CSV imports share a preview-first flow and retain uncertain submissions for safe retries. */
globalThis.DukaanCsvImport=(()=>{
  const endpoint='/api/admin/imports',memory=new Map(),t=(en,ar)=>studioText(en,ar);
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pair=value=>value[lang==='ar'?1:0];
  const fields={product:['Product / SKU','المنتج / الرمز'],style:['Chain style','نوع السلسلة'],length:['Length','الطول'],metal:['Metal colour','لون المعدن'],finish:['Finish','التشطيب'],quantity:['Available quantity','الكمية المتاحة'],threshold:['Low-stock alert','حد تنبيه المخزون'],shared:['Shared stock','المخزون المشترك'],availability:['Availability','التوفر'],name:['Contact name','اسم جهة الاتصال'],email:['Email','البريد الإلكتروني'],company:['Company','الشركة'],phone:['Phone','الهاتف'],website:['Website','الموقع'],locale:['Language','اللغة'],role:['Partner type','نوع الشريك'],commission:['Commission (%)','العمولة (%)'],status:['Status','الحالة']};
  const actions={new:['New','جديد'],updated:['Update','تحديث'],unchanged:['Unchanged','دون تغيير'],invalid:['Fix row','صحّح الصف']};
  const messages={
    file_too_large:['Use a CSV file no larger than 1 MB.','استخدم ملف CSV لا يتجاوز ١ ميغابايت.'],
    invalid_csv:['Save the file as UTF-8 CSV. Check quotes, commas and line breaks.','احفظ الملف بصيغة CSV بترميز UTF-8 وراجع علامات الاقتباس والفواصل والأسطر.'],
    invalid_header:['Use the template headings, with no duplicate or unknown columns.','استخدم عناوين القالب دون أعمدة مكررة أو غير معروفة.'],
    column_count:['This row has a different number of columns from the header.','عدد أعمدة هذا الصف يختلف عن العناوين.'],
    empty_csv:['Add at least one data row below the headings.','أضف صف بيانات واحداً على الأقل أسفل العناوين.'],
    too_many_rows:['Import up to 100 rows at a time. Split this file into smaller files.','استورد حتى ١٠٠ صف في كل مرة. قسّم هذا الملف إلى ملفات أصغر.'],
    too_many_products:['Use up to 10 necklace products per stock file.','استخدم حتى ١٠ منتجات قلائد في ملف المخزون الواحد.'],
    duplicate_row:['This record appears more than once in the file. Keep one row per chain combination or email.','هذا السجل مكرر في الملف. احتفظ بصف واحد لكل تركيبة سلسلة أو بريد.'],
    shared_stock:['Shared stock cannot be assigned to several products here. Allocate separate quantities to each SKU before importing.','لا يمكن إسناد مخزون مشترك لعدة منتجات هنا. خصّص كمية منفصلة لكل رمز منتج قبل الاستيراد.'],
    unknown_product:['No product matches. Use its exact catalogue SKU or name.','لا يوجد منتج مطابق. استخدم الرمز أو الاسم المطابق في الكتالوج.'],
    ambiguous_product:['More than one product has this name. Use the SKU.','يوجد أكثر من منتج بهذا الاسم. استخدم رمز المنتج.'],
    not_necklace:['Choose a name-necklace product from the catalogue.','اختر منتج قلادة اسم من الكتالوج.'],
    unknown_style:['Use Cable, Curb, Figaro, Ball, or the product’s saved custom chain name/code.','استخدم Cable أو Curb أو Figaro أو Ball أو اسم/رمز سلسلة مخصصة محفوظة للمنتج.'],
    unknown_metal:['Use Yellow gold, Silver or Rose gold.','استخدم Yellow gold أو Silver أو Rose gold.'],
    unknown_finish:['Use Polished or Satin.','استخدم Polished أو Satin.'],
    invalid_length:['Enter a valid chain length in centimetres.','أدخل طولاً صالحاً للسلسلة بالسنتيمتر.'],
    unknown_combination:['This combination is not offered. Configure it in the catalogue first. Standard lengths are 40, 45 and 50 cm.','هذه التركيبة غير متاحة. أضفها في الكتالوج أولاً. الأطوال القياسية ٤٠ و٤٥ و٥٠ سم.'],
    invalid_quantity:['Enter a whole number from 0 to 1,000,000. Stock quantities cannot be blank.','أدخل عدداً صحيحاً من ٠ إلى ١٬٠٠٠٬٠٠٠. لا تترك كمية المخزون فارغة.'],
    invalid_contact:['Check this contact field. Name and email are required; type is supplier, vendor or influencer; commission is 0–100%.','راجع حقل جهة الاتصال. الاسم والبريد مطلوبان، والنوع supplier أو vendor أو influencer، والعمولة بين ٠ و١٠٠٪.'],
    catalogue_validation:['This product needs a catalogue correction before importing. Review the indicated field.','يحتاج هذا المنتج إلى تصحيح في الكتالوج قبل الاستيراد. راجع الحقل المحدد.'],
    validation_failed:['Nothing was imported. Correct all marked rows and preview again.','لم يُستورد أي سجل. صحّح جميع الصفوف المحددة وأعد المعاينة.'],
    import_conflict:['Saved data changed after your preview. Nothing from this attempt was imported. Preview the file again.','تغيرت البيانات بعد المعاينة. لم تُستورد بيانات هذه المحاولة. أعد معاينة الملف.'],
    request_conflict:['This submission reference is already used. Preview the file again.','مرجع هذه العملية مستخدم بالفعل. أعد معاينة الملف.'],
    not_authorized:['Your team session expired. Sign in again, then retry.','انتهت جلسة الفريق. سجّل الدخول مجدداً ثم أعد المحاولة.'],
    storage_unavailable:['The result is not confirmed yet. Retry the same import to check it safely.','لم يتم تأكيد النتيجة بعد. أعد محاولة الاستيراد نفسه للتحقق منه بأمان.'],
    invalid_request:['The upload could not be read. Select the CSV and preview it again.','تعذّرت قراءة الملف. اختر ملف CSV وأعد معاينته.']
  };
  const errorText=code=>pair(messages[code]||messages.storage_unavailable);
  const fieldLabel=key=>fields[key]?pair(fields[key]):key;
  const valueText=value=>value===null?t('Not set','غير محدد'):String(value);
  function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function mount(root,kind,onImported){
    if(!root)return ()=>{};
    const stock=kind==='inventory',key='dukaan-csv-import-'+kind+'-v1',controller=new AbortController();
    let alive=true,busy=false,preview=null,csv='',submission=null;
    root.innerHTML=`<details class="cat-panel csv-import"><summary>${stock?t('Import stock (CSV)','استيراد المخزون (CSV)'):t('Import contacts (CSV)','استيراد جهات الاتصال (CSV)')}</summary>
      <div class="csv-import-body"><p>${stock?
        t('Enter current available balances, not quantities to add. Listed combinations are updated; unlisted combinations stay unchanged. Blank alert quantities keep existing thresholds. Stock is tracked separately for each product SKU.',
          'أدخل الأرصدة المتاحة الحالية وليس كميات للإضافة. تُحدّث التركيبات المدرجة فقط. حدود التنبيه الفارغة تحافظ على القيم الحالية. يُتابع المخزون منفصلاً لكل رمز منتج.'):
        t('Contacts match by email. New contacts start pending review. Blank optional fields keep saved values; blank commission keeps the saved rate or starts at 0% for a new contact. Existing status and payout details stay unchanged. No invitation emails are sent.',
          'تُطابق الجهات بالبريد الإلكتروني. تبدأ الجهات الجديدة قيد المراجعة. الحقول الاختيارية الفارغة تحافظ على القيم المحفوظة؛ والعمولة الفارغة تحافظ على النسبة الحالية أو تبدأ من ٠٪ للجهة الجديدة. تبقى الحالة وبيانات الدفع الحالية كما هي. لا تُرسل رسائل دعوة.')}</p>
      <p class="cat-help">${t('UTF-8 CSV · up to 100 rows · 1 MB maximum','CSV بترميز UTF-8 · حتى ١٠٠ صف · بحد أقصى ١ ميغابايت')}${stock?t(' · up to 10 products per file',' · حتى ١٠ منتجات لكل ملف'):''}</p>
      <div class="csv-import-actions"><button class="cat-button" type="button" data-csv-template>${t('Download blank template','تنزيل قالب فارغ')}</button>
      <label class="cat-field">${t('Choose CSV file','اختر ملف CSV')}<input type="file" accept=".csv,text/csv" data-csv-file></label>
      <button class="cat-button" type="button" data-csv-preview disabled>${t('Preview import','معاينة الاستيراد')}</button></div>
      <p class="cat-message" role="status" aria-live="polite" data-csv-message></p><div data-csv-results></div>
      <button class="cat-button cat-primary" type="button" data-csv-commit hidden>${t('Import reviewed rows','استيراد الصفوف التي تمت مراجعتها')}</button></div></details>`;
    const find=selector=>root.querySelector(selector),file=find('[data-csv-file]'),previewButton=find('[data-csv-preview]'),commitButton=find('[data-csv-commit]'),message=find('[data-csv-message]'),results=find('[data-csv-results]');
    const active=()=>alive&&root.isConnected;
    function controls(){file.disabled=busy||!!submission;previewButton.disabled=busy||!!submission||!file.files?.length;commitButton.disabled=busy;commitButton.hidden=!submission&&!preview?.canImport;if(!submission)commitButton.textContent=t('Import reviewed rows','استيراد الصفوف التي تمت مراجعتها');}
    function remember(value){submission=value;if(value)memory.set(kind,value);else memory.delete(kind);try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key);}catch{}}
    function issuesHtml(issues){return issues.map(issue=>`<p class="csv-row-error">${issue.row?escape(t('Row ','الصف ')+issue.row)+': ':''}${issue.field?escape(fieldLabel(issue.field))+': ':''}${escape(errorText(issue.code))}</p>`).join('');}
    function paint(data){
      const issues=data.issues||[];
      results.innerHTML=`<p><strong>${escape(t(`${data.count} rows: ${data.created} new, ${data.updated} updates, ${data.unchanged} unchanged.`,`${data.count} صفوف: ${data.created} جديد، ${data.updated} تحديث، ${data.unchanged} دون تغيير.`))}</strong></p>
        ${issues.filter(issue=>!issue.row).length?issuesHtml(issues.filter(issue=>!issue.row)):''}
        <div class="csv-preview-table" tabindex="0" aria-label="${t('CSV import preview','معاينة استيراد CSV')}"><table class="admin-table"><thead><tr><th>${t('Row','الصف')}</th><th>${t('Record','السجل')}</th><th>${t('Action','الإجراء')}</th><th>${t('Changes and validation','التغييرات والتحقق')}</th></tr></thead><tbody>
        ${data.rows.map(row=>`<tr class="${row.action==='invalid'?'csv-invalid':''}"><td>${row.row}</td><td dir="auto">${escape(pair(row.label))}</td><td>${escape(pair(actions[row.action]))}</td><td>
          ${row.changes.map(change=>`<div><strong>${escape(fieldLabel(change.field))}</strong>: <bdi>${escape(valueText(change.before))}</bdi> → <bdi>${escape(valueText(change.after))}</bdi></div>`).join('')}
          ${issuesHtml(issues.filter(issue=>issue.row===row.row))}</td></tr>`).join('')}</tbody></table></div>`;
    }
    async function api(body){
      const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
      const data=await response.json().catch(()=>({error:'storage_unavailable'}));
      if(!response.ok)throw Object.assign(Error(data.error||'storage_unavailable'),{status:response.status,issues:data.issues});
      if(response.redirected||!response.headers.get('content-type')?.includes('application/json'))throw Object.assign(Error('not_authorized'),{status:403});
      return data;
    }
    file.onchange=()=>{preview=null;csv='';results.innerHTML='';message.textContent='';controls();};
    find('[data-csv-template]').onclick=async event=>{
      const button=event.currentTarget;button.disabled=true;
      try{const response=await fetch(endpoint+'?kind='+kind,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
        if(!response.ok||!response.headers.get('content-type')?.includes('text/csv'))throw Error([401,403].includes(response.status)||response.redirected?'not_authorized':'storage_unavailable');
        download(await response.blob(),stock?'chain-stock.csv':'partner-contacts.csv');
      }catch(error){if(active())message.textContent=errorText(error.message);}finally{button.disabled=false;}
    };
    previewButton.onclick=async()=>{
      if(busy||submission||!file.files?.length)return;
      busy=true;preview=null;controls();results.innerHTML='';message.textContent=t('Validating every row…','جارٍ التحقق من جميع الصفوف…');
      try{
        const selected=file.files[0];if(selected.size>1024*1024)throw Error('file_too_large');
        try{csv=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer());}catch{throw Error('invalid_csv');}
        const data=await api({action:'preview',kind,csv});if(!active())return;
        preview=data;paint(data);message.textContent=data.canImport?t('Review the changes, then import. No records have been saved yet.','راجع التغييرات ثم استوردها. لم تُحفظ أي سجلات بعد.'):errorText('validation_failed');
      }catch(error){if(active()){message.textContent=errorText(error.message);if(error.issues)results.innerHTML=issuesHtml(error.issues);}}
      finally{busy=false;if(active())controls();}
    };
    commitButton.onclick=async()=>{
      if(busy||!submission&&!preview?.canImport)return;
      if(!submission)remember({action:'import',kind,csv,fingerprint:preview.fingerprint,requestId:crypto.randomUUID()});
      busy=true;controls();message.textContent=t('Importing reviewed rows…','جارٍ استيراد الصفوف التي تمت مراجعتها…');
      try{
        const data=await api(submission);remember(null);preview=null;csv='';file.value='';
        if(!active())return;
        results.innerHTML='';message.textContent=t(`Import confirmed: ${data.created} new, ${data.updated} updated, ${data.unchanged} unchanged.`,`تم تأكيد الاستيراد: ${data.created} جديد، ${data.updated} محدّث، ${data.unchanged} دون تغيير.`);
        try{await onImported?.(data);}catch{if(active())message.textContent+=' '+t('Refresh this page to see the saved records.','حدّث الصفحة لرؤية السجلات المحفوظة.');}
      }catch(error){
        if([400,409,413].includes(error.status)){remember(null);preview=null;}
        if(active()){
          message.textContent=errorText(error.message);if(error.issues?.length)results.innerHTML=issuesHtml(error.issues);
          if(submission)commitButton.textContent=t('Retry / check this import','إعادة المحاولة / التحقق من الاستيراد');
        }
      }finally{busy=false;if(active())controls();}
    };
    let saved=memory.get(kind);try{saved??=JSON.parse(sessionStorage.getItem(key)||'null');}catch{}
    if(saved?.kind===kind&&saved.action==='import'&&typeof saved.csv==='string'&&saved.csv.length<=1024*1024&&typeof saved.fingerprint==='string'&&typeof saved.requestId==='string'){
      submission=saved;root.querySelector('details').open=true;message.textContent=errorText('storage_unavailable');commitButton.textContent=t('Retry / check this import','إعادة المحاولة / التحقق من الاستيراد');
    }
    controls();return ()=>{alive=false;controller.abort();};
  }
  return {mount};
})();
