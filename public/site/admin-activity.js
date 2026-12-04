function shopActivityPage(){
  const t=studioText;
  return '<main class="team-page">'+studioNavigation('#/shop',t('View shop','عرض المتجر'))+
    '<div class="team-heading wrap">'+teamNavigation('activity')+'<h1>'+t('Shop activity','نشاط المتجر')+'</h1><p>'+
    t('Last 30 days in Qatar. Counts describe actions. A customer can start more than one design.','آخر ٣٠ يوماً بتوقيت قطر. تمثّل الأعداد إجراءات، وقد يبدأ العميل أكثر من تصميم.')+
    '</p></div><section class="section"><div class="wrap panel" data-activity-result role="status">'+L().loading+'</div></section>'+footer()+'</main>';
}
async function mountShopActivity(){
  const root=document.querySelector('[data-activity-result]'),t=studioText;
  try{
    const r=await fetch('/api/shop-activity',{cache:'no-store'});
    if(!r.ok){root.textContent=r.status===403?L().unauth:L().error;return;}
    const data=await r.json();if(!root.isConnected)return;
    const count=new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA');
    const rows=[['design','Design starts','مرات بدء التصميم'],['bag','Items added to a bag or box','مرات الإضافة إلى سلّة أو صندوق'],
      ['enquiries','Quote enquiries received','طلبات عروض السعر المستلمة'],['approved','Enquiries with an approved quote','الطلبات التي اعتُمد عرضها']];
    const vitals=[['lcp_under_2500','Up to 2.5 seconds','حتى ٢٫٥ ثانية'],['lcp_2500_4000','Over 2.5 to 4 seconds','أكثر من ٢٫٥ وحتى ٤ ثوانٍ'],['lcp_over_4000','Over 4 seconds','أكثر من ٤ ثوانٍ']];
    const table=list=>'<div class="table-wrap"><table class="admin-table"><thead><tr><th scope="col">'+t('Measure','المؤشّر')+'</th><th scope="col">'+t('English','الإنجليزية')+'</th><th scope="col">'+t('Arabic','العربية')+'</th></tr></thead><tbody>'+
      list.map(([key,en,ar])=>'<tr><th scope="row">'+t(en,ar)+'</th>'+['en','ar'].map(l=>'<td>'+count.format(data.rows.find(row=>row.metric===key&&row.language===l)?.total||0)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    root.innerHTML='<p><bdi>'+esc(data.from)+'</bdi> – <bdi>'+esc(data.through)+'</bdi></p>'+table(rows)+
      '<h2>'+t('Largest Contentful Paint','مدة عرض أكبر عنصر محتوى')+'</h2><p>'+t('Page loads observed by supporting browsers. Counts are grouped by language.','عمليات التحميل التي قاستها المتصفحات الداعمة، مجمّعة حسب اللغة.')+'</p>'+table(vitals);
  }catch{if(root.isConnected)root.textContent=L().error;}
}
