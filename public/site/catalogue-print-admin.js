const cataloguePrintAdmin=(()=>{
  const t=(en,ar)=>studioText(en,ar),h=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function markup(draft){
    if(draft.template!=='catalogue-print')return '';
    const q=ServiceQuotes,details=draft.printDetails||q.defaultPrintDetails(),input=draft.printInput||{};
    const textField=(name,label,value,extra='')=>`<label class="cat-field">${label}<input name="${name}" value="${h(input[name]??value)}" ${extra}></label>`;
    const groups=Object.entries(q.printChoiceGroups).map(([key,labels])=>{
      const fields=key==='colours'?t('English name | Arabic name | hex colour | extra QAR','الاسم بالإنجليزية | الاسم بالعربية | رمز اللون | المبلغ الإضافي بالريال'):key==='sizes'?t('English name | Arabic name | scale % | extra QAR','الاسم بالإنجليزية | الاسم بالعربية | نسبة المقاس % | المبلغ الإضافي بالريال'):t('English name | Arabic name | extra QAR','الاسم بالإنجليزية | الاسم بالعربية | المبلغ الإضافي بالريال');
      const lines=details[key].map(v=>[...v.label,...(key==='colours'?[v.hex]:key==='sizes'?[v.scale]:[]),v.extra].join(' | ')).join('\n');
      return `<label class="cat-field">${labels[lang==='ar'?1:0]}<small>${fields}</small><textarea name="print-${key}" dir="ltr" rows="3">${h(input['print-'+key]??lines)}</textarea></label>`;
    }).join('');
    return `<fieldset class="cat-print-options"><legend>${t('Print options and specifications','خيارات الطباعة والمواصفات')}</legend><p class="cat-help">${t('One option per line. The first option is included in the base price. Use 100 for the standard size. Add or remove lines to change what customers can choose.','خيار واحد في كل سطر. الخيار الأول مشمول في السعر الأساسي. استخدم 100 للمقاس القياسي. أضف أو احذف أسطراً لتعديل خيارات العملاء.')}</p>
      <div class="cat-prices">${['width','depth','height'].map((key,i)=>textField('print-'+key,t(['Width (mm)','Depth (mm)','Height (mm)'][i],['العرض (مم)','العمق (مم)','الارتفاع (مم)'][i]),details.size[i],'type="number" min="5" max="2000"')).join('')}</div>
      <div class="cat-language-grid">${groups}</div>
      <label class="cat-publish"><input type="checkbox" name="print-personalisation" ${(input['print-personalisation']??details.personalisation)?'checked':''}>${t('Allow an English or Arabic name or message','السماح بإضافة اسم أو رسالة بالعربية أو الإنجليزية')}</label>
      <div class="cat-language-grid">${['en','ar'].map((language,i)=>textField('print-care-'+language,t('Care instructions · '+language,'تعليمات العناية · '+language),details.care[i],`maxlength="600" dir="${i?'rtl':'ltr'}"`)+textField('print-lead-'+language,t('Production timing · '+language,'مدة الإنتاج · '+language),details.leadTime[i],`maxlength="160" dir="${i?'rtl':'ltr'}"`)).join('')}</div></fieldset>`;
  }
  function read(form,draft){
    const f=form.elements;
    draft.merchandising={newUntil:f.newUntil?.value||'',trendingUntil:f.trendingUntil?.value||''};
    if(draft.template!=='catalogue-print')return;
    const input={};
    for(const field of form.querySelectorAll('[name^="print-"]'))input[field.name]=field.type==='checkbox'?field.checked:field.value;
    draft.printInput=input;
  }
  function value(draft){
    if(draft.template!=='catalogue-print')return undefined;
    const q=ServiceQuotes,input=draft.printInput;
    if(!input)return q.normalizePrintDetails(draft.printDetails||q.defaultPrintDetails());
    const previous=draft.printDetails||q.defaultPrintDetails();
    const details={version:1,size:['width','depth','height'].map(v=>Number(input['print-'+v])),personalisation:input['print-personalisation'],care:['en','ar'].map(v=>input['print-care-'+v]),leadTime:['en','ar'].map(v=>input['print-lead-'+v])};
    for(const key of Object.keys(q.printChoiceGroups)){
      const lines=String(input['print-'+key]||'').trim().split('\n'),used=new Set();
      details[key]=lines.map((line,index)=>{
        const values=line.split('|').map(v=>v.trim()),spatial=['colours','sizes'].includes(key);
        if(values.length!==(spatial?4:3))return null;
        const matched=previous[key].find(v=>v.label[0]===values[0]);
        const id=matched&&!used.has(matched.id)?matched.id:'option-'+(index+1);
        used.add(id);
        return {id,label:values.slice(0,2),extra:values.at(-1)===''?NaN:Number(values.at(-1)),...(key==='colours'?{hex:values[2]}:{}),...(key==='sizes'?{scale:Number(values[2])}:{})};
      });
      if(details[key].some(v=>!v))return null;
    }
    return q.normalizePrintDetails(details);
  }
  return {markup,read,value};
})();
