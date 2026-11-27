/* Service-specific content and art direction; visual assets are illustrative. */
const worlds={
'3d-printing':['fabrication','world-print.png','LAYER BY LAYER','طبقة بعد طبقة','GIVE IDEAS<br>DIMENSION.','أفكار تأخذ<br>شكلاً جديداً.','Built layer by layer. Made for your idea.','طبقة تلو الأخرى، نصنع ما تتخيله.',['Prototypes','Display pieces','Custom objects'],['نماذج أولية','مجسمات العرض','قطع مخصصة'],'Share your model or idea, dimensions, material, quantity and deadline. We will review printability before quoting.','شاركنا ملفك أو فكرتك والأبعاد والمادة والكمية والموعد. سنراجع إمكانية الطباعة قبل إعداد العرض.'],
'uv-printing':['uvlab','world-uv.png','SURFACE & COLOUR','الأسطح والألوان','MAKE YOUR<br>MARK.','اترك بصمتك<br>بالألوان.','A new surface for every story.','لكل فكرة سطح جديد.',['Branded objects','Personal details','Material choices'],['قطع تحمل هويتك','تفاصيل شخصية','خيارات المواد'],'Share the item, artwork, placement, quantity and deadline.','شاركنا القطعة والتصميم وموضع الطباعة والكمية والموعد.'],
'gifts':['atelier','products/gift-box.png','THE GIFT ATELIER','مشغل الهدايا','PERSONAL.<br>BY DESIGN.','هدية تحمل<br>حكايتك.','Little details. A lasting impression.','تفاصيل صغيرة، وأثر يبقى.',['Personal gifts','Corporate gifting','Custom jewellery'],['هدايا شخصية','هدايا الشركات','مجوهرات مخصصة'],'Start with a sample product or describe your bespoke idea.','ابدأ بمنتج تجريبي أو صف فكرتك المخصصة.'],
'decor':['objects','products/acrylic.png','OBJECTS & SPACES','القطع والمساحات','SPACE FOR<br>EXPRESSION.','مساحات<br>تعبّر عنك.','Designed to belong. Made to be noticed.','صُممت لتنسجم، وصُنعت لتلفت النظر.',['Home & office','Events','Bespoke pieces'],['المنزل والمكتب','المناسبات','قطع حسب الطلب'],'Tell us about the space, dimensions, material and inspiration.','أخبرنا عن المساحة والأبعاد والمواد والأفكار الملهمة.']
};
const worldDetails={
'3d-printing':[['Test form and fit with a physical model.','Create display models and decorative forms.','Explore one-off pieces or small runs.'],['اختبر الشكل والملاءمة بنموذج ملموس.','ابتكر مجسمات وقطع عرض ديكورية.','استكشف القطع الفردية والكميات الصغيرة.']],
'uv-printing':[['Apply identity to gifts and display pieces.','Add names, messages or artwork to an item.','Discuss suitable surfaces and finishes.'],['أضف الهوية إلى الهدايا وقطع العرض.','أضف أسماء أو رسائل أو تصاميم للقطعة.','ناقش الأسطح والتشطيبات المناسبة.']],
'gifts':[['Personalize a gift for a special moment.','Explore branded gifts for teams and clients.','Discuss a personal piece and its finish.'],['خصص هدية لمناسبة مميزة.','استكشف هدايا تحمل هويتك للفرق والعملاء.','ناقش قطعة شخصية وتشطيبها.']],
'decor':[['Choose pieces to complement a space.','Create details for an occasion or display.','Share a concept for a unique object.'],['اختر قطعاً تكمل المساحة.','ابتكر تفاصيل لمناسبة أو عرض.','شاركنا فكرة لقطعة فريدة.']]
};
function productWorldCollection(id){
  const group=id==='3d-printing'?'print':'decor';
  const entries=shopListings().filter(p=>p.group===group);
  return `<section class="world-portfolio product-examples"><div class="wrap">
    <h2>${studioText('Choose a piece to personalise','اختر قطعة لتخصيصها')}</h2>
    <div class="product-example-grid">${entries.map(p=>`<a href="${shopDesignPath(p.sku)}"><img src="${esc(shopListingImage(p))}" loading="lazy" alt=""><h3>${esc(studioPair(p.name))}</h3></a>`).join('')}</div>
  </div></section>`;
}
servicePage=function(s){
  const edition={'3d-printing':'print','uv-printing':'uv',decor:'decor'}[s.id];
  const related=services.filter(service=>service.id!==s.id);
  return `<main class="service-world world-${worlds[s.id][0]}" data-edition="${edition}">
    ${studioServiceHero(s)}
    ${s.id==='uv-printing'?uvSurfaceFeature():''}
    ${s.id==='uv-printing'?uvSampleProducts():productWorldCollection(s.id)}
    <!--service-details-->
    <section class="world-related"><div class="wrap"><h2>${studioText('Other studios','استوديوهات أخرى')}</h2>
      <div class="world-related-list">${related.map(x=>`<a href="#/service/${x.id}">${title(x)}<span aria-hidden="true">↗</span></a>`).join('')}</div>
    </div></section>${footer()}</main>`;
};
