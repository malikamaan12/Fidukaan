// Escape markup before embedding catalogue text in a script data block.
export const structured=(graph:unknown[])=>'<script type="application/ld+json">'+
  JSON.stringify({'@context':'https://schema.org','@graph':graph}).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026')+'</script>';
export const organization=(origin:string)=>({
  '@type':'Organization','@id':origin+'/#studio',name:'Dukaan',alternateName:'دكان',url:origin+'/',
  logo:origin+'/site/brand/dukaan-touch.png',email:'info@fidukaan.com',areaServed:{'@type':'Country',name:'Qatar'},
  contactPoint:{'@type':'ContactPoint',contactType:'customer service',email:'info@fidukaan.com',
    url:origin+'/en/contact',availableLanguage:['English','Arabic'],areaServed:'QA'},
  sameAs:['https://www.facebook.com/fidukaan/','https://www.instagram.com/fidukaan/','https://www.tiktok.com/@fidukaan',
    'https://www.snapchat.com/@fidukaan','https://www.threads.com/@fidukaan','https://www.youtube.com/@fidukaan',
    'https://www.pinterest.com/fidukaan/','https://x.com/fidukaan']
});
export function breadcrumbs(origin:string,lang:string,parts:string[][]){
  const base=origin+'/'+lang;
  return {'@type':'BreadcrumbList',itemListElement:[[lang==='ar'?'دكان':'Dukaan',base],[lang==='ar'?'المتجر':'Shop',base+'/shop'],...parts]
    .map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))};
}
