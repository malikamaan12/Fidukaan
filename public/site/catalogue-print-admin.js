const cataloguePrintAdmin=(()=>{
  const t=(en,ar)=>studioText(en,ar),h=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function markup(draft){
    if(draft.template!=='catalogue-print')return '';
    const q=ServiceQuotes,details=draft.printDetails||q.defaultPrintDetails(),input=draft.printInput||{};
    const textField=(name,label,value,extra='')=>`<label class="cat-field">${label}<input name="${name}" value="${h(input[name]??value)}" ${extra}></label>`;
    const groups=Object.entries(q.printChoiceLabels(details)).map(([key,labels])=>{
      const fields=key==='colours'?t('English name | Arabic name | hex colour | extra QAR','الاسم بالإنجليزية | الاسم بالعربية | رمز اللون | المبلغ الإضافي بالريال'):key==='sizes'?t('English name | Arabic name | scale % | extra QAR','الاسم بالإنجليزية | الاسم بالعربية | نسبة المقاس % | المبلغ الإضافي بالريال'):t('English name | Arabic name | extra QAR','الاسم بالإنجليزية | الاسم بالعربية | المبلغ الإضافي بالريال');
      const lines=details[key].map(v=>[...v.label,...(key==='colours'?[v.hex]:key==='sizes'?[v.scale]:[]),v.extra].join(' | ')).join('\n');
      return `<label class="cat-field">${labels[lang==='ar'?1:0]}<small>${fields}</small><textarea name="print-${key}" dir="ltr" rows="3">${h(input['print-'+key]??lines)}</textarea></label>`;
    }).join('');
    return `<fieldset class="cat-print-options"><legend>${t('Product options and specifications','خيارات المنتج والمواصفات')}</legend><p class="cat-help">${t('One option per line. The first option is included in the base price. Use 100 for the standard size. Add or remove lines to change what customers can choose.','خيار واحد في كل سطر. الخيار الأول مشمول في السعر الأساسي. استخدم 100 للمقاس القياسي. أضف أو احذف أسطراً لتعديل خيارات العملاء.')}</p>
      <div class="cat-prices">${['width','depth','height'].map((key,i)=>textField('print-'+key,t(['Width (mm)','Depth (mm)','Height (mm)'][i],['العرض (مم)','العمق (مم)','الارتفاع (مم)'][i]),details.size[i],'type="number" min="5" max="2000"')).join('')}</div>
      <div class="cat-language-grid">${groups}</div>
      <fieldset class="cat-print-collections"><legend>${t('Show in shop collections','إظهار ضمن مجموعات المتجر')}</legend>${['qatar','corporate','office','packaging','signage','awards','jewellery','print','uv','fabric','decor','gifts'].map(group=>`<label class="cat-publish"><input type="checkbox" name="print-collection-${group}" ${(input['print-collection-'+group]??q.catalogueCollections({...draft,printDetails:details}).includes(group))?'checked':''}>${h(q.shopGroups[group][lang==='ar'?1:0])}</label>`).join('')}<small>${t('Choose at least one. Pieces can appear in several collections.','اختر مجموعة واحدة على الأقل. يمكن عرض القطع في أكثر من مجموعة.')}</small></fieldset>
      <details><summary>${t('Customer option headings and making process','عناوين خيارات العميل وطريقة الصنع')}</summary><div class="cat-language-grid">${Object.entries(q.printChoiceLabels(details)).map(([key,label])=>['en','ar'].map((language,i)=>textField('print-label-'+key+'-'+language,label[i]+' · '+language,label[i],`maxlength="80" dir="${i?'rtl':'ltr'}"`)).join('')).join('')}${['en','ar'].map((language,i)=>textField('print-process-'+language,t('Making process · '+language,'طريقة الصنع · '+language),details.process?.[i]||'',`maxlength="160" dir="${i?'rtl':'ltr'}"`)).join('')}</div></details>
      <label class="cat-publish"><input type="checkbox" name="print-quote-only" ${(input['print-quote-only']??details.quoteOnly)?'checked':''}>${t('Price on request · send enquiries directly to the studio','السعر عند الطلب · إرسال الاستفسارات مباشرة إلى الاستوديو')}</label>
      <label class="cat-publish"><input type="checkbox" name="print-personalisation" ${(input['print-personalisation']??details.personalisation)?'checked':''}>${t('Allow an English or Arabic name or message','السماح بإضافة اسم أو رسالة بالعربية أو الإنجليزية')}</label>
      <label class="cat-publish"><input type="checkbox" name="print-artwork" ${(input['print-artwork']??details.artwork)?'checked':''}>${t('Allow an artwork or reference photo upload','السماح برفع تصميم أو صورة مرجعية')}</label>
      <label class="cat-publish"><input type="checkbox" name="print-qr" ${(input['print-qr']??details.qr)?'checked':''}>${t('Allow a QR destination link and preview','السماح برابط مستهدف لرمز QR ومعاينته')}</label>
      <div class="cat-language-grid">${['en','ar'].map((language,i)=>textField('print-dimension-label-'+language,t('Dimension label · '+language,'عنوان الأبعاد · '+language),details.dimensionLabel?.[i]||['Dimensions (W × D × H)','الأبعاد (العرض × العمق × الارتفاع)'][i],`maxlength="80" dir="${i?'rtl':'ltr'}"`)).join('')}</div>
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
    if(input['print-quote-only'])details.quoteOnly=true;
    details.artwork=input['print-artwork']===true;
    details.qr=input['print-qr']===true;
    details.dimensionLabel=['en','ar'].map(v=>input['print-dimension-label-'+v]);
    details.collections=['qatar','corporate','office','packaging','signage','awards','jewellery','print','uv','fabric','decor','gifts'].filter(group=>input['print-collection-'+group]);
    details.labels=Object.fromEntries(Object.keys(q.printChoiceGroups).map(key=>[key,['en','ar'].map(language=>input['print-label-'+key+'-'+language])]));
    const process=['en','ar'].map(language=>String(input['print-process-'+language]||'').trim());
    if(process.some(Boolean))details.process=process;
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
