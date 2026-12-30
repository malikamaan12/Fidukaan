const $ = selector => document.querySelector(selector);
const main=$('main'),dialog=$('dialog'),editor=$('#editor');
const params=new URLSearchParams(location.search),ar=params.get('lang')==='ar';
const t=(en,arabic)=>ar?arabic:en, lang=t('en','ar');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const dashboard='/dashboard?lang='+lang;
const signOut='/signout-with-chatgpt?return_to='+encodeURIComponent(dashboard);
const teamHost=['fidukaan.com','www.fidukaan.com'].includes(location.hostname)?'https://fidukaan.fidukaan.workers.dev':'';
const arrow='<span class="arrow" aria-hidden="true">→</span>';
const roles={
 owner:t('Owner','المالك'),admin:t('Admin','مسؤول'),orders:t('Orders','الطلبات'),inventory:t('Inventory','المخزون')
};
const descriptions={
 admin:t('All shop tools, including customer data, pricing, payments and marketing. Only the owner manages team access.','كل أدوات المتجر بما فيها بيانات العملاء والأسعار والمدفوعات والتسويق. إدارة صلاحيات الفريق للمالك فقط.'),
 orders:t('Manage customers, orders, quotations, payments, approval links and PINs.','إدارة العملاء والطلبات وعروض الأسعار والمدفوعات وروابط الاعتماد ورموز الدخول.'),
 inventory:t('Manage chain stock, restocking and inventory reports.','إدارة مخزون السلاسل وتجديده وتقارير المخزون.')
};
const workspaces={
 admin:['/site/?lang='+lang+'#/admin',t('Shop dashboard','لوحة المتجر')],
 orders:['/site/approvals?admin=1&lang='+lang,t('Order approvals','اعتماد الطلبات')],
 inventory:['/site/?lang='+lang+'#/admin/inventory',t('Chain inventory','مخزون السلاسل')]
};
const errors={
 unavailable:t('Could not load your dashboard. Try again.','تعذر تحميل لوحة التحكم. حاول مجددًا.'),
 duplicate:t('This email is already on the team. Edit the existing account.','البريد الإلكتروني مسجل ضمن الفريق. عدّل الحساب الحالي.'),
 invalid:t('Check the name, email and role.','تحقق من الاسم والبريد الإلكتروني والدور.'),
 stale:t('This account changed. Refresh before editing again.','تغيّر الحساب. حدّث الصفحة قبل التعديل.'),
 denied:t('Access changed. Sign in again to continue.','تغيّرت الصلاحيات. سجّل الدخول من جديد للمتابعة.')
};
document.documentElement.lang=lang;
document.documentElement.dir=ar?'rtl':'ltr';
document.title=t('DUKAAN · Team dashboard','دكان · لوحة الفريق');
$('#shop').href='/'+lang;
$('#lang').textContent=t('العربية','English');
$('#lang').href='/dashboard?lang='+t('ar','en');
$('#logout').href=signOut;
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

function gate(user){
 const login=teamHost+'/signin-with-chatgpt?return_to='+encodeURIComponent(dashboard);
 main.innerHTML=`<section class="gate"><div>
 <span class="kicker">${t('DUKAAN Studio','استوديو دكان')}</span>
 <h1>${user?t('Access required','تحتاج إلى صلاحية'):t('Team sign in','دخول الفريق')}</h1>
 <p>${user?t('Ask the owner to give your email access to this dashboard.','اطلب من المالك منح بريدك صلاحية الدخول إلى لوحة التحكم.')+' <bdi>'+esc(user.email)+'</bdi>':
  t('Use your team email to receive a one-time sign-in code.','استخدم بريدك الإلكتروني المسجّل ضمن الفريق لتلقي رمز دخول لمرة واحدة.')}</p>
 <a id="login" class="button primary" href="${esc(user?signOut:login)}">${user?t('Switch account','تبديل الحساب'):t('Continue with email','المتابعة بالبريد الإلكتروني')} ${arrow}</a>
 </div><img src="/site/shop-media/in-use/spiral-vase.webp" alt=""></section>`;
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
 `<p class="muted">${t('Share the login page with the member after saving. No invitation is sent automatically.','شارك صفحة الدخول مع العضو بعد الحفظ. لن تُرسل دعوة تلقائيًا.')}</p>`}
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
   <div><h3><bdi>${esc(m.name)}</bdi></h3><small><bdi>${esc(m.email)}</bdi></small></div>
   <span class="role">${roles[m.role]}</span>
   ${m.enabled?'':'<span class="role off">'+t('Disabled','معطّل')+'</span>'}
   <button type="button" data-edit="${i}" aria-label="${t('Edit','تعديل')} ${esc(m.name)}">${t('Edit','تعديل')}</button>
  </article>`).join('')||`<p class="muted">${t('Only you have access. Add a member to share a workspace.','أنت الوحيد المخوّل بالدخول. أضف عضوًا لمشاركة مساحة العمل.')}</p>`;
  for(const button of roster.querySelectorAll('[data-edit]'))button.onclick=()=>edit(members[Number(button.dataset.edit)]);
 }catch(e){roster.innerHTML='<p class="error" role="alert">'+(errors[e.message]||errors.unavailable)+'</p>'}
}

async function show(){
 const {user}=await api();
 $('#logout').hidden=!user;
 if(!user?.role)return gate(user);
 const owner=user.role==='owner',all=owner||user.role==='admin';
 const sections=all?Object.keys(workspaces):[user.role];
 main.innerHTML=`<section class="identity"><div>
 <h1>${t('Team dashboard','لوحة الفريق')}</h1>
 <p>${user.name?'<bdi>'+esc(user.name)+'</bdi> · ':''}<bdi>${esc(user.email)}</bdi></p></div>
 <span class="role">${roles[user.role]}</span></section>
 <nav class="desks" aria-label="${t('Workspaces','مساحات العمل')}">${sections.map(key=>{
   const [path,label]=workspaces[key];
   return `<a class="desk" href="${path}">${label}${arrow}</a>`;
 }).join('')}</nav>
 ${owner?`<section class="team"><div class="bar"><h2>${t('Team access','صلاحيات الفريق')}</h2>
 <nav><button id="copy" type="button">${t('Copy login link','نسخ رابط الدخول')}</button>
 <button id="add" type="button" class="primary">${t('Add member','إضافة عضو')}</button></nav></div>
 <div id="roster" aria-live="polite"></div></section>`:''}`;
 if(!owner)return;
 $('#add').onclick=()=>edit();
 $('#copy').onclick=async()=>{
  const url=(location.hostname==='fidukaan.fidukaan.workers.dev'?'https://fidukaan.com':location.origin)+dashboard;
  try{await navigator.clipboard.writeText(url);notify(t('Login link copied.','تم نسخ رابط الدخول.'))}
  catch{window.prompt(t('Copy login link','نسخ رابط الدخول'),url)}
 };
 await listMembers();
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
show().catch(()=>{
 main.innerHTML=`<p class="error" role="alert">${errors.unavailable}</p><a class="button" href="${dashboard}">${t('Retry','إعادة المحاولة')}</a>`;
}).finally(()=>main.setAttribute('aria-busy','false'));
