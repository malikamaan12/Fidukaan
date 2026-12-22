const MailDesk=(()=>{
  const t=(a,b)=>studioText(a,b),endpoint='/api/admin/marketing';
  const label={
    subscribed:['Subscribed','مشترك'],none:['No opt-in','دون اشتراك'],suppressed:['Blocked','محظور'],unsubscribed:['Opted out','ألغى الاشتراك'],
    draft:['Draft','مسودة'],template:['Template','قالب'],scheduled:['Scheduled','مجدولة'],running:['Sending','قيد الإرسال'],
    complete:['Finished','اكتملت'],paused:['Paused','متوقفة مؤقتًا'],cancelled:['Cancelled','ملغاة'],
    pending:['Waiting','انتظار'],sending:['In progress','قيد الإرسال'],accepted:['Accepted by Resend','قبلها Resend'],
    unknown:['Unconfirmed','غير مؤكدة'],failed:['Rejected','مرفوضة'],skipped:['Skipped','تم تجاوزها']
  };
  const status=s=>label[s]?t(...label[s]):esc(s);
  const date=n=>n?new Date(n).toLocaleString(lang==='ar'?'ar-QA':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Qatar'}):'—';
  const presets=[
    ['New collection','A different kind of night light','A skyline after sunset','Hi {{name}}, choose the Doha skyline, a crescent or a pair of wings. Tell us which wall you have in mind and we’ll quote the light and mounting together.','See the projections','/en/products/luma-wall-projection-lamp','shadow-skyline','en'],
    ['First order','Which print will you pick?','Your first print','Hi {{name}}, check the current welcome offer. Choose one eligible piece and request your delivery quote before you decide.','Explore the offer','/en','tyre-initial-keyring','en','prospects'],
    ['Studio newsletter','A small change for your desk','A place for every pen','Hi {{name}}, meet the hoodie pen cup. Pick a colour and make a little room for your favourite pens.','Make it yours','/en/products/hoodie-name-pen-cup','hoodie-name-pen-cup','en'],
    ['مجموعة الإضاءة','أي ظلّ تختار لجدارك؟','ضوء من الدوحة','أهلًا {{name}}، اختر أفق الدوحة أو الهلال والنجوم أو جناحي الصقر. أخبرنا عن جدارك لتحصل على عرض يشمل الإضاءة والتثبيت.','شاهد التصاميم','/ar/products/luma-wall-projection-lamp','shadow-moon','ar'],
    ['رسالة المتجر','لمسة جديدة لمكتبك','مساحة لأقلامك','أهلًا {{name}}، اختر لون حامل الأقلام بتصميم الهودي وأضف لمستك الخاصة.','اختر اللون','/ar/products/hoodie-name-pen-cup','hoodie-name-pen-cup','ar']
  ].map(([title,subject,headline,body,button,path,image,locale,segment='all'])=>({title,subject,headline,body,button,path,image,locale,segment}));
  const action=(id,text,key='',primary=false)=>`<button type="button" class="${primary?'pill':'secondary'}" data-mail="${id}" data-key="${esc(key)}">${esc(text)}</button>`;
  function page(){
    return `<main class="team-page growth-page">${studioNavigation('#/shop',t('View shop','المتجر'))}<div class="team-heading wrap">${teamNavigation('marketing')}<h1>${t('Email marketing','التسويق بالبريد')}</h1></div>
      <section class="section"><div class="wrap mail-desk"><p data-feedback role="status" aria-live="polite"></p><div data-mail-body>${L().loading}</div></div></section>${footer()}</main>`;
  }
  function mount(){
    const host=document.querySelector('.mail-desk'),root=host.querySelector('[data-mail-body]'),feedback=host.querySelector('[data-feedback]');
    let data,active=null,seed=null,offset=0,search='',filter='all',busy=false,controller=new AbortController();
    const api=async body=>{
      const r=await fetch(endpoint+(body?'':'?'+new URLSearchParams({search,page:offset,status:filter})),{
        signal:controller.signal,cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
      });
      const item=await r.json();
      if(!r.ok)throw Error(item.error);return item;
    };
    const options=(values,value)=>values.map(([id,text])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(text)}</option>`).join('');
    const find=id=>data.projects.find(p=>p.id===id);
    const editButtons=p=>['draft','template'].includes(p.state)?
      action('edit',t('Edit','تعديل'),p.id)+action('delete',t('Delete','حذف'),p.id):
      (p.state==='running'?action('pause',t('Pause','إيقاف مؤقت'),p.id):p.state==='paused'?action('resume',t('Resume','استئناف'),p.id):'')+
      (['scheduled','running','paused'].includes(p.state)?action('cancel',t('Cancel','إلغاء'),p.id):'');
    function dashboard(){
      const count=key=>data.stats.filter(r=>!key||key===r.marketing).reduce((a,r)=>a+r.n,0);
      root.innerHTML=`<div class="ops-summary">${['','subscribed','unsubscribed','suppressed'].map(k=>`<div>${k?status(k):t('Verified members','الأعضاء الموثّقون')}<strong>${count(k)}</strong></div>`).join('')}</div>
        <div class="ops-actions">${action('new',t('New campaign','حملة جديدة'),'',true)}${action('template',t('Create template','إنشاء قالب'))}${action('refresh',t('Refresh','تحديث'))}</div>
        ${data.ready?'':`<p>${t('Resend is unavailable. You can still save drafts.','الإرسال غير متاح. يمكنك حفظ المسودات.')}</p>`}
        <h2>${t('Start with a template','ابدأ بقالب')}</h2><div class="mail-designs">${presets.map((s,i)=>`<button data-mail="preset" data-key="${i}"><img src="shop-media/in-use/${s.image}.webp" alt=""><b>${esc(s.title)}</b></button>`).join('')}</div>
        <h2>${t('Campaigns & saved templates','الحملات والقوالب المحفوظة')}</h2>
        ${data.projects.map(p=>`<article class="mail-row"><div><b dir="auto">${esc(p.content.title)}</b> · ${status(p.state)} · ${p.content.locale.toUpperCase()}<br><small>${date(p.due||p.updated)} · Doha ${p.total?' · '+p.total+' · '+data.log.filter(l=>l.project===p.id).map(l=>status(l.state)+' '+l.n).join(' / '):''}</small></div><div class="ops-actions">${action('copy',t('Use a copy','استخدام نسخة'),p.id)}${editButtons(p)}</div></article>`).join('')||t('No campaigns yet.','لا توجد حملات.') }
        <h2 id="mail-directory">${t('Member directory','سجل الأعضاء')} · ${data.count}</h2>
        <form class="ops-actions" data-search><input name="search" type="search" placeholder="${t('Name or email','الاسم أو البريد')}" value="${esc(search)}" maxlength="180">
        <select name="status" aria-label="${t('Subscription status','حالة الاشتراك')}">${options([['all',t('All members','كل الأعضاء')],...['subscribed','none','unsubscribed','suppressed'].map(k=>[k,status(k)])],filter)}</select>
        <button class="pill">${t('Find','بحث')}</button>${action('csv',t('Export this page','تصدير الصفحة'))}</form>
        <div class="table-wrap"><table class="admin-table"><thead><tr>${[t('Member','العضو'),t('Joined · Doha','مسجّل منذ'),t('Email status','حالة البريد'),t('Updated · Doha','آخر تغيير'),t('Actions','إجراءات')].map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>
        ${data.people.map(m=>`<tr><td><bdi>${esc(m.name||'—')}</bdi> · ${m.locale}<br><bdi>${esc(m.email)}</bdi></td><td>${date(m.joined)}</td><td>${status(m.marketing)}</td><td>${date(m.consent)}</td><td>${m.marketing!=='suppressed'?action('suppress',t('Block marketing','حظر التسويق'),m.id):'—'}</td></tr>`).join('')}</tbody></table></div>
        <div class="ops-actions">${offset?action('prev',t('Previous','السابق')):''}${(offset+1)*40<data.count?action('next',t('Next','التالي')):''}</div>`;
    }
    async function refresh(directory=false){
      data=await api();dashboard();
      if(directory)root.querySelector('#mail-directory').scrollIntoView();
    }
    function editor(s={},p=null,template=false){
      active=p;seed=template;
      const field=(name,label,max,defaultValue='')=>`<label>${label}<input dir="auto" name="${name}" value="${esc(s[name]||defaultValue)}" maxlength="${max}" required></label>`;
      root.innerHTML=`<div class="ops-actions">${action('back',t('Back','الرجوع'))}<h2>${template?t('Template','القالب'):t('Campaign','الحملة')}</h2></div>
        <div class="mail-compose"><form data-compose>
        ${field('title',t('Internal title','العنوان الداخلي'),90)}${field('subject',t('Subject','الموضوع'),135)}
        <label>${t('Subscribers by language','المشتركون حسب اللغة')}<select name="locale">${options([['en','English'],['ar','العربية'],['all',t('Both languages','اللغتان')]],s.locale||lang)}</select></label>
        <label>${t('Audience','الجمهور')}<select name="segment">${options([['all',t('All subscribers','جميع المشتركين')],['prospects',t('No approved orders','دون طلبات معتمدة')],['buyers',t('Approved orders','طلبات معتمدة')]],s.segment)}</select></label>
        <label>${t('Image','الصورة')}<select name="image">${options([['',t('Text only','نص فقط')],...['falcon-wall-projection-lamp','shadow-palm','shadow-skyline','shadow-moon','spiral-vase','joyful-planter','hoodie-name-pen-cup','articulated-fox-charm','cookie-coaster','name-pencil-topper','tyre-initial-keyring','cheese-phone-rest','pebble-cable-organiser'].map(k=>[k,k.replaceAll('-',' ')])],s.image)}</select></label>
        ${field('headline',t('Headline','العنوان'),125)}<label>${t('Message · use {{name}} for the member’s name','الرسالة · استخدم {{name}} لاسم العضو')}<textarea name="body" dir="auto" required maxlength="4000" rows="6">${esc(s.body||'')}</textarea></label>
        ${field('button',t('Button label','نص الزر'),48,t('View the shop','المتجر'))}${field('path',t('Shop path, e.g. /en/shop or /en/products/spiral-vase','مسار المتجر مثل /ar/shop'),160,'/'+lang+'/shop')}
        <div class="ops-actions"><button class="pill">${t('Save','حفظ')}</button>${action('preview',t('Preview','معاينة'))}${active?action('test',t('Test to info@fidukaan.com','تجربة إلى info@fidukaan.com')):''}</div>
        ${active&&!template?`<fieldset><legend>${t('Release saved version','إطلاق النسخة المحفوظة')}</legend>
        <label>${t('Doha time · leave blank to send now','توقيت الدوحة · اتركه فارغاً للإرسال الآن')}<input type="datetime-local" data-time></label>
        ${action('schedule',t('Review & schedule','مراجعة وجدولة'))}</fieldset>`:''}</form>
        <section><strong data-subject></strong><iframe sandbox title="Email preview"></iframe></section></div>`;
      root.scrollIntoView({block:'start'});
    }
    const values=()=>Object.fromEntries(new FormData(root.querySelector('[data-compose]')));
    async function preview(){
      const form=root.querySelector('[data-compose]');
      if(!form.reportValidity())return;
      const res=await api({action:'preview',content:values()});
      root.querySelector('iframe').srcdoc=res.html.replace('src="https://fidukaan.com/site/shop-media/','src="/site/shop-media/');
      root.querySelector('[data-subject]').textContent=res.count+' '+t('eligible','مؤهل')+' · '+res.subject;
      return res;
    }
    async function run(kind,key){
      if(busy)return;
      busy=true;feedback.textContent='';host.setAttribute('aria-busy','true');
      try{
        const p=key?find(key):active;
        if(kind==='new'||kind==='template')return editor({},null,kind==='template');
        if(kind==='copy'||kind==='preset'||kind==='edit'){
          editor(kind==='preset'?presets[Number(key)]:p.content,kind==='edit'?p:null,kind==='edit'&&p.state==='template');
          await preview();return;
        }
        if(kind==='preview'){await preview();return;}
        if(kind==='save'){
          const {id}=await api({action:'save',content:values(),template:seed,id:active?.id,revision:active?.revision});
          data=await api();const saved=find(id);editor(saved.content,saved,seed);await preview();
          feedback.textContent=t('Saved.','تم الحفظ.');return;
        }
        if(kind==='schedule'||kind==='test'){
          if(Object.entries(values()).some(([k,v])=>active.content[k]!==v))throw Error('dirty');
          const res=await preview();if(!res)return;
          const time=root.querySelector('[data-time]')?.value,due=time?Date.parse(time+':00+03:00'):0;
          const warning=kind==='test'?t('Send a preview to info@fidukaan.com?','إرسال نسخة تجريبية إلى info@fidukaan.com؟'):
            t('Send to all eligible subscribers at dispatch? Current count ','إرسال لكل المؤهلين وقت الإرسال؟ العدد الآن ')+res.count+' · '+(due?date(due):t('Now','الآن'))+' · '+res.subject;
          if(!confirm(warning))return;
          await api({action:kind,id:p.id,revision:p.revision,confirm:true,due});
          if(kind==='test'){feedback.textContent=t('Test accepted by Resend.','قبلت الخدمة رسالة الاختبار.');return;}
        }else if(['pause','cancel','resume','delete','suppress'].includes(kind)){
          if(!confirm(kind==='suppress'?t('Permanently block marketing for this member?','حظر التسويق لهذا العضو نهائياً؟'):t('Confirm this campaign change?','تأكيد تغيير الحملة؟')))return;
          await api({action:kind,id:key,revision:p?.revision});
        }else if(kind==='csv'){
          return DukaanOperations.download([['Name','Email','Language','Status','Joined','Preference time'],...data.people.map(m=>[m.name||'',m.email,m.locale,m.marketing,date(m.joined),date(m.consent)])],'dukaan-members-'+(offset+1)+'.csv');
        }else if(kind==='search'){
          const v=new FormData(root.querySelector('[data-search]'));filter=v.get('status');search=v.get('search');offset=0;
        }else if(kind==='next')offset++;else if(kind==='prev')offset--;
        active=null;await refresh(['search','next','prev','suppress'].includes(kind));
      }catch(e){
        if(controller.signal.aborted)return;
        feedback.textContent=({dirty:t('Save your edits first.','احفظ التغييرات أولاً.'),link:t('Use a Dukaan product or shop path.','استخدم مسار المتجر أو المنتج.'),
          empty:t('No eligible subscribers.','لا يوجد مشتركون مؤهلون.'),stale:t('This version has changed. Refresh and review.','تغيرت النسخة. حدّث الصفحة وراجعها.')})[e.message]||t('Could not complete the request. Check the fields and try again.','تعذر إتمام الطلب، راجع الحقول وحاول مجددًا.');
        feedback.scrollIntoView();
      }finally{busy=false;host.removeAttribute('aria-busy');}
    }
    root.onclick=e=>{const el=e.target.closest('[data-mail]');if(el)run(el.dataset.mail,el.dataset.key);};
    root.onsubmit=e=>{e.preventDefault();run(e.target.matches('[data-search]')?'search':'save');};
    run('refresh');return ()=>controller.abort();
  }
  return {page,mount};
})();
