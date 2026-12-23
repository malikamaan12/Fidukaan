const {guideTool,guideValue,searchKey}=await import('./guide-tools.mjs'+new URL(import.meta.url).search);
const lang=document.documentElement.lang;
const ar=lang==='ar';
const query=document.querySelector('.query');
if(query){
  query.hidden=false;
  const input=query.querySelector('input');
  const status=document.querySelector('.count');
  const groups=[...document.querySelectorAll('.group')];
  const entries=[...document.querySelectorAll('[data-find]')].map(row=>({
    row, haystack:searchKey(row.textContent+' '+row.dataset.find)
  }));
  function search(){
    const words=searchKey(input.value).split(/\s+/).filter(Boolean);
    let shown=0;
    for(const {row,haystack} of entries){
      row.hidden=!words.every(word=>haystack.includes(word));
      if(!row.hidden)shown++;
    }
    for(const group of groups){
      group.hidden=!group.querySelector('a[data-find]:not([hidden])');
      document.querySelector('.topics a[href="#'+group.id+'"]').hidden=group.hidden;
    }
    status.hidden=!words.length;
    status.textContent=shown?shown+' matching guide'+(shown===1?'':'s'):'No matching guides. Try a shorter search or clear the field.';
    if(ar)status.textContent=shown?'عدد الأدلة المطابقة '+shown:'لا توجد أدلة مطابقة. جرّب كلمة أقصر أو امسح البحث.';
  }
  input.addEventListener('input',search);
  search();
}

const calc=document.querySelector('[data-tool]');
if(calc){
  const inputs=[...calc.querySelectorAll('input')];
  const tool=guideTool(calc.dataset.tool,lang);
  function calculate(){
    const values=inputs.map((input,i)=>guideValue(input.value,tool.fields[i]));
    inputs.forEach((el,i)=>el.setAttribute('aria-invalid',String(!Number.isFinite(values[i]))));
    calc.querySelector('output').textContent=values.every(Number.isFinite)
      ?tool.result(values)
      :ar?'تحقق من القيم المميزة وأدخل أرقاماً صحيحة.':'Check each amount and enter a valid number.';
  }
  calc.addEventListener('input',calculate);
  calculate();
  calc.hidden=false;
}

for(const copy of document.querySelectorAll('[data-copy]')){
  if(!navigator.clipboard?.writeText)continue;
  copy.hidden=false;
  copy.addEventListener('click',async()=>{
    const template=copy.closest('.brief')?.querySelector('p');
    const items=[...copy.parentElement.querySelectorAll('label')].map(label=>'- '+label.textContent);
    const message=copy.nextElementSibling;
    try{
      await navigator.clipboard.writeText(template?.textContent??[document.querySelector('h1').textContent,...items,location.origin+location.pathname].join('\n'));
      message.textContent=ar?'تم النسخ':'Copied';
    }catch{message.textContent=ar?'حدّد النص لنسخه يدوياً.':'Select the text to copy it manually.'}
  });
}
