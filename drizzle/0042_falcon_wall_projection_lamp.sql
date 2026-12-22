-- A made-to-order studio piece. Price and LED configuration are quoted individually.
INSERT INTO shop_product_versions (
  sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,
  unit_minor,setup_minor,active,updated_at,featured,quote_revision,category_path,print_details,merchandising,gallery_json
)
SELECT
  'falcon-wall-projection-lamp',1,'falcon-wall-projection-lamp','catalogue-print',
  'Falcon wall projection lamp','مصباح الصقر للإسقاط الجداري',
  'A small 3D-printed wall lamp casts a pair of falcon wings in light and shadow. The feather pattern comes from the shape of the printed panels. Tell us about your wall for a quote including the lighting and mounting options.',
  'يرسم هذا المصباح الجداري المطبوع بتقنية ثلاثية الأبعاد جناحي صقر بالضوء والظل. تتشكّل تفاصيل الريش من حواف الألواح المطبوعة. أخبرنا عن جدارك لنقدّم لك عرض سعر يتضمن خيارات الإضاءة والتثبيت.',
  0,0,1,unixepoch()*1000,1,1,'["print-studio","lighting"]',
  '{"version":1,"quoteOnly":true,"collections":["print"],"size":[50,110,96],"personalisation":false,"dimensionLabel":["Fixture (W × D × H)","أبعاد المصباح (العرض × العمق × الارتفاع)"],"care":["For indoor walls. The studio will confirm the LED module and mounting details with you.","للجدران الداخلية. سيؤكّد الاستوديو معك تفاصيل وحدة الإضاءة وطريقة التثبيت."],"leadTime":["We confirm timing with your quote.","نؤكّد موعد التسليم مع عرض السعر."],"colours":[{"id":"pearl","label":["Pearl","لؤلؤي"],"hex":"#EEE8DA","extra":0}],"materials":[{"id":"pla","label":["PLA","بلاستيك PLA"],"extra":0}],"finishes":[{"id":"layered","label":["Printed texture","ملمس الطباعة"],"extra":0}],"sizes":[{"id":"standard","label":["Standard","قياسي"],"scale":100,"extra":0}]}',
  '{"newUntil":"","trendingUntil":""}','["/site/shop-media/edition-03/falcon-wall-projection-lamp.webp"]'
WHERE NOT EXISTS (SELECT 1 FROM shop_product_versions WHERE sku_key='falcon-wall-projection-lamp');
