/* Local moves within a working design leave its hash, uploads and current draft intact. */
// Register before the main router. The staff scripts are loaded on first use.
window.addEventListener('hashchange',event=>{
  if(event.oldURL&&typeof enquiryDrafts!=='undefined'&&!enquiryDrafts.allow()){
    history.replaceState(history.state,'',event.oldURL);
    event.stopImmediatePropagation();
  }
});

function workspaceNavigation(items) {
  return `<nav class="work-links" aria-label="${studioText('On this page','في هذه الصفحة')}">
    ${items.map(([id,en,ar])=>`<button type="button" data-work-jump="${id}" aria-controls="${id}">${studioText(en,ar)}</button>`).join('')}
  </nav>`;
}

// The API authorizes each operation. Limit the menu to the signed-in workspace.
function staffPage(key){
  return '/dashboard'+(key==='dashboard'?'':'/'+key)+(lang==='ar'?'?lang=ar':'');
}
let dashboardRole;
async function syncTeamNavigation(){
  const route=window.studioRoute?.()||location.hash;
  if(!route.startsWith('#/admin'))return;
  const page=route.split('/')[2]||'enquiries';
  if(location.hostname==='fidukaan.fidukaan.workers.dev'){
    const target=new URL('/dashboard', 'https://fidukaan.com');
    if(lang==='ar')target.searchParams.set('lang','ar');
    if(['enquiries','catalogue','offers','marketing','inventory','partners','activity'].includes(page))target.pathname+='/'+page;
    else target.hash=route;
    location.replace(target.href);
    return;
  }
  try{
    const response=await fetch('/api/team',{cache:'no-store'});
    if(!response.ok)return;
    const {user}=await response.json();
    if(route!==(window.studioRoute?.()||location.hash))return;
    dashboardRole=user?.role;
    if(!dashboardRole||dashboardRole==='orders'||(dashboardRole==='inventory'&&page!=='inventory')){
      location.replace(staffPage('dashboard'));return;
    }
    if(dashboardRole==='inventory'){
      for(const a of document.querySelectorAll('.team-sections a')){
        if(!['/dashboard/inventory','/dashboard'].includes(a.pathname))a.remove();
      }
    }
    for(const a of document.querySelectorAll('a[href="#/admin"]'))a.href=staffPage('dashboard');
  }catch{/* The workspace renders its own connection errors. */}
}
window.addEventListener('pageshow',syncTeamNavigation);
window.addEventListener('hashchange',()=>queueMicrotask(syncTeamNavigation));

function teamNavigation(active) {
  const sections=[
    ['dashboard',staffPage('dashboard'),'Team dashboard','لوحة الفريق'],
    ['enquiries',staffPage('enquiries'),'Enquiries','الاستفسارات'],
    ['customers','#/admin/customers','Customers','العملاء'],
    ['approvals',staffPage('orders'),'Order approvals','اعتماد الطلبات'],
    ['market','#/admin/market','Marketplace','سوق البائعين'],
    ['catalogue',staffPage('catalogue'),'Product catalogue','كتالوج المنتجات'],
    ['offers',staffPage('offers'),'Offers & discounts','العروض والخصومات'],
    ['marketing',staffPage('marketing'),'Email marketing','التسويق بالبريد'],
    ['inventory',staffPage('inventory'),'Chain inventory','مخزون السلاسل'],
    ['partners',staffPage('partners'),'Partner accounts','حسابات الشركاء'],
    ['activity',staffPage('activity'),'Shop activity','نشاط المتجر']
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
