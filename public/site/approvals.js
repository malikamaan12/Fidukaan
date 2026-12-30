import {whatsappDraft,whatsappNumber} from './approval-messages.js';
const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog'),modal=$('#modal');
const params=new URLSearchParams(location.search),admin=location.pathname==='/dashboard/orders'||params.has('admin'),ar=params.get('lang')==='ar',t=(e,a)=>ar?a:e;
const key=location.hash.slice(1);
let session='',lockTimer;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const teamUrl='/dashboard'+(ar?'?lang=ar':'');
const itemsOnly=t('Items only','القطع فقط'),withQuote=t('Items with optional quotation','القطع مع عرض سعر اختياري');
const money=n=>n==null?'—':new Intl.NumberFormat(ar?'ar-QA':'en-QA',{style:'currency',currency:'QAR'}).format(n/100);
const date=n=>new Intl.DateTimeFormat(ar?'ar-QA':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Qatar'}).format(n);
const status={pending:t('Awaiting approval','بانتظار الاعتماد'),approved:t('Approved','معتمد'),changes:t('Changes requested','تعديلات مطلوبة')};
const eventNames={create:t('Order created','تم إنشاء الطلب'),revise:t('New design','تصميم جديد'),payment:t('Payment updated','تم تحديث الدفع'),approve:status.approved,changes:status.changes};
const dimensions={width:t('Width','العرض'),height:t('Height','الارتفاع'),depth:t('Depth','العمق')};
const mm=t('mm','مم'),cancel=t('Cancel','إلغاء'),back=t('All orders','كل الطلبات'),save=t('Save','حفظ');
let seen=new Set(),data,order,viewer,photoUrl,selected=0,epoch=0,timer;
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
 unavailable:t('Service unavailable. Please try again.','الخدمة غير متاحة. حاول مرة أخرى.'),invalid:t('Check the details and try again.','تحقق من البيانات وحاول مجددًا.'),denied:t('Sign in with a team account that has order access.','سجّل الدخول بحساب فريق لديه صلاحية إدارة الطلبات.'),missing:t('This link is unavailable. Ask DUKAAN for a fresh link.','الرابط غير متاح. اطلب رابطًا جديدًا من دكان.'),stale:t('This order changed. Reload before continuing.','تغيّر الطلب. حدّث الصفحة قبل المتابعة.'),amount:t('Check the paid amount against the total.','تحقق من المبلغ المدفوع والإجمالي.'),duplicate:t('That order number already exists.','رقم الطلب موجود بالفعل.'),file:t('Use a GLB or photo under 20 MB.','اختر ملف GLB أو صورة أصغر من ٢٠ ميغابايت.')};
async function api(action,body={},file){
 const headers={'X-Dukaan':'proof','Content-Type':file?(file.name.toLowerCase().endsWith('.glb')?'model/gltf-binary':file.type):'application/json'};
 if(session)headers['X-Review-Session']=session;
 if(!admin)headers['X-Order-Key']=key||'invalid';
 const r=await fetch('/api/approvals',{method:'POST',headers,body:file||JSON.stringify({...body,action})});
 if(r.ok&&action==='file')return r.arrayBuffer();
 const result=await r.json().catch(()=>({error:'unavailable'}));
 if(!admin&&result.error==='pinRequired'){
  lockReview();throw Object.assign(Error(errors.pinRequired),{locked:true});
 }
 if(!r.ok)throw Error(errors[result.error]||errors.invalid);
 return result;
}
function message(text){clearTimeout(timer);$('#message').textContent=text;timer=setTimeout(()=>$('#message').textContent='',6000)}
function reset(){epoch++;viewer?.dispose();viewer=null;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=null;window.scrollTo(0,0)}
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
async function load(id){
 if(admin){
  data=await api('list');
  if(!id)return dashboard();
  order=await api('read',{id});
 }
 else order=await api('read');
 seen.clear();selected=0;review();
}
function dashboard(){
 reset();
 main.innerHTML=`<p class="toolbar"><a class="muted" href="${teamUrl}">${t('Team dashboard','لوحة الفريق')}</a> / ${t('Orders','الطلبات')}</p><div class="head"><h1>${$('#label').textContent}</h1><div class="row">${button('newCustomer',t('New customer','عميل جديد'))}${button('newOrder',t('New order','طلب جديد'),true)}</div></div>
 <div class="row orderSearch"><input type="search" id="search" aria-label="${t('Search','بحث')}" placeholder="${t('Customer name or order number','اسم العميل أو رقم الطلب')}">
 <select id="orderState" aria-label="${t('Approval status','حالة الاعتماد')}"><option value="">${t('All statuses','كل الحالات')}</option>${Object.keys(status).map(k=>'<option value="'+k+'">'+status[k]+'</option>').join('')}</select></div>
 <div class="list" id="orders"></div><h2>${t('Customers','العملاء')}</h2><div id="customers"></div>`;
 function filter(){
 const q=$('#search').value.trim().toLowerCase();
 $('#orders').innerHTML=data.orders.filter(o=>(!$('#orderState').value||o.state===$('#orderState').value)&&(o.name+' #'+o.number).toLowerCase().includes(q)).map(o=>`<button class="entry" data-order="${o.id}"><strong>#${esc(o.number)}</strong><span>${esc(o.name)}</span>${pill(o)}<span>${o.total==null?t('Not priced','بدون سعر'):money(o.paid)+' / '+money(o.total)}<br><small>${o.quotation?withQuote:itemsOnly}</small></span><small>${date(o.updated)}</small></button>`).join('')||t('No orders found.','لا توجد طلبات.');
 $('#customers').innerHTML=data.customers.filter(c=>c.name.toLowerCase().includes(q)).map(c=>`<div class="line"><div><strong>${esc(c.name)}</strong><p>${esc(c.contact)}</p></div><button data-customer="${c.id}">${t('New order','طلب جديد')}</button></div>`).join('');
 }
 $('#search').oninput=filter;$('#orderState').onchange=filter;filter();
 $('#orders').onclick=e=>{const id=e.target.closest('[data-order]')?.dataset.order;if(id)load(id).catch(e=>message(e.message))};
 $('#customers').onclick=e=>{if(e.target.dataset.customer)edit(null,e.target.dataset.customer)};
 $('#newCustomer').onclick=()=>newCustomer();
 $('#newOrder').onclick=()=>data.customers.length?edit():newCustomer({},true);
}
function newCustomer(prefill={},startOrder=false){
 ask(t('New customer','عميل جديد'),
  field(t('Customer name','اسم العميل'),'name',prefill.name)+
  field(t('Phone or email · optional','الهاتف أو البريد الإلكتروني · اختياري'),'contact',prefill.email,'maxlength="150"'),
  startOrder?t('Save and start order','حفظ وإنشاء طلب'):save,async f=>{
   const {id}=await api('customer',Object.fromEntries(f));
   await load();if(startOrder)edit(null,id);
  });
}
async function fromEnquiry(id){
 const res=await fetch('/api/admin?id='+encodeURIComponent(id),{cache:'no-store'});
 if(!res.ok)return message(t('Unable to load the enquiry.','تعذر تحميل الاستفسار.'));
 const {enquiry}=await res.json();
 const match=data.customers.find(c=>c.contact&&c.contact.toLowerCase()===enquiry.email?.trim().toLowerCase());
 if(match)edit(null,match.id);
 else newCustomer(enquiry,true);
}
function edit(o,customer){
 reset();
 main.innerHTML=`<div class="editor"><div class="head"><h2>${o?t('Revise order','تعديل الطلب')+' #'+esc(o.number):t('New order','طلب جديد')}</h2>${button('back',cancel)}</div><form id="edit">
 ${o?'<p>'+t('Saving a revision requires new approval.','يتطلب التعديل اعتمادًا جديدًا.')+'</p>':`<div class="fields"><label>${t('Customer','العميل')}<select name="customer">${data.customers.map(c=>`<option value="${c.id}" ${c.id===customer?'selected':''}>${esc(c.name)} · ${esc(c.contact)}</option>`).join('')}</select></label>${field(t('Order number','رقم الطلب'),'number','','required maxlength="50"')}</div>`}
 <fieldset class="visibility"><legend>${t('What can this customer see?','ماذا يظهر للعميل؟')}</legend>
 <label><input type="radio" name="mode" value="items" ${!o?.quotation?'checked':''}> ${itemsOnly}</label>
 <p>${t('Prices are optional and stay private. Customers see the designs, quantities and dimensions.','إدخال الأسعار اختياري وتبقى خاصة. يرى العميل التصاميم والكميات والأبعاد.')}</p>
 <label><input type="radio" name="mode" value="quotation" ${o?.quotation?'checked':''}> ${withQuote}</label>
 <p>${t('Prices and payment updates appear only when the customer chooses View quotation.','لا تظهر الأسعار وتحديثات الدفع إلا عندما يختار العميل عرض السعر.')}</p>
 </fieldset>
 <div id="items"></div><div class="bar">${button('add',t('+ Add item','+ إضافة قطعة'))}<button class="primary">${o?t('Save revision','حفظ التعديل'):t('Create order','إنشاء الطلب')}</button></div></form></div>`;
 $('#back').onclick=()=>o?review():dashboard();
 const includeQuote=()=>$('#edit').elements.mode.value==='quotation';
 function syncPrices(){
  for(const input of document.querySelectorAll('[name="price"]'))input.required=includeQuote()||o?.paid>0;
 }
 $('.visibility').onchange=syncPrices;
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
 <small class="wide">${t('Self-contained GLB and optional JPG, PNG or WebP. 20 MB each. Leave uploads blank to retain existing files.','ملف GLB مضمّن وصورة اختيارية. الحد ٢٠ ميغابايت لكل ملف. اترك الحقل فارغًا للاحتفاظ بالملف الحالي.')}</small></div><div class="actions"><button type="button">${t('Remove item','حذف القطعة')}</button></div>`;
 el.querySelector('button').onclick=()=>{if($('#items').children.length>1)el.remove()};
 el.item=i;$('#items').append(el);syncPrices();
 }
 (o?.items||[{}]).forEach(add);$('#add').onclick=()=>add();
 $('#edit').onsubmit=async e=>{
 e.preventDefault();const form=e.currentTarget,btn=form.querySelector('.primary');btn.disabled=true;
 try{
 const items=[];
 for(const el of [...$('#items').children]){
 const val=k=>el.elements.namedItem(k).value;
 const item={name:val('name'),notes:val('notes'),qty:+val('qty'),price:val('price')===''?null:Math.round(+val('price')*100)};
 for(const k of Object.keys(dimensions))item[k]=+val(k);
 for(const k of ['model','photo']){
 const file=el.elements.namedItem(k).files[0];
 if(file&&file.size>20971520)throw Error(errors.file);
 if(file&&k==='model'){
 const bytes=await file.arrayBuffer();
 const {validate}=await import('./interactive/approval-viewer.js');
 try{await validate(bytes)}catch{throw Error(t('Upload a self-contained GLB with visible geometry.','ارفع ملف GLB مضمّنًا يحتوي على مجسم.'))}
 }
 item[k]=file?(await api('upload',{},file)).file:el.item[k]||'';
 }
 items.push(item);
 }
 const result=await api(o?'revise':'create',{items,quotation:includeQuote(),id:o?.id,version:o?.version,customer:form.elements.customer?.value,number:form.elements.number?.value});
 await load(result.id);if(result.pin)share(result.link,result.pin);
 }catch(err){message(err.message)}finally{btn.disabled=false}
 };
}
let qrStyle='blue';
const restoredLinks=new WeakMap();
const whatsapp=t('WhatsApp','واتساب'),qrHeading=t('QR code & PIN','رمز QR ورمز الدخول');
function shareWhatsApp(url,pin,backToCode){
 const customer=data.customers.find(c=>c.id===order.customer);
 const saved=whatsappNumber(customer?.contact);
 ask(whatsapp,`<p><strong><bdi>#${esc(order.number)}</bdi></strong> · <bdi>${esc(order.name)}</bdi></p>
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
function share(token,pin,viaWhatsApp=false){
 const origin=location.hostname==='fidukaan.fidukaan.workers.dev'?'https://fidukaan.com':location.origin;
 const url=origin+'/site/approvals?lang='+(ar?'ar':'en')+'#'+token;
 const number=order.number,expiry=order.expires;
 const expires=new Intl.DateTimeFormat(ar?'ar-QA':'en-GB',{dateStyle:'medium',timeZone:'Asia/Qatar'}).format(expiry);
 const openDrafts=()=>shareWhatsApp(url,pin,()=>share(token,pin));
 if(token&&viaWhatsApp)return openDrafts();
 const designs=[['blue',t('Cobalt','أزرق')],['maroon',t('Maroon','عنابي')],['ink',t('Ink','أسود')]];
 const zoomIn=t('Enlarge','تكبير'),zoomOut=t('Back to options','العودة للخيارات');
 const preview=t('Preview card','معاينة البطاقة'),rawCode=t('Show QR','عرض الرمز');
 ask(viaWhatsApp?whatsapp:qrHeading,`<div class="qrInfo"><strong><bdi>#${esc(number)}</bdi></strong> · ${order.quotation?withQuote:itemsOnly}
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
    const original=$('#original').value.trim().split('#')[1],source=order,restore=$('#restore');
    if(!original)throw Error(errors.mismatch);
    const result=await api('access',{id:order.id,version:order.version,original});
    if(!restore.isConnected||source!==order)return;
    restoredLinks.set(source,result.link);
    share(result.link,result.pin,viaWhatsApp);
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
function review(){
 reset();const o=order,i=o.items[selected],id=o.id;
 const line=(l,v)=>'<div class="line"><span>'+l+'</span><strong>'+v+'</strong></div>';
 const views={front:t('Front','الأمام'),back:t('Back','الخلف'),left:t('Left','اليسار'),right:t('Right','اليمين'),top:t('Top','الأعلى'),bottom:t('Bottom','الأسفل'),reset:t('Reset','إعادة')};
 const canApprove=!admin&&o.state==='pending';
 main.innerHTML=`${admin?'<div class="toolbar">'+button('back',back)+'</div>':''}
 <div class="head"><div><div class="eyebrow">${t('Order','الطلب')} #${esc(o.number)} · ${t('Revision','النسخة')} ${o.revision}</div><h1>${esc(o.name)}</h1></div>${pill(o)}</div>
 <div class="split"><div>
 <div class="tabs">${o.items.map((x,j)=>`<button data-index="${j}" aria-pressed="${j===selected}">${j+1} · ${esc(x.name)}</button>`).join('')}</div>
 <div class="stage"><div class="viewport" role="status">${t('Loading design…','جارٍ تحميل التصميم…')}</div>
 <div class="views">${Object.entries(views).map(([k,v])=>`<button data-view="${k}">${v}</button>`).join('')}${i.photo?button('photo',t('Photo','الصورة')):''}</div></div>
 <p class="note">${t('Drag to rotate. Pinch to zoom. Colours may vary on screen.','اسحب للتدوير وباعد بين إصبعين للتكبير. قد تختلف الألوان على الشاشة.')}</p>
 </div><aside><h2>${esc(i.name)}</h2><p class="note">${esc(i.notes)}</p>
 <div class="dims">${Object.entries(dimensions).map(([k,v])=>`<div><small>${v}</small><strong>${i[k]} ${mm}</strong></div>`).join('')}</div>
 ${line(t('Quantity','الكمية'),i.qty)}
 ${admin?`<div class="line"><span>${t('Customer view','عرض العميل')}</span><strong>${o.quotation?withQuote:itemsOnly}</strong>${o.total!==null?button('visibility',o.quotation?t('Hide quotation','إخفاء عرض السعر'):t('Enable quotation','إتاحة عرض السعر')):''}</div>`+summary(o,{...o,prices:o.items.map(x=>x.price)}):o.quotation?`<div class="actions">${button('quote',t('View quotation','عرض السعر'))}</div>`:''}
 ${canApprove?`<div class="actions">${button('approve',t('Approve design','اعتماد التصميم'),true)}${button('changes',t('Request changes','طلب تعديل'))}</div>`:''}
 ${admin?`<div class="actions">${button('revise',t('Revise design','تعديل التصميم'))}${o.total!==null?button('payment',t('Update payment','تحديث الدفع')):''}${o.expires>Date.now()?button('access',qrHeading,true)+button('whatsapp',whatsapp)+button('resetPin',t('Reset PIN','تغيير رمز الدخول')):''}${button('link',t('New private link','رابط خاص جديد'))}${o.expires>Date.now()?button('revoke',t('Revoke link','إلغاء الرابط')):''}</div>`:''}
 <div class="block"><div class="bar"><h3>${t('Order updates','تحديثات الطلب')}</h3>${button('refresh',t('Refresh','تحديث'))}</div><div class="history">${o.history.slice().reverse().map(h=>`<div class="line"><strong>${eventNames[h.event]} · ${h.revision}</strong><small>${date(h.date)}</small>${h.note?'<p>'+esc(h.note)+'</p>':''}</div>`).join('')}</div></div></aside></div>`;
 $('.tabs').onclick=e=>{if(e.target.dataset.index!=null){selected=+e.target.dataset.index;review();$('.tabs [aria-pressed=true]').focus({preventScroll:true})}};
 $('#refresh').onclick=()=>load(id).catch(e=>message(e.message));
 const update=async(action,body={})=>{const result=await api(action,{id,revision:o.revision,version:o.version,...body});await load(id);if(result.pin)share(result.link,result.pin)};
 if(admin){
 $('#back').onclick=()=>{
  params.delete('order');history.replaceState(null,'',location.pathname+(params.size?'?'+params:''));
  dashboard();
 };$('#revise').onclick=()=>edit(o);
 if($('#visibility'))$('#visibility').onclick=()=>ask($('#visibility').textContent,
 '<p>'+t('This changes the current customer link immediately. Design approval stays unchanged.','يتغيّر ما يظهر في رابط العميل فورًا دون تغيير حالة اعتماد التصميم.')+'</p>',save,()=>update('visibility',{quotation:!o.quotation}));
 if($('#payment'))$('#payment').onclick=()=>ask(t('Update payment','تحديث الدفع'),field(t('Total received so far · QAR','إجمالي المبلغ المستلم · ر.ق'),'paid',o.paid/100,'type="number" min="0" max="'+o.total/100+'" step=".01" required')+'<p>'+t('Records a payment update only. No money is collected.','تسجيل حالة الدفع فقط دون تحصيل أي مبلغ.')+'</p>',save,f=>update('payment',{paid:Math.round(+f.get('paid')*100)}));
 for(const selector of ['#access','#whatsapp'])if($(selector))$(selector).onclick=async()=>{
  try{
   const result=await api('access',{id,version:o.version,original:restoredLinks.get(o)});
   if(order===o&&$(selector))share(result.link,result.pin,selector==='#whatsapp');
  }
  catch(err){message(err.message)}
 };
 if($('#resetPin'))$('#resetPin').onclick=()=>ask(t('Reset PIN?','تغيير رمز الدخول؟'),
  '<p>'+t('The link stays the same. The old PIN and current sessions will stop working.','يبقى الرابط كما هو ويتوقف الرمز السابق والجلسات الحالية عن العمل.')+'</p>',
  t('Reset PIN','تغيير رمز الدخول'),()=>update('resetPin'));
 for(const action of ['share','revoke']){
 const b=action==='share'?$('#link'):$('#revoke');
 if(b)b.onclick=()=>ask(b.textContent,'<p>'+t('Any previous link will stop working.','سيتوقف أي رابط سابق عن العمل.')+'</p>',b.textContent,()=>update(action));
 }
 }else if(canApprove){
 $('#approve').disabled=true;
 if(o.items.length>1)$('#approve').parentNode.insertAdjacentHTML('beforebegin','<p id="progress" class="note" role="status"></p>');
 $('#approve').onclick=()=>ask(t('Approve this revision?','اعتماد هذه النسخة؟'),'<p>'+t('I confirm the designs, quantities and dimensions for all items below. This approves the design only.','أؤكد التصاميم والكميات والأبعاد لكل القطع أدناه. هذا اعتماد للتصميم فقط.')+'</p>'+o.items.map(x=>'<p>'+x.qty+' × '+esc(x.name)+' · '+[x.width,x.height,x.depth].join(' × ')+' '+mm+'</p>').join(''),t('Confirm approval','تأكيد الاعتماد'),()=>update('approve',{confirm:true}));
 $('#changes').onclick=()=>ask(t('Request changes','طلب تعديل'),'<label>'+t('What should we change?','ما الذي تود تعديله؟')+'<textarea name="note" required maxlength="1000"></textarea></label>',t('Submit request','إرسال الطلب'),f=>update('changes',{note:f.get('note')}));
 }
 if(!admin){
  $('.head').insertAdjacentHTML('beforeend',button('lock',t('Lock order','قفل الطلب')));
  $('#lock').onclick=lockReview;
 }
 const current=epoch,host=$('.viewport');
 const quote=$('#quote');
 if(quote)quote.onclick=async()=>{
  quote.disabled=true;
  try{
   const q=await api('quotation',{version:o.version});
   if(epoch===current)ask(t('Quotation','عرض السعر'),'<p>#'+esc(o.number)+'</p>'+summary(o,q));
  }catch(e){message(e.message)}finally{quote.disabled=false}
 };
 const fetchFile=file=>api('file',{id,file});
 const photo=$('#photo');if(photo)photo.disabled=true;
 if(photo)photo.onclick=async()=>{
 if(host.querySelector('img')){host.querySelector('img').remove();photo.textContent=t('Photo','الصورة');return}
 try{if(!photoUrl){const bytes=await fetchFile(i.photo);if(epoch!==current)return;photoUrl=URL.createObjectURL(new Blob([bytes],{type:'image/'+i.photo.split('.').pop().replace('jpg','jpeg')}))}
 const im=new Image();im.alt=i.name;im.src=photoUrl;im.style.background='#eeeae4';host.append(im);photo.textContent=t('3D view','عرض ثلاثي الأبعاد')}catch(e){message(e.message)}
 };
 $('.views').onclick=e=>{if(e.target.dataset.view){if(host.querySelector('img'))photo.click();viewer?.view(e.target.dataset.view)}};
 Promise.all([import('./interactive/approval-viewer.js'),fetchFile(i.model)]).then(async([v,bytes])=>{
 if(epoch!==current)return;
 const instance=await v.mount(host,bytes,ar);
 if(epoch!==current)return instance.dispose();
 viewer=instance;if(photo)photo.disabled=false;
 if(canApprove){
 seen.add(selected);$('#approve').disabled=seen.size<o.items.length;
 if($('#progress'))$('#progress').textContent=t('Review each item to approve','راجع كل قطعة للاعتماد')+' · '+seen.size+' / '+o.items.length;
 }
 }).catch(()=>{if(epoch===current&&photo)photo.disabled=false;if(epoch===current)host.textContent=t('3D file unavailable. Please request an updated design.','تعذّر عرض الملف. يرجى طلب تصميم جديد.')});
}
async function start(){
 if(!admin&&!key)throw Error(errors.missing);
 await load();
 if(admin&&params.get('order')){
  const id=params.get('order');
  if(data.orders.some(o=>o.id===id))await load(id);
 }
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
 const login=teamUrl+(ar?'&':'?')+'next=orders';
 main.innerHTML='<h2>'+esc(e.message)+'</h2>'+(admin?'<div class="actions"><a class="btn primary" href="'+login+'">'+t('Sign in','تسجيل الدخول')+'</a><a class="btn" href="'+teamUrl+'">'+t('Team dashboard','لوحة الفريق')+'</a></div>':'');
});
