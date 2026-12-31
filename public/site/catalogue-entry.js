// The server supplies a route for each public page. Hashes are still used for
// in-progress work (customisers, private bags and the team workspace).
(()=>{
  const page=document.querySelector('meta[name="dukaan-route"]')?.content;
  const locale=()=>document.documentElement.lang==='ar'?'ar':'en';
  const path=route=>ServiceQuotes.publicPath(locale(),route);
  window.studioRoute=()=>location.hash.startsWith('#/')?location.hash:page||'#/';
  const title=document.title,description=document.querySelector('meta[name=description]'),summary=description?.content;
  let renderedPath=location.pathname;
  function sync(){
    const url=new URL(location.href);
    renderedPath=url.pathname;
    if(!url.hash.startsWith('#/')&&page){
      document.title=title;
      if(description)description.content=summary;
      return;
    }
    const route=window.studioRoute();
    const destination=path(route);
    if(destination){
      const explicit=url.searchParams.get('lang');
      const language=!page&&['en','ar'].includes(explicit)?explicit:locale();
      url.pathname=ServiceQuotes.publicPath(language,route);
      url.searchParams.delete('lang');
      url.hash='';
      // Reload the matching HTML so each page keeps its own canonical,
      // language alternates, product media and structured data.
      location.replace(url.href);
    }else if((url.pathname==='/dashboard/partners'&&route.startsWith('#/admin/'))||
             (url.pathname==='/partners'&&route.startsWith('#/partners'))){
      // Keep the current workspace and its staff navigation on internal moves.
      return;
    }else if(page&&url.pathname!=='/site/'){
      url.pathname='/site/';
      url.searchParams.set('lang',locale());
      history.replaceState(history.state,'',url);
      renderedPath=url.pathname;
    }
  }
  window.addEventListener('hashchange',sync);
  // Back/Forward across a path changed by replaceState emits popstate only.
  window.addEventListener('popstate',()=>{
    if(location.pathname!==renderedPath)window.dispatchEvent(new Event('hashchange'));
  });
  // Upgrade existing bookmarks after the app has read referral and invite codes.
  window.addEventListener('DOMContentLoaded',sync,{once:true});

  const selector='a[href^="#/"]';
  function upgrade(a){
    const href=path(a.getAttribute('href'));
    if(href)a.setAttribute('href',href);
  }
  function links(root){
    if(root.nodeType!==1)return;
    if(root.matches(selector))upgrade(root);
    root.querySelectorAll(selector).forEach(upgrade);
  }
  // Editors and quick views insert links after the initial page render.
  new MutationObserver(records=>{
    for(const r of records){
      if(r.type==='attributes'){
        if(r.target.matches(selector))upgrade(r.target);
      }else r.addedNodes.forEach(links);
    }
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['href']});
  links(document.body);
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey)return;
    const link=e.target.closest(selector);
    if(link&&!link.target){
      const route=link.getAttribute('href');
      if(path(route)){upgrade(link);return;}
      e.preventDefault();location.hash=route;
    }
  });
})();
