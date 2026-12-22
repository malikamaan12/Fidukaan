// Each entry is tied to a finished edition, never a shared design template.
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

export function printMedia(product, locale) {
  const sku = product?.sku;
  if (!scenes.has(sku) || product.comingSoon !== false || product.active === false) return null;
  return {
    sku, alt: scenes.get(sku)[locale === 'ar' ? 1 : 0],
    image: 'shop-media/in-use/'+sku+'.webp',
    film: 'shop-media/in-use/'+sku+'.mp4'
  };
}

export function printMediaButtons(product, locale) {
  const media = printMedia(product, locale);
  if (!media) return '';
  const ar = locale === 'ar';
  const control = (mode, label, drawing) => `<button type="button" data-print-mode="${mode}" data-label="${mode==='film' ? (ar?'فيديو':'Video') : '3D'}" data-print-sku="${media.sku}" title="${label}" aria-haspopup="dialog">
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none">${drawing}</svg>${label}</button>`;
  return `<div class="print-modes">
    ${control('object',ar?'عرض ثلاثي الأبعاد':'View in 3D','<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>')}
    ${media.film ? control('film',ar?'شاهد الفيديو':'Watch video','<circle cx="12" cy="12" r="10"/><path d="M10 8.5v7l5-3.5z" fill="currentColor"/>') : ''}
  </div>`;
}
