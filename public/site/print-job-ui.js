function printJobLabel(stage,locale,order=false){
  if(order&&stage==='printing')return locale==='ar'?'قيد الإنتاج':'In production';
  return ServiceQuotes.printStages[stage]?.[locale==='ar'?1:0]||'';
}
function printJobDate(value,locale,includeTime=false){
  if(!value)return locale==='ar'?'يحدّده الاستوديو':'Awaiting studio estimate';
  const date=new Date(typeof value==='string'?value+'T00:00:00Z':value);
  return new Intl.DateTimeFormat(locale==='ar'?'ar-QA-u-nu-arab':'en-GB',{dateStyle:'medium',...(includeTime?{timeStyle:'short'}:{}),calendar:'gregory',timeZone:typeof value==='string'?'UTC':'Asia/Qatar'}).format(date);
}
function printProgress(job,locale){
  const ar=locale==='ar',stages=Object.keys(ServiceQuotes.printStages),at=stages.indexOf(job.stage);
  return `<div class="pj-progress" data-print-stage="${esc(job.stage)}"><ol aria-label="${ar?'مراحل الإنتاج':'Production stages'}">${stages.map((stage,i)=>`<li class="${i<at?'done':''}" ${i===at?'aria-current="step"':''}>${printJobLabel(stage,locale,job.order)}</li>`).join('')}</ol>
    <dl><div><dt>${ar?'الموعد المتوقع للجاهزية':'Expected ready date'}</dt><dd>${printJobDate(job.readyDate,locale)}</dd></div>${job.updatedAt?`<div><dt>${ar?'آخر تحديث بتوقيت الدوحة':'Last update, Doha time'}</dt><dd>${printJobDate(job.updatedAt,locale,true)}</dd></div>`:''}</dl></div>`;
}
