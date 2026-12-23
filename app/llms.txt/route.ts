import {env} from 'cloudflare:workers';
import {livePieces} from '../../lib/shop-index';
import {shopProductOpen} from '../../lib/shop-availability';
import {readAvailability} from '../../lib/shop-availability-store';
import {shopCardDescription} from '../../lib/shop-catalogue';
import {productPath} from '../../lib/shop-urls';
import {guides,latestGuides} from '../../lib/guide-pages';
import {guideRoot} from '../../lib/guide-library.mjs';

// A human-readable index of the live catalogue. Keep pricing and availability
// authoritative on the corresponding product pages.
const plain=(s:string)=>s.replace(/\s+/g,' ').replace(/([\\[\]<>*_`])/g,'\\$1').trim();
export async function GET(request:Request){
  if(!env.DB)return new Response(null,{status:503});
  const origin=new URL(request.url).origin;
  const [catalogue,policy,{latest,archives}]=await Promise.all([livePieces(env.DB),readAvailability(env.DB),latestGuides(env.DB)]);
  const items=catalogue.filter(p=>shopProductOpen(p,policy)).sort((a,b)=>a.sku.localeCompare(b.sku));
  const lines=['# Dukaan | دكان','','> Dukaan is a personalised gift and 3D printing studio in Qatar. Prices are in Qatari riyals (QAR). Ask the studio for a quote when a price is not listed.',
    '','## Studio','',
    '- [Dukaan in English]('+origin+'/en)',
    '- [دكان بالعربية]('+origin+'/ar)',
    '- [Contact Dukaan]('+origin+'/en/contact) · [تواصل مع دكان]('+origin+'/ar/contact) · info@fidukaan.com',
    '- [Sitemap]('+origin+'/sitemap.xml)'];
  if(items.length){
    lines.push('','## Shop','','- [Shop]('+origin+'/en/shop) · [المتجر]('+origin+'/ar/shop)','');
    for(const p of items){
      lines.push('- ['+plain(p.name[0])+']('+origin+productPath('en',p.sku)+') · ['+plain(p.name[1])+']('+origin+productPath('ar',p.sku)+') — '+plain(shopCardDescription(p,'en')));
    }
  }
  lines.push('','## Practical guides · أدلة الطباعة والهدايا في قطر','',
    '- [3D printing and gift guides for Qatar]('+origin+guideRoot('en')+') · [الأدلة بالعربية]('+origin+guideRoot('ar')+')');
  for(const g of [...latest,...guides])lines.push('- ['+plain(g.title)+']('+origin+guideRoot('en')+'/'+g.slug+') · ['+plain(g.titleAr)+']('+origin+guideRoot('ar')+'/'+g.slug+')');
  for(const day of archives)lines.push('- [Guides '+day+']('+origin+'/en/guides/archive/'+day+') · [أدلة '+day+']('+origin+'/ar/guides/archive/'+day+')');
  return new Response(lines.join('\n')+'\n',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
}
