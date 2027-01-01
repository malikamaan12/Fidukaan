import {whatsappDraft,whatsappNumber} from './approval-messages.js';
const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog'),modal=$('#modal');
let params=new URLSearchParams(location.search);
const directory=location.pathname==='/dashboard/customers';
const admin=directory||location.pathname==='/dashboard/orders'||params.has('admin'),ar=params.get('lang')==='ar',t=(e,a)=>ar?a:e;
const key=location.hash.slice(1);
if(!admin)document.body.classList.add('customerPage');
let session='',lockTimer;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const teamUrl='/dashboard'+(ar?'?lang=ar':'');
const itemsOnly=t('Items only','القطع فقط'),withQuote=t('Items with optional quotation','القطع مع عرض سعر اختياري');
const currency=new Intl.NumberFormat(ar?'ar-QA':'en-QA',{style:'currency',currency:'QAR'});
const stamp=new Intl.DateTimeFormat(ar?'ar-QA':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Qatar'});
const money=n=>n==null?'—':currency.format(n/100);
const date=n=>stamp.format(n);
const status={pending:t('Awaiting approval','بانتظار الاعتماد'),approved:t('Approved','معتمد'),changes:t('Changes requested','تعديلات مطلوبة')};
const eventNames={reassign:t('Customer changed','تم تغيير العميل'),create:t('Order created','تم إنشاء الطلب'),revise:t('New design','تصميم جديد'),payment:t('Payment updated','تم تحديث الدفع'),approve:status.approved,changes:status.changes};
const dimensions={width:t('Width','العرض'),height:t('Height','الارتفاع'),depth:t('Depth','العمق')};
const mm=t('mm','مم'),cancel=t('Cancel','إلغاء'),back=t('All orders','كل الطلبات'),save=t('Save','حفظ');
let releaseDraft;
let seen=new Set(),data,order,releaseMedia,selected=0,epoch=0,timer;
document.documentElement.dir=ar?'rtl':'ltr';document.documentElement.lang=ar?'ar':'en';
$('#label').textContent=admin?t('Order approvals','اعتماد الطلبات'):t('Design review','مراجعة التصميم');
$('#lang').textContent=t('العربية','English');
$('#lang').onclick=()=>{params.set('lang',ar?'en':'ar');location.search=params.toString()};
window.onhashchange=()=>location.reload();
const errors={
 pinRequired:t('Enter your order PIN.','أدخل رمز الطلب.'),
 incorrect:t('Incorrect PIN. Check the six digits.','رمز الدخول غير صحيح. تحقق من الأرقام الستة.'),
 locked:t('Too many attempts. Try again in 15 minutes or contact DUKAAN.','محاولات كثيرة. حاول بعد ١٥ دقيقة أو تواصل مع دكان.'),
 mismatch:t('This link does not match the current order.','هذا الرابط لا يطابق الطلب الحالي.'),
 unavailable:t('Service unavailable. Please try again.','الخدمة غير متاحة. حاول مرة أخرى.'),invalid:t('Check the details and try again.','تحقق من البيانات وحاول مجددًا.'),denied:t('Sign in with a team account that has order access.','سجّل الدخول بحساب فريق لديه صلاحية إدارة الطلبات.'),missing:t('This link is unavailable. Ask DUKAAN for a fresh link.','الرابط غير متاح. اطلب رابطًا جديدًا من دكان.'),stale:t('This order changed. Reload before continuing.','تغيّر الطلب. حدّث الصفحة قبل المتابعة.'),amount:t('Check the paid amount against the total.','تحقق من المبلغ المدفوع والإجمالي.'),duplicate:t('That order number already exists.','رقم الطلب موجود بالفعل.'),
 file:t('Choose a self-contained GLB or a JPG, PNG or WebP photo.','اختر ملف GLB مضمّنًا أو صورة JPG أو PNG أو WebP.'),
 modelSize:t('Choose a GLB up to 256 MB.','اختر ملف GLB بحجم يصل إلى ٢٥٦ ميغابايت.'),
 modelParts:t('Open the latest order form to upload a large design.','افتح أحدث نموذج للطلب لرفع تصميم كبير.'),
 photoSize:t('Choose a photo up to 20 MB.','اختر صورة بحجم يصل إلى ٢٠ ميغابايت.')
};
const MiB=1024*1024;
const viewLabels={front:t('Front','الأمام'),back:t('Back','الخلف'),left:t('Left','اليسار'),right:t('Right','اليمين'),top:t('Top','الأعلى'),bottom:t('Bottom','الأسفل'),reset:t('Reset','إعادة')};
const viewButtons=()=>Object.entries(viewLabels).map(([key,label])=>`<button type="button" data-view="${key}">${label}</button>`).join('');
const fileSize=file=>new Intl.NumberFormat(ar?'ar-QA':'en',{maximumFractionDigits:1}).format(file.size/MiB)+t(' MB',' م.ب');
const fileIssue=(file,model)=>!file?'':file.size>(model?256:20)*MiB?(model?errors.modelSize:errors.photoSize):
 !file.size||(model?!/\.glb$/i.test(file.name):!['image/png','image/jpeg','image/webp'].includes(file.type))?errors.file:'';

async function uploadDesign(file,progress,signal){
 if(file.size<=8*MiB)return (await api('upload',{},file,{signal})).file;
 const {ticket,partSize}=await api('beginModel',{size:file.size});
 const tags=[];
 try{
  for(let start=0;start<file.size;start+=partSize){
   const part=tags.length+1,end=Math.min(file.size,start+partSize);
   const chunk=file.slice(start,end,'model/gltf-binary');
   for(let attempt=0;;attempt++){
    signal.throwIfAborted();
    try{
     const {etag}=await api('modelPart',{},chunk,{signal,upload:{ticket,part}});
     tags.push(etag);break;
    }catch(error){
     if(signal.aborted||attempt===2||error.status<500&&error.status!==429)throw error;
     await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
    }
   }
   progress(end/file.size);
  }
  signal.throwIfAborted();
  return (await api('finishModel',{ticket,tags})).file;
 }catch(error){
  await api('abortModel',{ticket}).catch(()=>{});
  throw error;
 }
}
async function api(action,body={},file,{signal,upload}={}){
 const headers={'X-Dukaan':'proof','Content-Type':file?(upload||file.name.toLowerCase().endsWith('.glb')?'model/gltf-binary':file.type):'application/json'};
 if(upload)headers['X-Model-Upload']=JSON.stringify(upload);
 if(session)headers['X-Review-Session']=session;
 if(!admin)headers['X-Order-Key']=key||'invalid';
 const r=await fetch('/api/approvals',{method:'POST',headers,signal,body:file||JSON.stringify({...body,action})});
 if(r.ok&&action==='file')return r.arrayBuffer();
 const result=await r.json().catch(()=>({error:'unavailable'}));
 if(!admin&&result.error==='pinRequired'){
  lockReview();throw Object.assign(Error(errors.pinRequired),{locked:true});
 }
 if(!r.ok)throw Object.assign(Error(errors[result.error]||errors.invalid),{status:r.status});
 return result;
}
function message(text){clearTimeout(timer);$('#message').textContent=text;timer=setTimeout(()=>$('#message').textContent='',6000)}
function reset(){releaseDraft?.();releaseDraft=null;epoch++;releaseMedia?.();releaseMedia=null;
 $('#lock')?.remove();main.classList.remove('reviewPage','needsDecision','desk');window.scrollTo(0,0)}
function button(id,text,primary=false){return '<button type="button" id="'+id+'" class="'+(primary?'primary':'')+'">'+text+'</button>'}
const pill=o=>'<span class="status '+o.state+'">'+status[o.state]+'</span>';
const field=(label,name,value='',attr='required maxlength="100"')=>`<label>${label}<input name="${name}" value="${esc(value)}" ${attr}></label>`;
dialog.addEventListener('close',()=>{
 if(!dialog.open&&modal.querySelector('.qrInfo,#waLink'))modal.replaceChildren();
});
function ask(title,html,submit,fn){
 modal.innerHTML=`<h2>${title}</h2>${html}<p class="error" role="alert"></p><div class="actions">${button('cancel',submit?cancel:t('Close','إغلاق'))}${submit?'<button class="primary">'+submit+'</button>':''}</div>`;
 $('#cancel').onclick=()=>dialog.close();
 modal.onsubmit=async e=>{e.preventDefault();if(!fn)return;const btn=modal.querySelector('.primary');btn.disabled=true;
 try{await fn(new FormData(modal));if(btn.isConnected)dialog.close()}catch(err){modal.querySelector('.error').textContent=err.message}finally{btn.disabled=false}};
 if(!dialog.open)dialog.showModal();
}
async function load(id,fromList=false){
 if(admin){
  const current=epoch;
  const [list,details]=await Promise.all([api('list'),id?api('read',{id}):null]);
  if(current!==epoch)return;
  data=list;order=details;
  if(!id)return dashboard();
  if(fromList){
   params.set('order',id);
   history.pushState({fromList:true},'',location.pathname+'?'+params);
  }
 }
 else order=await api('read');
 seen.clear();selected=0;review();
}
const editCustomerText=t('Edit customer','تعديل العميل');
const customerName=t('Customer name','اسم العميل'),customerContact=t('Phone or email · optional','الهاتف أو البريد الإلكتروني · اختياري');
const newCustomerText=t('New customer','عميل جديد');
const customerById=id=>data.customers.find(c=>c.id===id);
const profile=c=>({name:c.name,contact:c.contact});
const searchText=value=>String(value||'').trim().toLowerCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
const digits=value=>searchText(value).replace(/[^0-9]/g,'');
function matchesCustomer(c,term){
 const phone=digits(term);
 return searchText(c.name+' '+c.contact).includes(term)||
  (phone.length>=3&&!/[a-z@]/i.test(term)&&(whatsappNumber(c.contact)||digits(c.contact)).includes(phone));
}
function customerLabel(c){
 return c.name+(c.contact?' · '+c.contact:'');
}
function editCustomer(c,after){
 const count=data.orders.filter(o=>o.customer===c.id).length;
 ask(editCustomerText,
  field(customerName,'name',c.name,'required maxlength="100" dir="auto"')+
  field(customerContact,'contact',c.contact,'maxlength="150" dir="auto"')+
  (count?`<p class="customerNote">${t('This corrects the same customer on all linked orders','سيتم تصحيح بيانات العميل نفسه في كل طلباته')} (${count}). ${t('Existing links and PINs stay active. To use a different person, choose Change customer on that order.','تبقى الروابط والرموز الحالية فعّالة. لاختيار شخص آخر استخدم تغيير العميل في الطلب.')}</p>`:''),
  save,async f=>{
   const details={name:String(f.get('name')).trim(),contact:String(f.get('contact')).trim()};
   if(!details.name)throw Error(t('Enter the customer’s name.','أدخل اسم العميل.'));
   if(c.name===details.name&&c.contact===details.contact)return;
   await api('updateCustomer',{id:c.id,previous:profile(c),...details});
   Object.assign(c,details);
   data.orders.filter(o=>o.customer===c.id).forEach(o=>o.name=c.name);
   await after(c);
   message(t('Customer updated.','تم تحديث بيانات العميل.'));
  });
}

function customerPicker(){
 return `<fieldset class="clientPicker">
 <legend>${t('Customer','العميل')}</legend>
 <div class="customerModes" role="group" aria-label="${t('Customer type','نوع العميل')}">
 ${button('clientNew',newCustomerText)}${button('clientSaved',t('Existing customer','عميل مسجّل'))}</div>
 <div id="newFields" class="fields">
 ${field(customerName,'clientName','','required maxlength="100" dir="auto" autocomplete="off"')}
 ${field(customerContact,'clientContact','','maxlength="150" dir="auto" autocomplete="off"')}
 <div class="wide" id="suggestions" aria-live="polite" hidden></div></div>
 <div id="savedFields" hidden>
 <label>${t('Find a customer','البحث عن عميل')}<input type="search" id="findCustomer" placeholder="${t('Name, phone or email','الاسم أو الهاتف أو البريد')}" autocomplete="off"></label>
 <div class="row pickRow"><label>${t('Select customer','اختر العميل')}<select required name="customer" id="customerSelect"></select></label>
 ${button('editSelected',editCustomerText)}</div></div></fieldset>`;
}

// Switch recipients without rebuilding the item fields or losing selected uploads.
function bindCustomerPicker({selectedId='',exclude='',prefill={}}={}){
 const newFields=$('#newFields'),savedFields=$('#savedFields'),select=$('#customerSelect');
 const name=newFields.querySelector('[name=clientName]'),contact=newFields.querySelector('[name=clientContact]');
 const search=$('#findCustomer'),suggestions=$('#suggestions'),editButton=$('#editSelected');
 const customers=data.customers.filter(c=>c.id!==exclude);
 const find=id=>customers.find(c=>c.id===id);
 name.value=prefill.name||'';contact.value=prefill.contact||prefill.email||'';
 function showOptions(id=''){
  const options=customers.filter(c=>matchesCustomer(c,searchText(search.value)));
  select.replaceChildren(new Option(options.length?t('Choose a customer','اختر عميلًا'):t('No matching customers','لا توجد نتائج'),''));
  for(const c of options)select.add(new Option(customerLabel(c),c.id));
  select.value=id;
  editButton.hidden=!!exclude||!find(select.value);
 }
 function choose(saved,id=''){
  newFields.hidden=saved;savedFields.hidden=!saved;
  for(const group of [newFields,savedFields]){
   for(const input of group.querySelectorAll('input,select'))input.disabled=group.hidden;
  }
  $('#clientNew').setAttribute('aria-pressed',String(!saved));
  $('#clientSaved').setAttribute('aria-pressed',String(saved));
  if(saved){search.value='';showOptions(id)}
 }
 function suggest(){
  const q=searchText(name.value),address=searchText(contact.value),phone=whatsappNumber(address);
  const same=c=>address&&(searchText(c.contact)===address||phone&&phone===whatsappNumber(c.contact));
  const exact=customers.filter(same);
  const hits=exact.length?exact:customers.filter(c=>q.length>=2&&searchText(c.name).includes(q));
  suggestions.hidden=!hits.length;
  suggestions.innerHTML=hits.length?`<small>${exact.length?t('This contact is already saved. Select the right customer below.','بيانات التواصل مسجلة مسبقًا. اختر العميل الصحيح أدناه.'):t('Similar names on file','أسماء مشابهة مسجلة')}</small>
   ${hits.slice(0,4).map(c=>`<button type="button" data-pick="${esc(c.id)}"><bdi>${esc(customerLabel(c))}</bdi></button>`).join('')}
   ${exact.length?`<label class="separate"><input type="checkbox" required> ${t('Create a separate customer with this contact','إنشاء عميل مستقل ببيانات التواصل نفسها')}</label>`:''}`:'';
 }
 suggestions.onclick=e=>{
  const pick=e.target.closest('[data-pick]');
  if(pick){choose(true,pick.dataset.pick);select.focus()}
 };
 name.oninput=()=>{name.setCustomValidity('');suggest()};
 contact.oninput=suggest;
 $('#clientNew').onclick=()=>{choose(false);name.focus()};
 $('#clientSaved').disabled=!customers.length;
 $('#clientSaved').onclick=()=>{choose(true,select.value);search.focus()};
 search.oninput=()=>showOptions();
 select.onchange=()=>{editButton.hidden=!!exclude||!find(select.value)};
 editButton.onclick=()=>editCustomer(find(select.value),c=>choose(true,c.id));
 suggest();choose(!!find(selectedId),selectedId);
 return ()=>{
  if(!newFields.hidden){
   if(!name.value.trim()){
    name.setCustomValidity(t('Enter the customer’s name.','أدخل اسم العميل.'));name.reportValidity();throw Error(errors.invalid);
   }
   return {newCustomer:{name:name.value.trim(),contact:contact.value.trim()}};
  }
  const selected=find(select.value);
  if(!selected)throw Error(errors.invalid);
  return {customer:selected.id,customerSnapshot:profile(selected)};
 };
}

const deskLabels={
 orders:t('Orders','الطلبات'),customers:t('Customers','العملاء'),history:t('Order history','سجل الطلبات'),
 newOrder:t('New order','طلب جديد'),due:t('Balance due','المبلغ المتبقي'),paid:t('Paid','مدفوع'),none:t('Not priced','بدون سعر')
};
const paymentState=o=>o.total==null?'none':o.paid<o.total?'due':'paid';
const balance=orders=>orders.reduce((sum,o)=>sum+(o.total==null?0:o.total-o.paid),0);
const orderDay=new Intl.DateTimeFormat(ar?'ar-QA':'en-GB',{dateStyle:'medium',timeZone:'Asia/Qatar'});
const countFormat=new Intl.NumberFormat(ar?'ar-QA':'en');
const count=n=>countFormat.format(n);
function deskUrl(section,customer){
 const query=new URLSearchParams();
 if(ar)query.set('lang','ar');
 if(customer)query.set('customer',customer);
 return '/dashboard/'+section+(query.size?'?'+query:'');
}
let listQuery='',lastOrder='',returnY=0;
if(admin){
 history.scrollRestoration='manual';
 window.addEventListener('popstate',()=>{
  dialog.close();
  params=new URLSearchParams(location.search);
  reset();
  load(params.get('order')).catch(()=>location.reload());
 });
}
function dashboard(){
 reset();main.classList.add('desk');
 const customer=directory&&customerById(params.get('customer'));
 const people=directory&&!customer;
 const title=people?deskLabels.customers:customer?deskLabels.history:deskLabels.orders;
 const other=people?'orders':'customers';
 const all=customer?data.orders.filter(o=>o.customer===customer.id):data.orders;
 document.title=title+' · DUKAAN';
 const placeholder=customer?t('Order number','رقم الطلب'):people?
  t('Name, phone, email or order number','الاسم أو الهاتف أو البريد أو رقم الطلب'):
  t('Search orders, names or phones','ابحث بالطلب أو الاسم أو الهاتف');
 main.innerHTML=`<div class="deskHead"><div class="deskTitle">
 <h1>${title}</h1>
 <a class="deskSwitch" href="${deskUrl(other)}">${deskLabels[other]} ${reviewIcon(ar?'left':'right')}</a></div>
 <div class="row">${customer?button('editCustomer',editCustomerText):button('newCustomer',newCustomerText,people)}
 ${button('newOrder','+ '+deskLabels.newOrder,!people)}</div></div>
 ${customer?`<section class="profileSummary"><div><h2><bdi>${esc(customer.name)}</bdi></h2>
 <bdi>${esc(customer.contact)}</bdi></div><div><small>${deskLabels.orders}</small><strong>${count(all.length)}</strong></div>
 <div><small>${deskLabels.due}</small><strong><bdi>${all.some(o=>o.total!=null)?money(balance(all)):'—'}</bdi></strong></div></section>`:''}
 <div class="deskFilters">
 <label class="deskSearch">${reviewIcon('search')}<input id="search" type="search" autocomplete="off" aria-label="${placeholder}" placeholder="${people||customer?placeholder:t('Search orders','بحث في الطلبات')}"></label>
 ${people?'':`<select id="paymentState" aria-label="${t('Payment status','حالة الدفع')}">
   <option value="">${t('All payments','كل المدفوعات')}</option>
   ${['due','paid','none'].map(k=>`<option value="${k}">${deskLabels[k]}</option>`).join('')}</select>
 <div id="orderState" role="group" aria-label="${t('Approval status','حالة الاعتماد')}"></div>`}
 </div>
 <div class="deskReport"><small id="matchCount" role="status"></small>
 <button type="button" id="clearList" hidden>${t('Clear filters','مسح الفلاتر')}</button></div>
 <div id="${people?'customers':'orders'}"></div>`;
 const search=$('#search'),payment=$('#paymentState'),states=$('#orderState');
 search.value=listQuery;
 const list=people?$('#customers'):$('#orders');
 const groups=new Map();
 for(const o of all){
  if(!groups.has(o.customer))groups.set(o.customer,[]);
  groups.get(o.customer).push(o);
 }
 let state=Object.hasOwn(status,params.get('state'))?params.get('state'):'';
 if(!people){
  if(['due','paid','none'].includes(params.get('payment')))payment.value=params.get('payment');
  const labels={'':t('All','الكل'),pending:t('Pending','بانتظار الاعتماد'),changes:t('Changes','تعديلات'),approved:status.approved};
  states.innerHTML=Object.entries(labels).map(([key,label])=>
   `<button type="button" data-state="${key}" title="${status[key]||back}">${label} <span></span></button>`).join('');
  states.onclick=e=>{
   const btn=e.target.closest('[data-state]');
   if(btn){state=btn.dataset.state;filter()}
  };
  payment.onchange=filter;
 }
 function filter(){
  listQuery=search.value;
  const term=searchText(listQuery);
  const byNumber=o=>searchText('#'+o.number).includes(term);
  const matches=new Set(data.customers.filter(c=>matchesCustomer(c,term)).map(c=>c.id));
  let results;
  if(people){
   results=data.customers.filter(c=>matches.has(c.id)||groups.get(c.id)?.some(byNumber));
   list.innerHTML=results.map(c=>customerRow(c,groups.get(c.id)||[])).join('');
  }else{
   const subset=all.filter(o=>(!term||byNumber(o)||!customer&&matches.has(o.customer))&&
    (!payment.value||paymentState(o)===payment.value));
   for(const btn of states.children){
    const key=btn.dataset.state;
    btn.setAttribute('aria-pressed',String(key===state));
    btn.querySelector('span').textContent=count(key?subset.filter(o=>o.state===key).length:subset.length);
   }
   for(const [key,value] of [['state',state],['payment',payment.value]]){
    if(value)params.set(key,value);else params.delete(key);
   }
   const query=params.size?'?'+params:'';
   if(query!==location.search)history.replaceState(history.state,'',location.pathname+query);
   results=state?subset.filter(o=>o.state===state):subset;
   list.innerHTML=results.map(orderRow).join('');
  }
  const due=people||customer?0:balance(results);
  $('#matchCount').textContent=(people?deskLabels.customers:deskLabels.orders)+' · '+count(results.length)+
   (due?'   /   '+deskLabels.due+' '+money(due):'');
  $('#clearList').hidden=!term&&(people||!state&&!payment.value);
  if(!results.length)list.innerHTML=`<p class="deskEmpty">${people?t('No customers found.','لم يتم العثور على عملاء.'):t('No orders found.','لم يتم العثور على طلبات.')}</p>`;
 }
 $('#clearList').onclick=()=>{search.value='';state='';if(payment)payment.value='';filter();search.focus()};
 search.oninput=filter;
 filter();
 const refresh=()=>load();
 if(customer)$('#editCustomer').onclick=()=>editCustomer(customer,refresh);
 else $('#newCustomer').onclick=newCustomer;
 $('#newOrder').onclick=()=>edit(null,customer?.id);
 list.onclick=async e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  const key=btn.dataset;
  if(key.editCustomer)return editCustomer(customerById(key.editCustomer),refresh);
  if(key.customer)return edit(null,key.customer);
  const source=all.find(o=>o.id===(key.order||key.share));
  if(!source)return;
  try{
   if(key.order){
    lastOrder=source.id;returnY=window.scrollY;
    await load(source.id,true);
    $('#back')?.focus({preventScroll:true});
   }else await quickShare(source,key.action,btn);
  }catch(error){message(error.message)}
 };
 if(lastOrder){
  const row=Array.from(list.querySelectorAll('[data-order]')).find(b=>b.dataset.order===lastOrder);
  if(row){window.scrollTo(0,returnY);row.focus({preventScroll:true})}
  lastOrder='';
 }
}
function customerRow(c,orders){
 const owing=balance(orders);
 const latest=orders[0];
 return `<article class="customerRow">
 <a href="${deskUrl('customers',c.id)}"><span class="customerInfo"><strong><bdi>${esc(c.name)}</bdi></strong>
 <small><bdi>${esc(c.contact)||t('No contact saved','لا توجد بيانات اتصال')}</bdi></small></span>
 <span class="customerActivity"><strong>${deskLabels.orders} · ${count(orders.length)}</strong>
 <small>${latest?orderDay.format(latest.updated):t('No orders yet','لا توجد طلبات بعد')}</small></span>
 <span class="customerDue">${owing?`${deskLabels.due} <bdi>${money(owing)}</bdi>`:''}</span>
 <span class="historyLink">${deskLabels.history} ${reviewIcon(ar?'left':'right')}</span></a>
 <div><button type="button" data-edit-customer="${c.id}" aria-label="${editCustomerText} · ${esc(c.name)}">${t('Edit','تعديل')}</button>
 <button type="button" data-customer="${c.id}">+ ${deskLabels.newOrder}</button></div></article>`;
}
function orderRow(o){
 const pay=paymentState(o),ref=esc(o.number);
 const action=(name,icon,text)=>`<button type="button" data-share="${o.id}" data-action="${name}" aria-label="${text} · #${ref}" title="${text}">${reviewIcon(icon)}<span>${text}</span></button>`;
 return `<article class="orderRow"><button class="openOrder" type="button" data-order="${o.id}">
 <span class="orderName"><strong><bdi>${esc(o.name)}</bdi></strong>
 <small><bdi>#${ref}</bdi> · ${orderDay.format(o.updated)}</small></span>
 <span class="orderStatus">${pill(o)}<small>${o.quotation?t('Quotation available','عرض السعر متاح'):itemsOnly}</small></span>
 <span class="orderPrice ${pay}">${pay==='none'?deskLabels.none:
  `<strong>${deskLabels[pay]} <bdi>${money(pay==='due'?o.total-o.paid:o.total)}</bdi></strong>${pay==='due'?`<small>${t('Paid','المدفوع')} <bdi>${money(o.paid)}</bdi> / <bdi>${money(o.total)}</bdi></small>`:''}`}</span>
 ${reviewIcon(ar?'left':'right')}</button>
 <div class="shareTools">${o.expires>Date.now()?
  action('whatsapp','chat',whatsapp)+action('qr','qr',t('QR & PIN','QR ورمز الدخول'))+action('copy','link',t('Copy link','نسخ الرابط')):
  `<button type="button" data-order="${o.id}">${t('Link inactive · View order','الرابط غير نشط · عرض الطلب')} ${reviewIcon(ar?'left':'right')}</button>`}</div></article>`;
}
let shareRequest=0;
async function quickShare(source,action,btn){
 const request=++shareRequest;
 const {id,version}=source;
 btn.disabled=true;
 try{
  const result=await api('access',{id,version,original:restoredLinks.get(source)});
  if(request!==shareRequest||!btn.isConnected||dialog.open)return;
  if(action==='copy'&&result.link){
   try{
    await navigator.clipboard.writeText(approvalUrl(result.link));
    message(t('Link copied. Send the PIN separately.','تم نسخ الرابط. أرسل رمز الدخول بشكل منفصل.'));
    return;
   }catch{ /* The dialog also offers manual copy on restricted browsers. */ }
  }
  if(request===shareRequest&&btn.isConnected&&!dialog.open)share(result.link,result.pin,action==='whatsapp',source);
 }finally{btn.disabled=false}
}
function newCustomer(){
 ask(t('New customer','عميل جديد'),
  field(customerName,'name','','required maxlength="100" dir="auto"')+
  field(customerContact,'contact','','maxlength="150" dir="auto"')+
  button('startOrder',t('Add items & preview in 3D','إضافة قطع ومعاينتها بالأبعاد الثلاثة')),
  save,async f=>{
   const {id}=await api('customer',Object.fromEntries(f));
   location.assign(deskUrl('customers',id));
  });
 $('#startOrder').onclick=()=>{
  const details=Object.fromEntries(new FormData(modal));
  dialog.close();edit(null,'',details);
  $('#edit [name="'+(details.name.trim()?'number':'clientName')+'"]').focus();
 };
}
async function fromEnquiry(id){
 const res=await fetch('/api/admin?id='+encodeURIComponent(id),{cache:'no-store'});
 if(!res.ok)return message(t('Unable to load the enquiry.','تعذر تحميل الاستفسار.'));
 const {enquiry}=await res.json();
 const matches=data.customers.filter(c=>c.contact&&searchText(c.contact)===searchText(enquiry.email));
 edit(null,matches.length===1?matches[0].id:'',enquiry);
}
function edit(o,customer,prefill){
 reset();
 main.innerHTML=`<div class="editor"><div class="head"><h2>${o?t('Revise order','تعديل الطلب')+' #'+esc(o.number):t('New order','طلب جديد')}</h2>${button('back',cancel)}</div><form id="edit">
 ${o?'<p>'+t('Saving a revision requires new approval.','يتطلب التعديل اعتمادًا جديدًا.')+'</p>':`${customerPicker()}${field(t('Order number','رقم الطلب'),'number','','required maxlength="50" dir="auto"')}`}
 <fieldset class="visibility"><legend>${t('What can this customer see?','ماذا يظهر للعميل؟')}</legend>
 <label><input type="radio" name="mode" value="items" ${!o?.quotation?'checked':''}> ${itemsOnly}</label>
 <p>${t('Prices are optional and stay private. Customers see the designs, quantities and dimensions.','إدخال الأسعار اختياري وتبقى خاصة. يرى العميل التصاميم والكميات والأبعاد.')}</p>
 <label><input type="radio" name="mode" value="quotation" ${o?.quotation?'checked':''}> ${withQuote}</label>
 <p>${t('Prices and payment updates appear only when the customer chooses View quotation.','لا تظهر الأسعار وتحديثات الدفع إلا عندما يختار العميل عرض السعر.')}</p>
 </fieldset>
 <div id="items"></div><div class="bar">${button('add',t('+ Add item','+ إضافة قطعة'))}<button class="primary">${o?t('Save revision','حفظ التعديل'):t('Create order','إنشاء الطلب')}</button></div></form>
 <div id="transfer" hidden><div class="bar"><span id="transferText" role="status"></span>
 ${button('cancelTransfer',t('Cancel upload','إلغاء الرفع'))}</div><progress max="1" value="0" aria-labelledby="transferText"></progress></div></div>`;
 $('#back').onclick=()=>o?review():load().catch(error=>message(error.message));
 const recipient=o?null:bindCustomerPicker({selectedId:customer,prefill});
 const includeQuote=()=>$('#edit').elements.mode.value==='quotation';
 function syncPrices(){
  for(const input of document.querySelectorAll('[name="price"]'))input.required=includeQuote()||o?.paid>0;
 }
 $('.visibility').onchange=syncPrices;
 const form=$('#edit'),ready=new WeakSet(),uploads=new WeakMap();
 const transfer=$('#transfer'),tip=$('#transferText'),meter=transfer.querySelector('progress');
 let active=null;
 function closePreview(){
  if(!active)return;
  active.instance?.dispose();
  active.panel.hidden=true;
  active.panel.replaceChildren();
  active.open.hidden=false;
  active=null;
 }
 releaseDraft=closePreview;
 function bindPreview(el,original){
  const model=el.elements.namedItem('model'),photo=el.elements.namedItem('photo');
  const panel=el.querySelector('.draftPreview'),open=el.querySelector('[data-preview]');
  const help=el.querySelector('.fileIssue');
  function check(){
   for(const input of [model,photo]){
    input.setCustomValidity(fileIssue(input.files[0],input===model));
   }
   help.textContent=model.validationMessage&&model.files.length?model.validationMessage:photo.validationMessage;
   return !help.textContent;
  }
  function show(){
   closePreview();
   const file=model.files[0];
   if(!file&&!original.model||fileIssue(file,true))return;
   open.hidden=true;
   panel.hidden=false;
   const current=active={open,panel};
   panel.innerHTML=`<div class="bar"><strong>${t('3D preview','معاينة ثلاثية الأبعاد')}</strong>
    ${file?`<small>${fileSize(file)}</small>`:''}
    <button type="button" data-close-preview>${t('Close preview','إغلاق المعاينة')}</button></div>
    <div class="stage"><div class="viewport" role="status">${t('Preparing preview…','جارٍ تجهيز المعاينة…')}</div>
    <div class="views" hidden>${viewButtons()}</div></div>
    <small class="draftHint">${t('Drag to rotate. Pinch or scroll to zoom.','اسحب للتدوير. باعد بين إصبعين أو مرّر للتكبير.')}</small>`;
   panel.querySelector('[data-close-preview]').onclick=()=>{closePreview();open.focus()};
   const host=panel.querySelector('.viewport'),views=panel.querySelector('.views');
   current.loading=(async()=>{
    try{
     const v=await import('./interactive/approval-viewer.js');
     if(current!==active)return;
     const bytes=file?await file.arrayBuffer():await api('file',{id:o.id,file:original.model});
     if(current!==active)return;
     const instance=await v.mount(host,bytes,ar,el.item.lighting);
     if(file)ready.add(file);
     if(current!==active)return instance.dispose();
     current.instance=instance;
     lightingControl(panel.querySelector('.stage'),instance,value=>{el.item.lighting=value});
     views.hidden=false;
     views.onclick=e=>{if(e.target.dataset.view)instance.view(e.target.dataset.view)};
    }catch{
     if(current!==active)return;
     host.textContent=t('Preview unavailable. Check the GLB and WebGL support.','تعذّرت المعاينة. تحقق من ملف GLB ودعم WebGL.');
     panel.querySelector('.draftHint').hidden=true;
    }
   })();
  }
  open.hidden=!original.model;
  open.onclick=show;
  model.onchange=()=>{
   if(active?.panel===panel)closePreview();
   el.item.lighting=model.files[0]?undefined:original.lighting;
   check();
   open.hidden=(!model.files[0]&&!original.model)||!!fileIssue(model.files[0],true);
   if(model.files[0]&&!open.hidden)show();
  };
  photo.onchange=check;
  el.querySelector('[data-remove]').onclick=()=>{
   if($('#items').children.length<2)return;
   if(active?.panel===panel)closePreview();
   el.remove();
  };
 }
 function add(i={}){
 const el=document.createElement('fieldset');
 const num='type="number" required min="1" max="100000"';
 el.innerHTML=`<legend>${t('Order item','قطعة الطلب')}</legend><div class="fields">${field(t('Item name','اسم القطعة'),'name',i.name)}
 ${field(t('Quantity','الكمية'),'qty',i.qty||1,'type="number" min="1" max="1000" required')}
 ${field(t('Unit price · QAR','سعر الوحدة · ر.ق'),'price',i.price==null?'':i.price/100,'type="number" min="0" step=".01" max="1000000"')}
 ${Object.entries(dimensions).map(([k,v])=>field(v+' · '+mm,k,i[k],num)).join('')}
 <label class="wide">${t('Material, finish and personalisation','الخامة والتشطيب والتخصيص')}<textarea name="notes" maxlength="1000">${esc(i.notes)}</textarea></label>
 ${field(t('3D design · GLB','التصميم · GLB'),'model','','type="file" accept=".glb" '+(i.model?'':'required'))}
 ${field(t('Reference photo','صورة مرجعية'),'photo','','type="file" accept="image/png,image/jpeg,image/webp"')}
 <small class="wide">${t('Self-contained GLB up to 256 MB. Optional JPG, PNG or WebP up to 20 MB.','ملف GLB مضمّن حتى ٢٥٦ ميغابايت. صورة JPG أو PNG أو WebP اختيارية حتى ٢٠ ميغابايت.')}
 ${o?t('Leave uploads blank to keep existing files.','اترك الحقول فارغة للاحتفاظ بالملفات الحالية.'):t('Select a GLB to preview it before saving.','اختر ملف GLB لمعاينته قبل الحفظ.')}</small></div>
 <p class="fileIssue error" role="alert"></p>
 <div class="draftPreview" hidden></div>
 <div class="bar draftActions"><button type="button" data-preview hidden>${t('Preview in 3D','معاينة ثلاثية الأبعاد')}</button>
 <button type="button" data-remove>${t('Remove item','حذف القطعة')}</button></div>`;
 el.item={...i};
 bindPreview(el,i);
 $('#items').append(el);syncPrices();
 }
 (o?.items||[{}]).forEach(add);$('#add').onclick=()=>add();
 $('#edit').onsubmit=async e=>{
  e.preventDefault();
  if(form.inert)return;
  const stop=new AbortController(),cancelUpload=$('#cancelTransfer');
  const progress=(text,value=0)=>{tip.textContent=text;meter.value=value};
  const backButton=$('#back');
  try{
   const target=recipient?recipient():{};
   const number=form.elements.number?.value;
   const rows=Array.from($('#items').children),items=[];
   form.inert=backButton.disabled=true;
   transfer.hidden=false;
   cancelUpload.hidden=false;
   cancelUpload.onclick=()=>stop.abort();
   transfer.scrollIntoView({block:'nearest'});
   for(const [index,el] of rows.entries()){
    const val=k=>el.elements.namedItem(k).value;
    const item={name:val('name'),notes:val('notes'),qty:+val('qty'),price:val('price')===''?null:Math.round(+val('price')*100),lighting:el.item.lighting};
    for(const k of Object.keys(dimensions))item[k]=+val(k);
    for(const k of ['model','photo']){
     const file=el.elements.namedItem(k).files[0];
     if(!file){item[k]=el.item[k]||'';continue}
     if(uploads.has(file)){item[k]=uploads.get(file);continue}
     const model=k==='model',issue=fileIssue(file,model);
     if(issue)throw Error(issue);
     stop.signal.throwIfAborted();
     if(model){
      progress(t('Checking the 3D design…','جارٍ فحص التصميم…'));
      if(active?.panel===el.querySelector('.draftPreview'))await active.loading;
      if(!ready.has(file)){
       const {validate}=await import('./interactive/approval-viewer.js');
       try{await validate(await file.arrayBuffer());ready.add(file)}
       catch{throw Error(t('Choose a self-contained GLB with visible geometry.','اختر ملف GLB مضمّنًا يحتوي على مجسم.'))}
      }
     }
     const report=value=>progress(
      t('Uploading ','جارٍ رفع ')+(model?t('design','التصميم'):t('photo','الصورة'))+
      ' '+(index+1)+' / '+rows.length+' · '+fileSize(file)+' · '+Math.floor(value*100)+'%',value);
     stop.signal.throwIfAborted();
     report(0);
     item[k]=model?await uploadDesign(file,report,stop.signal):(await api('upload',{},file,{signal:stop.signal})).file;
     uploads.set(file,item[k]);
    }
    items.push(item);
   }
   stop.signal.throwIfAborted();
   cancelUpload.hidden=true;
   progress(t('Saving order…','جارٍ حفظ الطلب…'),1);
   const result=await api(o?'revise':'create',{items,quotation:includeQuote(),id:o?.id,version:o?.version,...target,number});
   await load(result.id,!o);if(result.pin&&order?.id===result.id)share(result.link,result.pin);
  }catch(err){
   message(stop.signal.aborted?t('Upload cancelled. Your draft is still here.','تم إلغاء الرفع. بقيت مسودة الطلب محفوظة هنا.'):
    err instanceof TypeError?t('Upload interrupted. Try again.','انقطع الرفع. حاول مرة أخرى.'):err.message);
  }finally{
   form.inert=backButton.disabled=false;
   transfer.hidden=true;
  }
 };
}
let qrStyle='blue';
const restoredLinks=new WeakMap();
const whatsapp=t('WhatsApp','واتساب'),qrHeading=t('QR code & PIN','رمز QR ورمز الدخول');
function shareWhatsApp(url,pin,backToCode,source){
 const customer=customerById(source.customer);
 const saved=whatsappNumber(customer?.contact);
 ask(whatsapp,`<p><strong><bdi>#${esc(source.number)}</bdi></strong> · <bdi>${esc(source.name)}</bdi></p>
 <label>${t('Customer’s WhatsApp number','رقم واتساب العميل')}
 <input type="tel" dir="ltr" id="phone" inputmode="tel" maxlength="32" autocomplete="off" placeholder="+974" value="${saved?'+'+saved:''}" aria-describedby="recipient"></label>
 <div class="bar recipient"><small id="recipient" aria-live="polite"></small>
 <button id="changePhone" type="button" hidden>${t('Change','تغيير')}</button></div>
 <p>${t('Send the link in WhatsApp, then return here to send the PIN separately. Review each message before sending.','أرسل الرابط في واتساب ثم عُد إلى هنا لإرسال رمز الدخول بشكل منفصل. راجع كل رسالة قبل إرسالها.')}</p>
 <div class="drafts">${button('waLink',t('1 · Approval link','١ · رابط الاعتماد'))}
 ${button('waPin',t('2 · Login PIN','٢ · رمز الدخول'))}</div>
 <div class="actions">${button('showCode',qrHeading)}</div>`);
 dialog.scrollTop=0;
 const phone=$('#phone'),change=$('#changePhone'),recipient=$('#recipient'),error=modal.querySelector('.error');
 function checkPhone(){
  const number=whatsappNumber(phone.value);
  error.textContent='';
  phone.removeAttribute('aria-invalid');
  recipient.textContent=number?t('To ','إلى ')+'\u2066+'+number+'\u2069':t('8 digits for Qatar, or include the country code.','٨ أرقام لقطر أو أضف رمز الدولة.');
 }
 phone.oninput=checkPhone;checkPhone();
 change.onclick=()=>{phone.readOnly=false;change.hidden=true;phone.select();phone.focus()};
 for(const [id,kind] of [['waLink','link'],['waPin','pin']]){
  $('#'+id).onclick=()=>{
   const number=whatsappNumber(phone.value);
   if(!number){
    error.textContent=t('Enter a valid WhatsApp number.','أدخل رقم واتساب صحيحًا.');
    phone.setAttribute('aria-invalid','true');phone.focus();return;
   }
   // Keep the second draft addressed to the same number unless deliberately edited.
   phone.value='+'+number;phone.readOnly=true;change.hidden=false;
   window.open(whatsappDraft(phone.value,kind,kind==='link'?url:pin,ar),'_blank','noopener,noreferrer');
  };
 }
 $('#showCode').onclick=backToCode;
 (saved?$('#waLink'):phone).focus({preventScroll:true});
}
function approvalUrl(token){
 const origin=location.hostname==='fidukaan.fidukaan.workers.dev'?'https://fidukaan.com':location.origin;
 return origin+'/site/approvals?lang='+(ar?'ar':'en')+'#'+token;
}
function share(token,pin,viaWhatsApp=false,source=order){
 const url=approvalUrl(token);
 const number=source.number,expiry=source.expires;
 const expires=new Intl.DateTimeFormat(ar?'ar-QA':'en-GB',{dateStyle:'medium',timeZone:'Asia/Qatar'}).format(expiry);
 const openDrafts=()=>shareWhatsApp(url,pin,()=>share(token,pin,false,source),source);
 if(token&&viaWhatsApp)return openDrafts();
 const designs=[['blue',t('Cobalt','أزرق')],['maroon',t('Maroon','عنابي')],['ink',t('Ink','أسود')]];
 const zoomIn=t('Enlarge','تكبير'),zoomOut=t('Back to options','العودة للخيارات');
 const preview=t('Preview card','معاينة البطاقة'),rawCode=t('Show QR','عرض الرمز');
 ask(viaWhatsApp?whatsapp:qrHeading,`<div class="qrInfo"><strong><bdi>#${esc(number)}</bdi></strong> · ${source.quotation?withQuote:itemsOnly}
 <small>${t('Link expires','تنتهي صلاحية الرابط في')} ${expires}</small></div>
 ${token?`<div class="designs" role="group" aria-label="${t('QR design','تصميم الرمز')}">${designs.map(([id,name])=>`<button type="button" data-design="${id}" aria-pressed="${qrStyle===id}">${name}</button>`).join('')}</div>
 <button type="button" id="zoomQr" aria-pressed="false" aria-label="${zoomIn}">
 <canvas id="qr" role="img" aria-label="${t('Customer link QR code','رمز QR لرابط العميل')}"></canvas>
 <img id="cardImage" alt="${t('Design review card with QR code','بطاقة مراجعة التصميم مع رمز QR')}" hidden></button>
 <div class="previewActions">${button('enlarge',zoomIn)}<button type="button" id="previewCard" hidden>${preview}</button></div>
 <div class="actions qrFiles">
 <a class="btn" id="download" hidden download="DUKAAN-approval.png">${t('Save QR','حفظ الرمز')}</a>
 <a class="btn" id="downloadCard" hidden download="DUKAAN-card.png">${t('Save card','حفظ البطاقة')}</a>
 ${navigator.share?button('nativeShare',t('Share','مشاركة')):''}</div>
 <div class="copyRow"><input id="share" aria-label="URL" dir="ltr" readonly value="${esc(url)}">
 ${button('copy',t('Copy link','نسخ الرابط'),true)}</div>
 <button type="button" id="waShare">${t('Share via WhatsApp','مشاركة عبر واتساب')}</button>`:
 `<label>${t('Paste the original customer link to restore sharing','ألصق رابط العميل الأصلي لاستعادة المشاركة')}<input id="original" dir="ltr" type="url" autocomplete="off"></label>
 <div class="actions">${button('restore',viaWhatsApp?whatsapp:t('Show QR','عرض الرمز'))}</div>`}
 <div class="pinblock">
 <div class="bar"><strong>${t('Customer PIN','رمز دخول العميل')}</strong>${button('reveal',t('Show PIN','إظهار الرمز'))}</div>
 <output id="digits" dir="ltr"></output>
 <small>${t('Send the PIN separately. The QR code and link do not include it.','أرسل رمز الدخول بشكل منفصل، فهو غير مضمن في الرابط أو رمز QR.')}</small></div>`);
 dialog.scrollTop=0;
 const reveal=$('#reveal'),digits=$('#digits');
 reveal.onclick=()=>{
  const visible=!!digits.textContent;
  digits.textContent=visible?'':pin;
  reveal.textContent=visible?t('Show PIN','إظهار الرمز'):t('Hide PIN','إخفاء الرمز');
 };
 if(!token){
  $('#restore').onclick=async()=>{
   try{
    const original=$('#original').value.trim().split('#')[1],restore=$('#restore');
    if(!original)throw Error(errors.mismatch);
    const result=await api('access',{id:source.id,version:source.version,original});
    if(!restore.isConnected||!dialog.open)return;
    restoredLinks.set(source,result.link);
    share(result.link,result.pin,viaWhatsApp,source);
   }catch(err){modal.querySelector('.error').textContent=err.message}
  };
  return;
 }
 $('#waShare').onclick=openDrafts;
 const zoom=$('#zoomQr'),download=$('#download'),card=$('#downloadCard'),error=modal.querySelector('.error');
 const image=$('#cardImage'),previewBtn=$('#previewCard'),enlarge=$('#enlarge');
 previewBtn.onclick=()=>{
  image.hidden=!image.hidden;
  $('#qr').hidden=!image.hidden;
  previewBtn.textContent=image.hidden?preview:rawCode;
 };
 enlarge.onclick=()=>{zoom.click();zoom.focus({preventScroll:true})};
 zoom.onclick=()=>{
  const expanded=zoom.getAttribute('aria-pressed')==='false';
  zoom.setAttribute('aria-pressed',String(expanded));
  zoom.setAttribute('aria-label',expanded?zoomOut:zoomIn);
  enlarge.textContent=expanded?zoomOut:zoomIn;
  dialog.scrollTop=0;
 };
 let render=0;
 async function showDesign(style){
  qrStyle=style;
  const current=++render;
  for(const btn of modal.querySelectorAll('[data-design]'))btn.setAttribute('aria-pressed',String(style===btn.dataset.design));
  download.hidden=card.hidden=previewBtn.hidden=true;error.textContent='';zoom.disabled=enlarge.disabled=true;
  const showCard=!image.hidden;
  image.hidden=true;zoom.querySelector('canvas').hidden=false;
  previewBtn.textContent=preview;
  const canvas=document.createElement('canvas');
  try{
   const {drawQR,reviewCard}=await import('./interactive/approval-qr.js');
   const png=await drawQR(canvas,url,style);
   if(!zoom.isConnected||current!==render)return;
   const prev=zoom.querySelector('canvas');
   canvas.id='qr';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',prev.getAttribute('aria-label'));
   prev.replaceWith(canvas);
   zoom.hidden=false;zoom.disabled=enlarge.disabled=false;
   download.href=png;download.hidden=false;
   const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Qatar'}).format(expiry);
   const print=await reviewCard(canvas,number,date,style);
   if(!zoom.isConnected||current!==render)return;
   card.href=image.src=print;card.hidden=previewBtn.hidden=false;
   if(showCard)previewBtn.click();
  }catch{
   if(!zoom.isConnected||current!==render)return;
   zoom.hidden=download.hidden;
   error.textContent=download.hidden?t('QR unavailable. Copy the private link instead.','تعذّر إنشاء رمز QR. انسخ الرابط الخاص.'):t('Card unavailable. You can still save the QR.','تعذّر إنشاء البطاقة. يمكنك حفظ الرمز.');
  }
 }
 for(const btn of modal.querySelectorAll('[data-design]'))btn.onclick=()=>showDesign(btn.dataset.design);
 showDesign(qrStyle);
 if($('#nativeShare'))$('#nativeShare').onclick=async()=>{
  try{await navigator.share({title:t('DUKAAN design review','مراجعة تصميم دكان'),url})}
  catch(e){if(e.name!=='AbortError')$('#share')?.select()}
 };
 $('#copy').onclick=async()=>{$('#share').select();try{await navigator.clipboard.writeText(url);$('#copy').textContent=t('Copied','تم النسخ')}catch{document.execCommand('copy')}};
}
function lockReview(){
 reset();order=null;seen.clear();session='';clearTimeout(lockTimer);
 if(dialog.open)dialog.close();
 modal.replaceChildren();
 main.innerHTML=`<form id="unlock">
 <p class="eyebrow">${t('Private order','طلب خاص')}</p>
 <h1>${t('Enter your PIN','أدخل رمز الدخول')}</h1>
 <p class="note">${t('Use the six digits DUKAAN sent separately with your order.','أدخل الرمز المكوّن من ستة أرقام الذي أرسلته دكان بشكل منفصل.')}</p>
 <label>${t('Customer PIN','رمز دخول العميل')}<input dir="ltr" type="password" id="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="6" minlength="6" required></label>
 <p class="error" role="alert"></p>
 <button class="primary">${t('View order','عرض الطلب')}</button></form>`;
 $('#unlock').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget,submit=form.querySelector('button');
  const pin=$('#pin').value.replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15));
  submit.disabled=true;
  try{
   const response=await api('unlock',{pin});
   session=response.session;
   lockTimer=setTimeout(lockReview,30*60*1000);
   await load();
  }catch(err){
   form.querySelector('.error').textContent=err.message;
   form.querySelector('input').select();
  }finally{submit.disabled=false}
 };
}
function summary(o,q){
 const row=(label,amount)=>'<div class="line"><span>'+label+'</span><strong>'+money(amount)+'</strong></div>';
 if(q.total==null)return '<p class="note">'+t('Some items have no price yet.','بعض القطع بدون سعر بعد.')+'</p>';
 const state=q.paid===q.total?t('Paid in full','مدفوع بالكامل'):q.paid?t('Part paid','مدفوع جزئيًا'):t('Awaiting payment','بانتظار الدفع');
 return `<div class="block"><div class="bar"><h3>${t('Order summary','ملخص الطلب')}</h3><small>${state}</small></div>
 ${o.items.map((x,j)=>row(esc(x.name)+'<br><small>'+x.qty+' × '+money(q.prices[j])+'</small>',x.qty*q.prices[j])).join('')}
 ${row(t('Total','الإجمالي'),q.total)}${row(t('Paid','المدفوع'),q.paid)}${row(t('Balance due','المتبقي'),q.total-q.paid)}
 ${q.payments?.length?'<h3 class="block">'+t('Payment updates','تحديثات الدفع')+'</h3>'+q.payments.slice().reverse().map(h=>'<div class="line"><small>'+date(h.date)+'</small><strong>'+esc(h.note)+'</strong></div>').join(''):''}</div>`;
}
function reviewIcon(name){
 const shapes={
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
  chat:'M4 17a9 9 0 1 1 3 3L2 22ZM8 8l2 2-1 1q1 3 4 4l1-1 2 2q-2 3-6-1t-2-7Z',
  qr:'M3 3h6v6H3ZM15 3h6v6h-6ZM3 15h6v6H3ZM15 15h2v2h-2ZM21 14v4m-7 3h4m3 0h.1',
  link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  cube:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
  photo:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 17l5-5 4 4 4-5 5 6M13 8a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  close:'M5 5l14 14M19 5 5 19',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
  reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  lock:'M7 10V7a5 5 0 0 1 10 0v3m-12 0h14v11H5ZM12 14v3',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M6 9l6 6 6-6',
  quote:'M6 3h12v18l-3-2-3 2-3-2-3 2ZM9 8h6M9 12h5',
  angles:'M3 12a9 4.5 0 1 1 9 4.5M3 8v4h4M12 5v14'
 };
 return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${shapes[name]}"/></svg>`;
}
function iconButton(id,icon,label){
 return `<button type="button" id="${id}" title="${label}" aria-label="${label}">${reviewIcon(icon)}</button>`;
}
function mediaMarkup(){
 const angle=t('Angles','الزوايا');
 return `<div class="mediaSlot"><section class="proofMedia" aria-label="${t('Design preview','معاينة التصميم')}">
  <div class="mediaTop">
   <div class="mediaSwitch" role="group" aria-label="${t('Preview mode','طريقة العرض')}">
    <button type="button" id="modelMode" aria-pressed="true">${reviewIcon('cube')}${t('3D','ثلاثي الأبعاد')}</button>
    <button type="button" id="photo" aria-pressed="false">${reviewIcon('photo')}${t('Image','صورة')}</button>
   </div>
   <button type="button" id="expandPreview" aria-haspopup="dialog">${reviewIcon('expand')}${t('Full screen','ملء الشاشة')}</button>
  </div>
  <div class="viewport">
   <div class="mediaSurface" id="modelSurface" role="status">${t('Loading design…','جارٍ تحميل التصميم…')}</div>
   <div class="mediaSurface" id="imageSurface" role="status" aria-hidden="true">${t('Loading image…','جارٍ تحميل الصورة…')}</div>
  </div>
  <div class="mediaControls">
   <label class="anglePicker">${reviewIcon('angles')}<span>${angle}</span>${reviewIcon('down')}
    <select id="angle" aria-label="${t('View angle','زاوية العرض')}" disabled>
     <option value="" disabled>${angle}</option>
     ${Object.entries(viewLabels).filter(([k])=>k!=='reset').map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}
    </select>
   </label>
   <small id="photoSource" hidden></small>
   <div class="scaleTools">
    ${iconButton('smaller','minus',t('Zoom out','تصغير'))}
    ${iconButton('larger','plus',t('Zoom in','تكبير'))}
    ${iconButton('restoreView','reset',viewLabels.reset)}
   </div>
  </div>
 </section></div>`;
}
function photoControls(surface,img){
 let zoom=1,x=0,y=0,start,lastTap;
 const fingers=new Map();
 function paint(){
  const scale=Math.min(surface.clientWidth/img.naturalWidth,surface.clientHeight/img.naturalHeight);
  const dx=Math.max(0,(scale*img.naturalWidth*zoom-surface.clientWidth)/2);
  const dy=Math.max(0,(scale*img.naturalHeight*zoom-surface.clientHeight)/2);
  x=Math.max(-dx,Math.min(dx,x));y=Math.max(-dy,Math.min(dy,y));
  img.style.transform=`translate(${x}px,${y}px) scale(${zoom})`;
  surface.classList.toggle('magnified',zoom>1);
 }
 function change(value,cx=0,cy=0){
  const next=Math.min(5,Math.max(1,value));
  x=cx+(x-cx)*next/zoom;y=cy+(y-cy)*next/zoom;zoom=next;paint();
 }
 const info=()=>{
  const [a,b=a]=fingers.values(),rect=surface.getBoundingClientRect();
  return {cx:(a.x+b.x-rect.left-rect.right)/2,cy:(a.y+b.y-rect.top-rect.bottom)/2,
   distance:Math.hypot(b.x-a.x,b.y-a.y)};
 };
 surface.onpointerdown=e=>{
  if(e.button!==0)return;
  surface.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId,e);
  start=info();
  if(fingers.size!==1){lastTap=null;return}
  if(lastTap&&e.timeStamp-lastTap.timeStamp<310&&Math.hypot(e.x-lastTap.x,e.y-lastTap.y)<22){
   change(zoom>1?1:2.5,start.cx,start.cy);lastTap=null;
  }else lastTap=e;
 };
 surface.onpointermove=e=>{
  if(!fingers.has(e.pointerId))return;
  if(lastTap&&Math.hypot(e.x-lastTap.x,e.y-lastTap.y)>7)lastTap=null;
  fingers.set(e.pointerId,e);
  const next=info();
  x+=next.cx-start.cx;y+=next.cy-start.cy;
  if(start.distance>0&&next.distance>0)change(zoom*next.distance/start.distance,next.cx,next.cy);
  else paint();
  start=next;
 };
 surface.onlostpointercapture=e=>{
  fingers.delete(e.pointerId);start=fingers.size?info():null;
 };
 surface.onkeydown=e=>{
  switch(e.key){
   case '+':case '=':change(zoom*1.35);break;
   case '-':change(zoom/1.35);break;
   case 'Home':change(1);break;
   case 'ArrowRight':x-=40;break;
   case 'ArrowLeft':x+=40;break;
   case 'ArrowUp':y+=40;break;
   case 'ArrowDown':y-=40;break;
   default:return;
  }
  e.preventDefault();paint();
 };
 const observer=new ResizeObserver(paint);observer.observe(surface);
 return {zoom:factor=>change(zoom*factor),reset:()=>change(1),dispose:()=>observer.disconnect()};
}
// Move the same stage into a viewport-sized modal so zoom, rotation and
// the selected image survive expansion, including browsers without fullscreen.
function bindExpansion(stage,title){
 const container=stage.parentNode,expand=$('#expandPreview'),original=expand.innerHTML;
 const box=document.createElement('div');
 box.id='reviewLightbox';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label',title);
 const background=[$('header'),main,$('#message')];
 let returnY;
 function close(){
  if(!box.isConnected)return;
  if(document.fullscreenElement===box)document.exitFullscreen().catch(()=>{});
  for(const el of background)el.inert=false;
  container.append(stage);container.style.height='';expand.innerHTML=original;expand.setAttribute('aria-haspopup','dialog');
  box.remove();
  document.documentElement.classList.remove('reviewExpanded');
  window.scrollTo(0,returnY);
  expand.focus({preventScroll:true});
 }
 // Keep the order and its approval actions outside the fullscreen element.
 box.onfullscreenchange=()=>{if(!document.fullscreenElement)close()};
 box.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();close();return}
  if(e.key!=='Tab')return;
  const focusable=Array.from(box.querySelectorAll('button:enabled,select:enabled,[tabindex="0"]'))
    .filter(el=>!el.closest('[hidden],[inert]')&&el.getClientRects().length);
  if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable.at(-1).focus()}
  else if(!e.shiftKey&&document.activeElement===focusable.at(-1)){e.preventDefault();focusable[0].focus()}
 };
 expand.onclick=()=>{
  if(box.isConnected)return close();
  returnY=window.scrollY;
  container.style.height=container.offsetHeight+'px';
  document.body.append(box);box.append(stage);
  for(const el of background)el.inert=true;
  expand.removeAttribute('aria-haspopup');
  expand.innerHTML=reviewIcon('close')+t('Close','إغلاق');
  document.documentElement.classList.add('reviewExpanded');
  expand.focus({preventScroll:true});
  if(document.fullscreenEnabled&&box.requestFullscreen&&!document.fullscreenElement){
   box.requestFullscreen({navigationUI:'hide'}).catch(()=>{ /* Keep the full-window view. */ });
  }
 };
 return close;
}
function lightingControl(anchor,viewer,change,save){
 const {min,max,standard}=viewer.lightingRange;
 const format=new Intl.NumberFormat(ar?'ar-QA':'en',{style:'percent'});
 const panel=document.createElement('div');
 panel.className='modelLighting';
 panel.innerHTML=`<label>${reviewIcon('sun')}${t('Lighting','الإضاءة')}
  <input data-lighting type="range" min="${min}" max="${max}" step="1" value="${viewer.lighting}">
  <bdi aria-hidden="true"></bdi></label>
  <button type="button" data-light-default>${t('Default','الافتراضي')}</button>
  ${save?`<button type="button" data-save-lighting class="primary">${t('Save lighting','حفظ الإضاءة')}</button>`:
   `<small>${t('Saves with the order','تُحفظ مع الطلب')}</small>`}`;
 const slider=panel.querySelector('input'),value=panel.querySelector('bdi');
 const restore=panel.querySelector('[data-light-default]'),submit=panel.querySelector('[data-save-lighting]');
 let saved=viewer.lighting,saving=false;
 function sync(){
  value.textContent=format.format(viewer.lighting/100);
  slider.setAttribute('aria-valuetext',value.textContent);
  slider.disabled=saving;
  restore.disabled=saving||viewer.lighting===standard;
  if(submit)submit.disabled=saving||viewer.lighting===saved;
 }
 slider.oninput=()=>{
  viewer.setLighting(slider.valueAsNumber);
  change(viewer.lighting);
  sync();
 };
 restore.onclick=()=>{slider.value=standard;slider.oninput();slider.focus()};
 if(submit)submit.onclick=async()=>{
  saving=true;sync();
  try{
   await save(viewer.lighting);
   saved=viewer.lighting;
   if(panel.isConnected)message(t('Lighting saved for this item.','تم حفظ إضاءة هذه القطعة.'));
  }catch(error){message(error.message)}
  finally{saving=false;sync()}
 };
 sync();anchor.after(panel);
 return panel;
}
function mountReviewMedia(i,id,onReady){
 const stage=$('.proofMedia'),host=$('#modelSurface'),image=$('#imageSurface');
 const slot=stage.parentElement,o=order,index=selected;
 const help=$('.mediaHelp'),modelHelp=help.textContent;
 const toggle=$('#photo'),model=$('#modelMode'),angle=$('#angle'),source=$('#photoSource');
 const controls=stage.querySelectorAll('.scaleTools button');
 const stop=new AbortController(),fetchFile=file=>api('file',{id,file},null,{signal:stop.signal});
 const endExpansion=bindExpansion(stage,i.name);
 let viewer,photo,imageUrl,lightPanel,loading=false,imageMode=false,failed=false;
 function invalidateSnapshot(){
  if(i.photo||!photo)return;
  photo.dispose();photo=null;image.replaceChildren();
  URL.revokeObjectURL(imageUrl);imageUrl=null;
 }
 async function saveLighting(lighting){
  const result=await api('lighting',{id,version:o.version,index,model:i.model,lighting});
  i.lighting=result.lighting;
  o.version=result.version;
 }
 function updateTools(){
  if(lightPanel)lightPanel.hidden=imageMode||(!i.photo&&loading);
  for(const control of controls)control.disabled=imageMode?!photo:!viewer;
  angle.disabled=!viewer;
  angle.parentNode.hidden=imageMode;source.hidden=!imageMode;
  source.textContent=i.photo?t('Reference image','الصورة المرجعية'):t('3D snapshot','لقطة من المجسم');
 }
 function mode(showImage){
  imageMode=showImage;
  help.textContent=showImage?t('Pinch to zoom · Drag to pan','باعد بين إصبعين للتكبير · اسحب للتحريك'):modelHelp;
  for(const [surface,btn,active] of [[host,model,!showImage],[image,toggle,showImage]]){
   surface.setAttribute('aria-hidden',String(!active));
   surface.inert=!active;btn.setAttribute('aria-pressed',String(active));
  }
  updateTools();
  if(showImage&&!photo)loadPhoto();
 }
 function problem(surface,text,retry){
  const label=document.createElement('p');label.textContent=text;
  const again=document.createElement('button');again.type='button';
  again.textContent=t('Retry','إعادة المحاولة');again.onclick=retry;
  surface.replaceChildren(label,again);
 }
 async function loadPhoto(){
  if(loading||stop.signal.aborted)return;
  if(!i.photo&&!viewer){
   if(failed)return problem(image,t('The model could not load for this snapshot.','تعذّر تحميل المجسم لإنشاء اللقطة.'),loadModel);
   image.textContent=t('Preparing a still from the 3D model…','جارٍ تجهيز لقطة من المجسم…');
   return;
  }
  loading=true;
  image.textContent=t('Loading image…','جارٍ تحميل الصورة…');
  try{
   const blob=i.photo?new Blob([await fetchFile(i.photo)],{type:'image/'+i.photo.split('.').pop().replace('jpg','jpeg')}):await viewer.snapshot();
   if(stop.signal.aborted)return;
   imageUrl=URL.createObjectURL(blob);
   const img=new Image();img.draggable=false;img.alt=i.name;img.src=imageUrl;
   await img.decode();
   if(stop.signal.aborted)return;
   image.replaceChildren(img);image.tabIndex=0;
   image.setAttribute('aria-label',t('Zoom with + and −. Use arrow keys to pan.','استخدم + و − للتكبير والتصغير والأسهم للتحريك.'));
   photo=photoControls(image,img);
  }catch{
   if(stop.signal.aborted)return;
   if(imageUrl)URL.revokeObjectURL(imageUrl);
   problem(image,t('Image could not load.','تعذّر تحميل الصورة.'),loadPhoto);
  }finally{loading=false;updateTools()}
 }
 async function loadModel(){
  failed=false;
  host.textContent=t('Loading design…','جارٍ تحميل التصميم…');
  if(imageMode&&!i.photo)image.textContent=host.textContent;
  try{
   const [v,bytes]=await Promise.all([import('./interactive/approval-viewer.js'),fetchFile(i.model)]);
   if(stop.signal.aborted)return;
   const instance=await v.mount(host,bytes,ar,i.lighting);
   if(stop.signal.aborted)return instance.dispose();
   viewer=instance;
   if(admin)lightPanel=lightingControl(slot,viewer,invalidateSnapshot,saveLighting);
   updateTools();onReady();
   if(imageMode&&!i.photo)loadPhoto();
  }catch{
   if(stop.signal.aborted)return;
   failed=true;
   problem(host,t('3D preview unavailable.','المعاينة ثلاثية الأبعاد غير متاحة.'),loadModel);
   if(imageMode&&!i.photo)loadPhoto();
  }
 }
 angle.onchange=()=>{viewer?.view(angle.value);angle.parentNode.querySelector('span').textContent=viewLabels[angle.value]};
 function clearAngle(){angle.value='';angle.parentNode.querySelector('span').textContent=t('Angles','الزوايا')}
 host.onpointerdown=clearAngle;
 host.onkeydown=e=>{if(e.key.startsWith('Arrow')||e.key==='Home')clearAngle()};
 toggle.onclick=()=>mode(true);model.onclick=()=>mode(false);
 $('#smaller').onclick=()=>(imageMode?photo:viewer)?.zoom(1/1.28);
 $('#larger').onclick=()=>(imageMode?photo:viewer)?.zoom(1.28);
 $('#restoreView').onclick=()=>{if(imageMode)photo?.reset();else{viewer?.view('reset');clearAngle()}};
 mode(false);loadModel();
 return ()=>{
  stop.abort();endExpansion();viewer?.dispose();photo?.dispose();
  if(imageUrl)URL.revokeObjectURL(imageUrl);
 };
}
function reviewTitle(o,i){
 const title=`<h1 dir="auto">${esc(i.name)}</h1>`;
 const arrows=o.items.length<2?'':`<div class="itemArrows">
  ${iconButton('itemBefore',ar?'right':'left',t('Previous item','القطعة السابقة'))}
  <bdi>${selected+1} / ${o.items.length}</bdi>
  ${iconButton('itemAfter',ar?'left':'right',t('Next item','القطعة التالية'))}
 </div>`;
 return `<div class="customerMeta"><div>
  <span>${t('Order','طلب')} <bdi>#${esc(o.number)}</bdi> · ${t('Rev.','النسخة')} ${o.revision}</span>
  <bdi>${esc(o.name)}</bdi></div>${pill(o)}</div>
  <div class="itemHeading">${title}${arrows}</div>`;
}
function orderUpdates(o){
 const title=t('Order updates','تحديثات الطلب');
 const header=admin?`<h3>${title}</h3>`:`<small>${t('Activity','سجل الطلب')}</small>`;
 const body=`<div class="bar">${header}${button('refresh',t('Refresh','تحديث'))}</div><div class="history">${o.history.slice().reverse().map(h=>`<div class="line"><strong>${eventNames[h.event]} · ${h.revision}</strong><small>${date(h.date)}</small>${h.note?'<p>'+esc(h.note)+'</p>':''}</div>`).join('')}</div>`;
 return admin?`<div class="block">${body}</div>`:`<details class="reviewUpdates"><summary>${title}${reviewIcon('down')}</summary>${body}</details>`;
}
function review(){
 reset();const o=order,i=o.items[selected],id=o.id;
 const line=(l,v)=>'<div class="line"><span>'+l+'</span><strong>'+v+'</strong></div>';
 const canApprove=!admin&&o.state==='pending';
 main.classList.toggle('reviewPage',!admin);
 main.classList.toggle('needsDecision',canApprove);
 main.innerHTML=`${admin?'<div class="toolbar">'+button('back',back)+'</div>':''}
 ${!admin?reviewTitle(o,i):`<div class="head"><div><div class="eyebrow">${t('Order','الطلب')} #${esc(o.number)} · ${t('Revision','النسخة')} ${o.revision}</div><h1>${esc(o.name)}</h1></div>${pill(o)}</div>`}
 ${admin?`<div class="row customerTools"><bdi>${esc(customerById(o.customer)?.contact)}</bdi>
 <a class="btn" href="${deskUrl('customers',o.customer)}">${deskLabels.history}</a>
 ${button('editCustomer',editCustomerText)}
 ${o.canReassign?button('changeCustomer',t('Change customer','تغيير العميل')):''}</div>`:''}
 <div class="split"><div>
 ${admin?`<div class="tabs">${o.items.map((x,j)=>`<button data-index="${j}" aria-pressed="${j===selected}">${j+1} · ${esc(x.name)}</button>`).join('')}</div>
 `:''}
 ${mediaMarkup()}
 <p class="mediaHelp">${t('Drag to rotate · Pinch to zoom','اسحب للتدوير · باعد بين إصبعين للتكبير')}</p>
 </div><aside>${admin?`<h2>${esc(i.name)}</h2><p class="note">${esc(i.notes)}</p>`:''}
 <div class="dims">${Object.entries(dimensions).map(([k,v])=>`<div><small>${v}</small><strong>${i[k]} <span>${mm}</span></strong></div>`).join('')}
 ${admin?'':`<div><small>${t('Qty','الكمية')}</small><strong>${i.qty}</strong></div>`}</div>
 ${admin?line(t('Quantity','الكمية'),i.qty):i.notes?`<p dir="auto" class="note productNote">${esc(i.notes)}</p>`:''}
 ${admin?`<div class="line"><span>${t('Customer view','عرض العميل')}</span><strong>${o.quotation?withQuote:itemsOnly}</strong>${o.total!==null?button('visibility',o.quotation?t('Hide quotation','إخفاء عرض السعر'):t('Enable quotation','إتاحة عرض السعر')):''}</div>`+summary(o,{...o,prices:o.items.map(x=>x.price)}):o.quotation?`<button id="quote">${reviewIcon('quote')}${t('View quotation','عرض السعر')}${reviewIcon(ar?'left':'right')}</button>`:''}
 ${canApprove?`<div class="decision"><div class="decisionInner">
 ${o.items.length>1?'<p id="progress" role="status"></p>':''}
 <div class="actions">${button('changes',t('Request changes','طلب تعديل'))}
 ${button('approve',t('Approve design','اعتماد التصميم'),true)}
 <button type="button" class="primary" id="nextReview" hidden>${t('Next item','القطعة التالية')} ${reviewIcon(ar?'left':'right')}</button>
 </div></div></div>`:''}
 ${admin?`<div class="actions">${button('revise',t('Revise design','تعديل التصميم'))}${o.total!==null?button('payment',t('Update payment','تحديث الدفع')):''}${o.expires>Date.now()?button('access',qrHeading,true)+button('whatsapp',whatsapp)+button('resetPin',t('Reset PIN','تغيير رمز الدخول')):''}${button('link',t('New private link','رابط خاص جديد'))}${o.expires>Date.now()?button('revoke',t('Revoke link','إلغاء الرابط')):''}</div>`:''}
 ${orderUpdates(o)}
 ${admin?'':`<small class="colourNote">${t('Colours may vary on screen.','قد تختلف الألوان على الشاشة.')}</small>`}</aside></div>`;
 const changeItem=(index,focus)=>{
  selected=index;review();
  const target=$(focus);
  if(target)target.focus({preventScroll:true});
 };
 if(admin)$('.tabs').onclick=e=>{if(e.target.dataset.index!=null)changeItem(+e.target.dataset.index,'.tabs [aria-pressed=true]')};
 if($('#itemBefore')){
  $('#itemBefore').onclick=()=>changeItem((selected+o.items.length-1)%o.items.length,'#itemBefore');
  $('#itemAfter').onclick=()=>changeItem((selected+1)%o.items.length,'#itemAfter');
 }
 $('#refresh').onclick=()=>load(id).catch(e=>message(e.message));
 const update=async(action,body={})=>{const result=await api(action,{id,revision:o.revision,version:o.version,...body});await load(id);if(result.pin&&order?.id===id)share(result.link,result.pin)};
 if(admin){
 $('#editCustomer').onclick=()=>editCustomer(customerById(o.customer),()=>load(id));
 if($('#changeCustomer'))$('#changeCustomer').onclick=()=>{
  let recipient;
  ask(t('Change customer','تغيير العميل'),`<p><bdi>#${esc(o.number)}</bdi> · <bdi>${esc(o.name)}</bdi></p>
   ${customerPicker()}
   <label class="separate"><input type="checkbox" required>
   ${t('Move only this order. The current link, QR code and PIN will stop working.','نقل هذا الطلب وحده. سيتوقف الرابط ورمز QR ورمز الدخول الحالي عن العمل.')}</label>`,
   t('Change and issue new link','تغيير وإصدار رابط جديد'),()=>update('reassign',{confirm:true,...recipient()}));
  recipient=bindCustomerPicker({exclude:o.customer});
 };
 if(directory)$('#back').textContent=params.has('customer')?deskLabels.history:deskLabels.customers;
 $('#back').onclick=()=>{
  if(history.state?.fromList)return history.back();
  params.delete('order');history.replaceState(null,'',location.pathname+(params.size?'?'+params:''));
  load().catch(error=>message(error.message));
 };$('#revise').onclick=()=>edit(o);
 if($('#visibility'))$('#visibility').onclick=()=>ask($('#visibility').textContent,
 '<p>'+t('This changes the current customer link immediately. Design approval stays unchanged.','يتغيّر ما يظهر في رابط العميل فورًا دون تغيير حالة اعتماد التصميم.')+'</p>',save,()=>update('visibility',{quotation:!o.quotation}));
 if($('#payment'))$('#payment').onclick=()=>ask(t('Update payment','تحديث الدفع'),field(t('Total received so far · QAR','إجمالي المبلغ المستلم · ر.ق'),'paid',o.paid/100,'type="number" min="0" max="'+o.total/100+'" step=".01" required')+'<p>'+t('Records a payment update only. No money is collected.','تسجيل حالة الدفع فقط دون تحصيل أي مبلغ.')+'</p>',save,f=>update('payment',{paid:Math.round(+f.get('paid')*100)}));
 for(const selector of ['#access','#whatsapp']){
  const btn=$(selector);
  if(btn)btn.onclick=()=>quickShare(o,selector==='#whatsapp'?'whatsapp':'qr',btn).catch(err=>message(err.message));
 }
 if($('#resetPin'))$('#resetPin').onclick=()=>ask(t('Reset PIN?','تغيير رمز الدخول؟'),
  '<p>'+t('The link stays the same. The old PIN and current sessions will stop working.','يبقى الرابط كما هو ويتوقف الرمز السابق والجلسات الحالية عن العمل.')+'</p>',
  t('Reset PIN','تغيير رمز الدخول'),()=>update('resetPin'));
 for(const action of ['share','revoke']){
 const b=action==='share'?$('#link'):$('#revoke');
 if(b)b.onclick=()=>ask(b.textContent,'<p>'+t('Any previous link will stop working.','سيتوقف أي رابط سابق عن العمل.')+'</p>',b.textContent,()=>update(action));
 }
 }else if(canApprove){
 $('#approve').disabled=true;
 $('#nextReview').onclick=()=>changeItem(o.items.findIndex((_,j)=>!seen.has(j)),'#modelMode');
 $('#approve').onclick=()=>ask(t('Approve this revision?','اعتماد هذه النسخة؟'),'<p>'+t('I confirm the designs, quantities and dimensions for all items below. This approves the design only.','أؤكد التصاميم والكميات والأبعاد لكل القطع أدناه. هذا اعتماد للتصميم فقط.')+'</p>'+o.items.map(x=>'<p>'+x.qty+' × '+esc(x.name)+' · '+[x.width,x.height,x.depth].join(' × ')+' '+mm+'</p>').join(''),t('Confirm approval','تأكيد الاعتماد'),()=>update('approve',{confirm:true}));
 $('#changes').onclick=()=>ask(t('Request changes','طلب تعديل'),'<label>'+t('What should we change?','ما الذي تود تعديله؟')+'<textarea name="note" required maxlength="1000"></textarea></label>',t('Submit request','إرسال الطلب'),f=>update('changes',{note:f.get('note')}));
 }
 if(!admin){
  $('header').insertAdjacentHTML('beforeend',iconButton('lock','lock',t('Lock order','قفل الطلب')));
  $('#lock').onclick=lockReview;
 }
 const current=epoch;
 const quote=$('#quote');
 if(quote)quote.onclick=async()=>{
  quote.disabled=true;
  try{
   const q=await api('quotation',{version:o.version});
   if(epoch===current)ask(t('Quotation','عرض السعر'),'<p>#'+esc(o.number)+'</p>'+summary(o,q));
  }catch(e){message(e.message)}finally{quote.disabled=false}
 };
 const updateDecision=()=>{
  if(!canApprove)return;
  const done=seen.size===o.items.length;
  const next=!done&&seen.has(selected);
  $('#approve').hidden=next;$('#approve').disabled=!done;
  $('#nextReview').hidden=!next;
  if($('#progress'))$('#progress').textContent=t('Reviewed','تمت المراجعة')+' '+'\u2066'+seen.size+' / '+o.items.length+'\u2069';
 };
 updateDecision();
 releaseMedia=mountReviewMedia(i,id,()=>{seen.add(selected);updateDecision()});
}
async function start(){
 if(!admin&&!key)throw Error(errors.missing);
 await load(admin?params.get('order'):undefined);
 if(admin&&params.has('new')){
  const kind=params.get('new');
  params.delete('new');
  history.replaceState(null,'',location.pathname+(params.size?'?'+params:''));
  if(kind==='customer')$('#newCustomer')?.click();
  else if(kind==='order')$('#newOrder')?.click();
 }
 if(admin&&params.get('enquiry')){
  const id=params.get('enquiry');
  params.delete('enquiry');
  history.replaceState(null,'',location.pathname+'?'+params);
  await fromEnquiry(id);
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
start().catch(e=>{
 if(e.locked)return;
 const login=teamUrl+(ar?'&':'?')+'next='+(directory?'customers':'orders');
 main.innerHTML='<h2>'+esc(e.message)+'</h2>'+(admin?'<div class="actions"><a class="btn primary" href="'+login+'">'+t('Sign in','تسجيل الدخول')+'</a><a class="btn" href="'+teamUrl+'">'+t('Team dashboard','لوحة الفريق')+'</a></div>':'');
});
