import {tools} from './guide-tools.mjs';
const query=document.querySelector('.query');
if(query){
  query.hidden=false;
  const input=query.querySelector('input');
  const status=document.querySelector('.count');
  const groups=[...document.querySelectorAll('.group')];
  const entries=[...document.querySelectorAll('[data-find]')].map(row=>({
    row, haystack:(row.textContent+' '+row.dataset.find).toLowerCase()
  }));
  function search(){
    const words=input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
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
  }
  input.addEventListener('input',search);
  search();
}

const calc=document.querySelector('[data-tool]');
if(calc){
  const inputs=[...calc.querySelectorAll('input')];
  const tool=tools[calc.dataset.tool];
  function calculate(){
    calc.querySelector('output').textContent=inputs.every(input=>input.validity.valid)
      ?tool.result(inputs.map(input=>input.valueAsNumber))
      :'Check each amount and enter a valid number.';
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
      message.textContent='Copied';
    }catch{message.textContent='Select the text to copy it manually.'}
  });
}
