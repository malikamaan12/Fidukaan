// The readable locale URL also serves a complete catalogue when scripts are unavailable.
(()=>{
  const locale=location.pathname.split('/')[1],initial=document.querySelector('meta[name="dukaan-route"]')?.content;
  if((locale&&!['en','ar'].includes(locale))||!initial)return;
  if(!location.hash)history.replaceState(history.state,'',location.pathname+location.search+initial);
  function sync(){
    const route=location.hash.slice(1);
    const language=document.documentElement.lang==='ar'?'ar':'en';
    const path=route==='/'?'/'+language:/^\/shop(?:\/collection\/(?:uv|print|decor|jewellery|gifts))?$/.test(route)?'/'+language+route:'/site/';
    const url=new URL(location.href);url.pathname=path;
    if(path==='/site/')url.searchParams.set('lang',language);else url.searchParams.delete('lang');
    history.replaceState(history.state,'',url);
  }
  window.addEventListener('hashchange',sync);
  window.addEventListener('dukaan-language',sync);
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey)return;
    const link=e.target.closest('a[href^="#/"]');
    if(link&&!link.target){e.preventDefault();location.hash=link.getAttribute('href');}
  });
})();
