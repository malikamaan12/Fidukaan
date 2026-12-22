import {editions} from './print-editions.js';
const available=new Set(editions);
// These pieces also have an in-use film.
const scenes = new Map([
  ['spiral-vase', ['Blue spiral vase on a sunlit console', 'مزهرية زرقاء حلزونية في مدخل مشمس']],
  ['orbit-lattice-led-shell', ['Orbit glowing on a bedside table', 'مصباح أوربت المضيء بجوار السرير']],
  ['joyful-planter', ['Heart-shaped hands on a pink planter beside a laptop', 'أصيص وردي بيدين على شكل قلب بجانب حاسوب محمول']],
  ['falcon-wall-projection-lamp', ['Falcon wings projected above an oak sideboard', 'جناحا صقر على الحائط فوق خزانة خشبية']],
  ['hoodie-name-pen-cup', ['Blue hoodie pen holder on a drawing desk', 'حامل أقلام أزرق على شكل هودي على مكتب للرسم']],
  ['alpine-glow-led-shell', ['Glowing mountain peaks by the window at dusk', 'قمم جبلية مضيئة بجوار النافذة عند الغسق']],
  ['mechanical-dragon-bust', ['Metallic dragon beside a gaming keyboard', 'مجسم تنين بلون معدني بجانب لوحة مفاتيح للألعاب']],
  ['articulated-fox-charm', ['Orange fox charm on a keyring in hand', 'تعليقة ثعلب برتقالي مع مفاتيح في اليد']]
]);

export const shadowSku='falcon-wall-projection-lamp';
export const shadowDesigns=[
  ['falcon','Falcon wings','جناحا الصقر','A focal point above a console.','لمسة مميّزة فوق طاولة المدخل.'],
  ['skyline','Doha skyline','أفق الدوحة','A wide silhouette for a lounge or reception.','امتداد بانورامي للمجلس أو الاستقبال.'],
  ['palm','Palm fronds','سعف النخيل','An arch of light for an entryway.','قوس من الضوء عند المدخل.'],
  ['moon','Crescent & stars','هلال ونجوم','A soft glow above a bedside table.','ضوء هادئ فوق طاولة السرير.']
];
const gifts={
  'name-pencil-topper':['Noor pencil topper on a notebook','قطعة قلم نور فوق دفتر'],
  'cookie-coaster':['Cookie coaster shown without the mug','قاعدة الكوب بدون الكوب'],
  'tyre-initial-keyring':['Tyre keyring with an initial','ميدالية إطار بحرف بارز'],
  'cheese-phone-rest':['Slot in the cheese phone rest','فتحة مسند الهاتف'],
  'pebble-cable-organiser':['A single cable organiser in use','منظّم أسلاك واحد أثناء الاستخدام']
};
export function printPhotos(p,locale){
  if(!p?.printDetails||p.comingSoon!==false||p.active===false)return [];
  const i=locale==='ar'?1:0,media=printMedia(p,locale);
  if(!media)return [];
  const extras=p.sku===shadowSku?shadowDesigns.slice(1).map(d=>({src:'shop-media/in-use/shadow-'+d[0]+'.webp',alt:d[1+i]+' · '+d[3+i],design:d[0]})):[];
  if(media.image!==media.poster)extras.push({src:media.image,alt:media.alt,design:p.sku===shadowSku?'falcon':undefined});
  return [...extras,
    ...['','-side'].map((s,j)=>({src:'shop-media/turn/'+p.sku+s+'.webp',render:true,
      alt:p.name[i]+' · '+(i?['منظور ثلاثي الأبعاد','زاوية جانبية'][j]:['Studio view','Side view'][j])}))];
}

export function printMedia(product, locale) {
  const sku = product?.sku;
  if (!available.has(sku) || product.comingSoon !== false || product.active === false) return null;
  const index=locale==='ar'?1:0;
  const room=scenes.get(sku),still=room||gifts[sku];
  const poster='shop-media/turn/'+sku+'.webp';
  return {
    sku, alt:still?still[index]:product.name[index]+(index?' · منظور الاستوديو':' · Studio view'),
    image:still?'shop-media/in-use/'+sku+'.webp':poster,
    film:'shop-media/turn/'+sku+'.mp4',scene:room?'shop-media/in-use/'+sku+'.mp4':null,poster
  };
}

export function printMediaButtons(product, locale) {
  const media = printMedia(product, locale);
  if (!media) return '';
  const ar = locale === 'ar';
  const fixture=media.sku===shadowSku;
  const control = (mode, label, drawing) => `<button type="button" data-print-mode="${mode}" data-label="${mode==='film' ? (ar?'فيديو':'Video') : '3D'}" data-print-sku="${media.sku}" title="${fixture?(mode==='film'?(ar?'شاهد الفيديو · مصباح الصقر':'Watch video · Falcon lamp'):(ar?'عرض ثلاثي الأبعاد · مصباح الصقر':'View in 3D · Falcon lamp')):label}" aria-haspopup="dialog">
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none">${drawing}</svg>${label}</button>`;
  return `<div class="print-modes">
    ${control('object',ar?'عرض ثلاثي الأبعاد':'View in 3D','<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>')}
    ${media.film ? control('film',fixture?(ar?'فيديو الصقر · HD':'Falcon video · HD'):(ar?'شاهد الفيديو · HD':'Watch video · HD'),'<circle cx="12" cy="12" r="10"/><path d="M10 8.5v7l5-3.5z" fill="currentColor"/>') : ''}
  </div>`;
}
