// The readable locale URL also serves a complete catalogue when scripts are unavailable.
(()=>{
  const locale=location.pathname.split('/')[1],initial=document.querySelector('meta[name="dukaan-route"]')?.content;
  if((locale&&!['en','ar'].includes(locale))||!initial)return;
  if(!location.hash)history.replaceState(history.state,'',location.pathname+location.search+initial);
  let renderedPath=location.pathname;
  function sync(){
    const route=location.hash.slice(1);
    const language=document.documentElement.lang==='ar'?'ar':'en';
    const path=route==='/'?'/'+language:/^\/shop(?:\/collection\/(?:uv|print|decor|jewellery|gifts))?$/.test(route)?'/'+language+route:'/site/';
    const url=new URL(location.href);url.pathname=path;
    if(path==='/site/')url.searchParams.set('lang',language);else url.searchParams.delete('lang');
    history.replaceState(history.state,'',url);
    renderedPath=location.pathname;
  }
  window.addEventListener('hashchange',sync);
  // Back/forward between a readable URL and /site/ does not emit hashchange.
  window.addEventListener('popstate',()=>{
    if(location.pathname===renderedPath)return;
    render();sync();
  });
  window.addEventListener('dukaan-language',sync);
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey)return;
    const link=e.target.closest('a[href^="#/"]');
    if(link&&!link.target){e.preventDefault();location.hash=link.getAttribute('href');}
  });
})();
