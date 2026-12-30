/* Local moves within a working design leave its hash, uploads and current draft intact. */
function workspaceNavigation(items) {
  return `<nav class="work-links" aria-label="${studioText('On this page','في هذه الصفحة')}">
    ${items.map(([id,en,ar])=>`<button type="button" data-work-jump="${id}" aria-controls="${id}">${studioText(en,ar)}</button>`).join('')}
  </nav>`;
}

// The API authorizes each operation. Limit the menu to the signed-in workspace.
let dashboardRole;
async function syncTeamNavigation(){
  if(!location.hash.startsWith('#/admin'))return;
  const route=location.hash,locale=document.documentElement.lang==='ar'?'ar':'en';
  const dashboard='/dashboard?lang='+locale;
  try{
    const response=await fetch('/api/team',{cache:'no-store'});
    if(!response.ok||route!==location.hash)return;
    const {user}=await response.json();
    if(route!==location.hash)return;
    dashboardRole=user?.role;
    if((!dashboardRole&&/^#\/admin\/?$/.test(route))||dashboardRole==='orders'||
       (dashboardRole==='inventory'&&!route.startsWith('#/admin/inventory'))){
      location.replace(dashboard);
      return;
    }
    if(dashboardRole==='inventory'){
      for(const a of document.querySelectorAll('.team-sections a')){
        if(!a.hash.startsWith('#/admin/inventory')&&a.pathname!=='/dashboard')a.remove();
      }
      for(const a of document.querySelectorAll('a[href="#/admin"]'))a.href=dashboard;
    }
  }catch{/* The existing workspace renders its own connection and login errors. */}
}
window.addEventListener('pageshow',syncTeamNavigation);
window.addEventListener('hashchange',()=>queueMicrotask(syncTeamNavigation));

function teamNavigation(active) {
  const sections=[
    ['dashboard','/dashboard?lang='+lang,'Team dashboard','لوحة الفريق'],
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
    ${sections.filter(([id])=>dashboardRole!=='inventory'||['dashboard','inventory'].includes(id)).map(([id,path,en,ar])=>`<a href="${path}"${id===active?' aria-current="page"':''}>${studioText(en,ar)}${id==='inventory'?'<span data-inventory-badge hidden></span>':''}</a>`).join('')}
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
