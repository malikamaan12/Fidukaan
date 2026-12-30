/* Local moves within a working design leave its hash, uploads and current draft intact. */
function workspaceNavigation(items) {
  return `<nav class="work-links" aria-label="${studioText('On this page','في هذه الصفحة')}">
    ${items.map(([id,en,ar])=>`<button type="button" data-work-jump="${id}" aria-controls="${id}">${studioText(en,ar)}</button>`).join('')}
  </nav>`;
}

function teamNavigation(active) {
  const sections=[
    ['enquiries','#/admin','Enquiries','الاستفسارات'],
    ['approvals','/site/approvals?admin=1&lang='+lang,'Order approvals','اعتماد الطلبات'],
    ['catalogue','#/admin/catalogue','Product catalogue','كتالوج المنتجات'],
    ['offers','#/admin/offers','Offers & discounts','العروض والخصومات'],
    ['marketing','#/admin/marketing','Email marketing','التسويق بالبريد'],
    ['inventory','#/admin/inventory','Chain inventory','مخزون السلاسل'],
    ['partners','#/admin/partners','Partner accounts','حسابات الشركاء'],
    ['activity','#/admin/activity','Shop activity','نشاط المتجر']
  ];
  return `<nav class="team-sections" aria-label="${studioText('Team workspace','مساحة الفريق')}">
    ${sections.map(([id,path,en,ar])=>`<a href="${path}"${id===active?' aria-current="page"':''}>${studioText(en,ar)}${id==='inventory'?'<span data-inventory-badge hidden></span>':''}</a>`).join('')}
  </nav>`;
}

function jumpToWorkspace(id) {
  const target=document.getElementById(id);
  if(!target || target.closest('[hidden],[inert]'))return;
  if(!target.hasAttribute('tabindex') && !target.matches('a,button,input,select,textarea'))target.tabIndex=-1;
  target.focus({preventScroll:true});
  const motionOff=matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('motion-paused');
  target.scrollIntoView({block:'start',behavior:motionOff?'instant':'smooth'});
}

document.addEventListener('click',event=>{
  const control=event.target.closest?.('[data-work-jump]');
  if(control && !event.defaultPrevented)jumpToWorkspace(control.dataset.workJump);
  if(event.target.closest?.('.studio-menu a'))event.target.closest('.studio-menu').open=false;
});

// Product editors replace their inner navigation after their saved design loads.
document.addEventListener('pointerdown',event=>{
  const menu=document.querySelector('.studio-menu[open]');
  if(menu && !menu.contains(event.target))menu.open=false;
},{passive:true});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const menu=document.querySelector('.studio-menu[open]');
  if(menu){menu.open=false;menu.querySelector('summary').focus();}
});
