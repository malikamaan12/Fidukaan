const $=selector=>document.querySelector(selector);
const main=$('main'),dialog=$('dialog'),editor=$('#editor');
const params=new URLSearchParams(location.search),ar=params.get('lang')==='ar';
const t=(en,arabic)=>ar?arabic:en,lang=t('en','ar');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const path=(section='',values={})=>{
 const query=new URLSearchParams(values);
 if(ar)query.set('lang','ar');
 return '/dashboard'+(section?'/'+section:'')+(query.size?'?'+query:'');
};
const dashboard=path(),arrow='<span class="arrow" aria-hidden="true">→</span>';
let setup=location.hash.startsWith('#setup=')?location.hash.slice(7):'';
if(setup)history.replaceState(null,'',dashboard);
const roles={
 owner:t('Owner','المالك'),admin:t('Admin','مسؤول'),orders:t('Orders','الطلبات'),inventory:t('Inventory','المخزون')
};
const descriptions={
 admin:t('All shop tools, including customer data, pricing, payments and marketing. Only the owner manages team access.','كل أدوات المتجر بما فيها بيانات العملاء والأسعار والمدفوعات والتسويق. إدارة صلاحيات الفريق للمالك فقط.'),
 orders:t('Manage customers, orders, quotations, payments, approval links and PINs.','إدارة العملاء والطلبات وعروض الأسعار والمدفوعات وروابط الاعتماد ورموز الدخول.'),
 inventory:t('Manage chain stock, restocking and inventory reports.','إدارة مخزون السلاسل وتجديده وتقارير المخزون.')
};
const workspaces={
 orders:t('Orders','الطلبات'),customers:t('Customers','العملاء'),enquiries:t('Enquiries','الاستفسارات'),catalogue:t('Catalogue','الكتالوج'),
 inventory:t('Inventory','المخزون'),offers:t('Offers','العروض'),marketing:t('Email marketing','التسويق بالبريد'),
 partners:t('Partners','الشركاء'),activity:t('Shop activity','نشاط المتجر')
};
const status={pending:t('Awaiting approval','بانتظار الاعتماد'),changes:t('Changes requested','تعديلات مطلوبة'),approved:t('Approved','معتمد')};
const errors={
 incorrect:t('Check your username and password.','تحقق من اسم المستخدم وكلمة المرور.'),
 weak:t('Use at least 15 characters and avoid using your username.','استخدم ١٥ حرفًا على الأقل وتجنب استخدام اسم المستخدم.'),
 match:t('The passwords don’t match.','كلمتا المرور غير متطابقتين.'),
 expired:t('Link expired or already used. For first sign-in, ask the owner for another invitation.','انتهت صلاحية الرابط أو تم استخدامه. للدخول لأول مرة، اطلب دعوة جديدة من المالك.'),
 taken:t('That username is taken. Choose another.','اسم المستخدم مستخدم. اختر اسمًا آخر.'),
 mailOffline:t('Setup email is unavailable. Contact the studio.','بريد الإعداد غير متوفر. تواصل مع الاستوديو.'),
 slow:t('Too many attempts. Try again in 15 minutes.','محاولات كثيرة. حاول مجددًا بعد ١٥ دقيقة.'),
 unavailable:t('Could not load your dashboard. Try again.','تعذر تحميل لوحة التحكم. حاول مجددًا.'),
 duplicate:t('This email is already on the team. Edit the existing account.','البريد الإلكتروني مسجل ضمن الفريق. عدّل الحساب الحالي.'),
 invalid:t('Check your details and try again.','تحقق من البيانات وحاول مجددًا.'),
 stale:t('This account changed. Refresh before editing again.','تغيّر الحساب. حدّث الصفحة قبل التعديل.'),
 denied:t('Access changed. Sign in again to continue.','تغيّرت الصلاحيات. سجّل الدخول من جديد للمتابعة.')
};
document.documentElement.lang=lang;
document.documentElement.dir=ar?'rtl':'ltr';
document.title=t('DUKAAN · Team dashboard','دكان · لوحة الفريق');
$('#shop').href='/'+lang;
$('#lang').textContent=t('العربية','English');
$('#lang').href='/dashboard'+(ar?'':'?lang=ar');
$('#lang').onclick=event=>{
 if(!setup)return;
 event.preventDefault();
 location.replace($('#lang').href+'#setup='+setup);
};

$('#logout').textContent=t('Sign out','تسجيل الخروج');

async function api(members=false, body){
 const response=await fetch('/api/team'+(members?'?members=1':''),{
  cache:'no-store',credentials:'same-origin',
  ...(body?{method:'POST',headers:{'Content-Type':'application/json','X-Dukaan':'team'},body:JSON.stringify(body)}:{})
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.error);
 return result;
}

async function auth(body){
 const response=await fetch('/api/team/auth',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Dukaan':'team'},body:JSON.stringify({...body,lang})});
 const data=await response.json();
 if(!response.ok)throw Error(data.error);
 return data;
}
function gate(mode='login',username=''){
 const request=mode==='request',creating=mode==='setup',sent=mode==='sent';
 const heading=creating?t('Set your login','إعداد حسابك'):request?t('Reset password','إعادة تعيين كلمة المرور'):sent?t('Check your email','تحقق من بريدك'):t('Team sign in','دخول الفريق');
 const submit=creating?t('Save and continue','حفظ ومتابعة'):request?t('Email me a link','إرسال الرابط إلى بريدي'):t('Sign in','تسجيل الدخول');
 main.innerHTML=`<section class="gate"><div>
 <span class="kicker">${t('DUKAAN Studio','استوديو دكان')}</span><h1>${heading}</h1>
 ${mode==='login'?'<small>'+t('Staff only. Access is by invitation.','للفريق فقط. يتطلب الدخول دعوة من المالك.')+'</small>':''}
 ${sent?`<p>${t('If you have an active login, a reset link will arrive shortly. It expires in 30 minutes.','إذا كان حسابك نشطًا، سيصلك رابط إعادة التعيين قريبًا. الرابط صالح لمدة ٣٠ دقيقة.')}</p>`:
 `<form id="login" method="post">
 ${request?`<p>${t('Enter your work email. For first sign-in, ask the owner for an invitation.','أدخل بريد العمل. للدخول لأول مرة، اطلب دعوة من المالك.')}</p>
 <label>${t('Work email','بريد العمل')}<input name="email" type="email" dir="ltr" autocomplete="email" required maxlength="254"></label>`:
 `<label>${t('Username','اسم المستخدم')}<input name="username" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" required value="${esc(username)}"></label>
 ${creating?'<small>'+t('3–32 characters. Use English letters, numbers, dots, underscores or hyphens.','من ٣ إلى ٣٢ حرفًا إنجليزيًا أو رقمًا، ويمكنك استخدام النقطة والشرطة والشرطة السفلية.')+'</small>':''}
 <label for="password">${creating?t('New password','كلمة مرور جديدة'):t('Password','كلمة المرور')}</label>
 <div class="password"><input id="password" name="password" dir="ltr" type="password" autocomplete="${creating?'new':'current'}-password" maxlength="256" required>
 <button type="button" id="reveal" aria-pressed="false">${t('Show','إظهار')}</button></div>
 ${creating?`<small>${t('Use at least 15 characters. A long passphrase works well.','استخدم ١٥ حرفًا على الأقل. يمكنك اختيار عبارة طويلة.')}</small><label>${t('Confirm password','تأكيد كلمة المرور')}<input dir="ltr" name="confirm" type="password" maxlength="256" required autocomplete="new-password"></label>`:''}`}
 <div class="error" role="alert"></div>
 <button class="primary" type="submit">${submit} ${arrow}</button></form>`}
 <button type="button" class="plain" id="switch">${mode==='login'?t('Forgot your password?','نسيت كلمة المرور؟'):t('Back to sign in','العودة لتسجيل الدخول')}</button>
 </div><img src="/site/shop-media/in-use/spiral-vase.webp" alt=""></section>`;
 $('#switch').onclick=()=>{setup='';gate(mode==='login'?'request':'login');$('#login input')?.focus()};
 if(sent)return;
 const form=$('#login'),error=form.querySelector('.error');
 if($('#reveal'))$('#reveal').onclick=()=>{
  const field=$('#password'),visible=field.type==='password';
  field.type=visible?'text':'password';
  $('#reveal').textContent=visible?t('Hide','إخفاء'):t('Show','إظهار');
  $('#reveal').setAttribute('aria-pressed',String(visible));
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  const body=Object.fromEntries(new FormData(form)),submit=form.querySelector('[type=submit]');
  error.textContent='';submit.disabled=true;$('#switch').disabled=true;
  try{
   if(request){await auth({action:'request',email:body.email});gate('sent');return}
   if(creating){
    if(body.password!==body.confirm)throw Error('match');
    await auth({action:'setup',token:setup,username:body.username,password:body.password});
    setup='';gate('login',body.username);
    notify(t('Password saved. Sign in with your new details.','تم حفظ كلمة المرور. سجّل الدخول بالبيانات الجديدة.'));
    $('#password').focus();return;
   }
   await auth({action:'login',username:body.username,password:body.password});
   params.delete('setup');
   location.replace(location.pathname+(params.size?'?'+params:''));
  }catch(e){error.textContent=errors[e.message]||errors.unavailable}
  finally{submit.disabled=false;$('#switch').disabled=false}
 };
}
let noticeTimer;
function notify(message){
 clearTimeout(noticeTimer);
 $('#notice').textContent=message;
 noticeTimer=setTimeout(()=>$('#notice').textContent='',5000);
}

function edit(member){
 const editing=Boolean(member);
 const role=member?.role||'orders';
 editor.innerHTML=`<h2 id="editorTitle">${editing?t('Edit access','تعديل الصلاحيات'):t('Add member','إضافة عضو')}</h2>
 <label>${t('Name','الاسم')}<input name="name" required maxlength="80" dir="auto" value="${esc(member?.name)}" autocomplete="off"></label>
 <label>${t('Work email','بريد العمل')}<input name="email" required type="email" dir="ltr" maxlength="254" value="${esc(member?.email)}" ${editing?'readonly':''} autocomplete="off"></label>
 <label>${t('Role','الدور')}<select name="role" aria-describedby="abilities">${Object.keys(descriptions).map(key=>`<option value="${key}" ${role===key?'selected':''}>${roles[key]}</option>`).join('')}</select></label>
 <p class="muted" id="abilities" aria-live="polite">${descriptions[role]}</p>
 ${editing?`<label class="toggle"><input type="checkbox" name="enabled" ${member.enabled?'checked':''}>${t('Allow dashboard access','السماح بدخول لوحة التحكم')}</label>`:
 `<p class="muted">${t('After saving, select Send invitation to email a private setup link.','بعد الحفظ، اختر إرسال دعوة لإرسال رابط إعداد خاص إلى البريد المسجل.')}</p>`}
 <p class="error" role="alert"></p>
 <div class="bar"><button type="button" id="cancel">${t('Cancel','إلغاء')}</button>
 <button class="primary" id="save">${editing?t('Save','حفظ'):t('Add member','إضافة عضو')}</button></div>`;
 editor.elements.role.onchange=()=>$('#abilities').textContent=descriptions[editor.elements.role.value];
 $('#cancel').onclick=()=>dialog.close();
 editor.onsubmit=async event=>{
  event.preventDefault();
  const form=new FormData(editor),save=$('#save'),error=editor.querySelector('.error');
  save.disabled=true;error.textContent='';
  try{
   await api(false,{action:editing?'update':'add',name:form.get('name'),email:form.get('email'),
    role:form.get('role'),revision:member?.revision,enabled:form.has('enabled')});
   if(save.isConnected)dialog.close();
   notify(t('Team access saved.','تم حفظ صلاحيات الفريق.'));
   await listMembers();
  }catch(e){error.textContent=errors[e.message]||errors.unavailable}
  finally{save.disabled=false}
 };
 dialog.showModal();
}

async function listMembers(){
 const roster=$('#roster');
 try{
  const {members}=await api(true);
  roster.innerHTML=members.map((m,i)=>`<article class="person">
   <div><h3><bdi>${esc(m.name)}</bdi></h3><small><bdi>${esc(m.email)}</bdi> · ${m.username?'<bdi>@'+esc(m.username)+'</bdi>':t('Setup pending','بانتظار الإعداد')}</small></div>
   <span class="role">${roles[m.role]}</span>
   ${m.enabled?'':'<span class="role off">'+t('Disabled','معطّل')+'</span>'}
   ${m.enabled&&!m.username?`<button type="button" data-invite="${i}">${t('Send invitation','إرسال دعوة')}</button>`:''}
   <button type="button" data-edit="${i}" aria-label="${t('Edit','تعديل')} ${esc(m.name)}">${t('Edit','تعديل')}</button>
  </article>`).join('')||`<p class="muted">${t('Only you have access. Add a member to share a workspace.','أنت الوحيد المخوّل بالدخول. أضف عضوًا لمشاركة مساحة العمل.')}</p>`;
  $('#findMember')?.oninput();
  for(const button of roster.querySelectorAll('[data-invite]'))button.onclick=async()=>{
   const {email}=members[Number(button.dataset.invite)];
   if(!window.confirm(t('Send a private sign-in invitation to ','هل تريد إرسال دعوة دخول خاصة إلى ')+email+t('?','؟')))return;
   button.disabled=true;
   try{
    await auth({action:'invite',email});
    button.textContent=t('Invitation sent','تم إرسال الدعوة');
    notify(t('The link expires in 30 minutes.','الرابط صالح لمدة ٣٠ دقيقة.'));
   }catch(e){button.disabled=false;notify(errors[e.message]||errors.unavailable)}
  };
  for(const button of roster.querySelectorAll('[data-edit]'))button.onclick=()=>edit(members[Number(button.dataset.edit)]);
 }catch(e){roster.innerHTML='<p class="error" role="alert">'+(errors[e.message]||errors.unavailable)+'</p>'}
}

function overview(allowed){
 const actions=$('#actions');
 if(!allowed.includes('orders')){
  actions.innerHTML=`<a class="button primary" href="${path('inventory')}">${t('Open inventory','فتح المخزون')} ${arrow}</a>`;
  $('#content').innerHTML='<p>'+descriptions.inventory+'</p>';return;
 }
 actions.innerHTML=`<a class="button" href="${path('customers',{new:'customer'})}">${t('New customer','عميل جديد')}</a>
 <a class="button primary" href="${path('orders',{new:'order'})}">+ ${t('New order','طلب جديد')}</a>`;
 const content=$('#content');
 content.innerHTML='<p role="status">'+t('Loading orders…','تحميل الطلبات…')+'</p>';
 fetch('/api/approvals',{method:'POST',headers:{'Content-Type':'application/json','X-Dukaan':'proof'},body:JSON.stringify({action:'list'})})
 .then(async response=>{
  if(response.status===403){gate();$('#logout').hidden=true;return}
  if(!response.ok)throw Error();
  const {orders}=await response.json();
  if(!content.isConnected)return;
  content.innerHTML=`<div class="metrics">${Object.keys(status).map(state=>`<button data-state="${state}" aria-pressed="false"><span class="dot ${state}"></span>${status[state]}<strong>${orders.filter(o=>o.state===state).length}</strong></button>`).join('')}</div>
  <div class="bar"><h2>${t('Recent orders','أحدث الطلبات')}</h2><a id="allOrders" href="${path('orders')}">${t('All orders','كل الطلبات')} ${arrow}</a></div>
  <input id="lookup" type="search" placeholder="${t('Search by customer or order number','ابحث باسم العميل أو رقم الطلب')}" aria-label="${t('Search orders','بحث في الطلبات')}">
  <div id="results"></div>`;
  let filter='';
  function draw(){
   $('#allOrders').href=path('orders',filter?{state:filter}:{});
   $('#allOrders').innerHTML=(filter?t('View filtered orders','عرض الطلبات المطابقة'):t('All orders','كل الطلبات'))+' '+arrow;
   const term=$('#lookup').value.trim().toLowerCase();
   const visible=orders.filter(o=>(!filter||o.state===filter)&&(o.name+' #'+o.number).toLowerCase().includes(term));
   $('#results').innerHTML=visible.slice(0,8).map(o=>`<a class="order" href="${path('orders',{order:o.id})}">
    <div><strong><bdi>${esc(o.name)}</bdi></strong><small><bdi>#${esc(o.number)}</bdi></small></div>
    <span class="badge ${o.state}">${status[o.state]}</span><small>${new Intl.DateTimeFormat(ar?'ar-QA':'en-GB',{day:'numeric',month:'short',timeZone:'Asia/Qatar'}).format(o.updated)}</small>${arrow}</a>`).join('')||
    '<p class="muted">'+t('No orders to show.','لا توجد طلبات لعرضها.')+'</p>';
  }
  $('#lookup').oninput=draw;
  for(const b of content.querySelectorAll('[data-state]'))b.onclick=()=>{
   filter=filter===b.dataset.state?'':b.dataset.state;
   for(const tile of content.querySelectorAll('[data-state]'))tile.setAttribute('aria-pressed',String(tile.dataset.state===filter));
   draw();
  };
  draw();
 }).catch(()=>{content.innerHTML='<p role="alert">'+errors.unavailable+'</p><a href="'+dashboard+'">'+t('Retry','إعادة المحاولة')+'</a>'});
}

async function show(){
 if(setup){
  try{await auth({action:'checkSetup',token:setup});return gate('setup')}
  catch(e){setup='';notify(errors[e.message]||errors.unavailable)}
 }
 const {user}=await api();
 if(!user?.role)return gate();
 const owner=user.role==='owner',all=owner||user.role==='admin';
 const allowed=all?Object.keys(workspaces):user.role==='orders'?['orders','customers']:[user.role];
 const next=params.get('next');
 if(allowed.includes(next)){
  params.delete('next');
  location.replace(path(next,Object.fromEntries(params)));return;
 }
 const team=owner&&location.hash==='#team';
 const title=team?t('Team access','صلاحيات الفريق'):t('Overview','نظرة عامة');
 $('#logout').hidden=false;
 $('#logout').onclick=async()=>{
  try{await auth({action:'logout'});location.replace(dashboard)}
  catch{notify(errors.unavailable)}
 };
 $('#lang').href='/dashboard'+(ar?'':'?lang=ar')+(team?'#team':'');
 main.innerHTML=`<div class="layout">
  <aside><div class="profile"><span class="avatar">${esc(Array.from(user.name||user.username||user.email)[0].toUpperCase())}</span>
  <div><strong><bdi>${esc(user.name||user.username||user.email)}</bdi></strong><small>${roles[user.role]}</small></div>
  <button id="menu" aria-expanded="false" aria-controls="sections">${t('Menu','القائمة')}</button></div>
  <nav id="sections" aria-label="${t('Dashboard','لوحة التحكم')}">
  <a href="${dashboard}" ${team?'':'aria-current="page"'}>${t('Overview','نظرة عامة')}</a>
  ${allowed.map(key=>`<a href="${path(key)}">${workspaces[key]}</a>`).join('')}
  ${owner?`<a href="#team" ${team?'aria-current="page"':''}>${t('Team access','صلاحيات الفريق')}</a>`:''}</nav></aside>
  <section class="workspace">
   <div class="bar heading"><h1>${title}</h1><div class="bar" id="actions"></div></div>
   <div id="content"></div>
  </section></div>`;
 $('#menu').onclick=()=>$('#menu').setAttribute('aria-expanded',String($('#menu').getAttribute('aria-expanded')!=='true'));
 if(!team)return overview(allowed);
 $('#actions').innerHTML=`<button id="copy" type="button">${t('Copy login link','نسخ رابط الدخول')}</button><button id="add" type="button" class="primary">+ ${t('Add member','إضافة عضو')}</button>`;
 $('#content').innerHTML=`<p class="muted">${t('Add a member, then send their private invitation. Only the owner can grant access.','أضف عضوًا ثم أرسل دعوته الخاصة. المالك وحده يمنح صلاحية الدخول.')}</p>
 <input type="search" id="findMember" aria-label="${t('Find a member','ابحث عن عضو')}" placeholder="${t('Find by name, username or email','ابحث بالاسم أو اسم المستخدم أو البريد')}">
 <div id="roster" aria-live="polite"></div>`;
 $('#findMember').oninput=()=>{
  const term=$('#findMember').value.trim().toLowerCase();
  for(const el of document.querySelectorAll('.person'))el.hidden=!el.textContent.toLowerCase().includes(term);
 };
 $('#add').onclick=()=>edit();
 $('#copy').onclick=async()=>{
  const url=location.origin+dashboard;
  try{await navigator.clipboard.writeText(url);notify(t('Login link copied.','تم نسخ رابط الدخول.'))}
  catch{window.prompt(t('Copy login link','نسخ رابط الدخول'),url)}
 };
 await listMembers();
}
function render(){
 show().catch(()=>{
  main.innerHTML=`<p class="error" role="alert">${errors.unavailable}</p><a class="button" href="${dashboard}">${t('Retry','إعادة المحاولة')}</a>`;
 }).finally(()=>main.setAttribute('aria-busy','false'));
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#setup='))location.reload();else render()});
render();
