export const latinFonts = {
  allura: ['Allura script', 'ألورا المتّصل'],
  greatvibes: ['Great Vibes', 'غريت فايبز'],
  dancing: ['Dancing Script', 'دانسينغ سكريبت'],
  garamond: ['Garamond', 'غاراموند'],
  modern: ['DM Sans', 'دي إم سانس'],
  italic: ['Instrument Italic', 'إنسترومنت المائل']
};
export const arabicFonts = {
  ruqaa: ['Ruqaa', 'الرقعة'],
  lateef: ['Lateef', 'لطيف'],
  harmattan: ['Harmattan', 'هارمتان'],
  naskh: ['Naskh', 'النسخ'],
  kufi: ['Kufi', 'الكوفي'],
  modern: ['Modern Arabic', 'عربي حديث']
};
export const chainStyles = {
  cable: ['Cable', 'حلقات بيضاوية'],
  curb: ['Curb', 'كيرب مسطّحة'],
  figaro: ['Figaro', 'فيغارو'],
  ball: ['Ball', 'سلسلة كرات']
};
export const necklaceDefaults = {latinFont:'allura', arabicFont:'ruqaa', chainStyle:'cable'};
const latinFaces = {
  allura:'DukaanAllura', greatvibes:'DukaanGreatVibes', dancing:'DukaanDancing',
  garamond:'DukaanGaramond', modern:'DukaanDMSans', italic:'DukaanInstrument'
};
const arabicFaces = {
  ruqaa:'DukaanRuqaa', lateef:'DukaanLateef', harmattan:'DukaanHarmattan',
  naskh:'DukaanNaskh', kufi:'DukaanKufi', modern:'DukaanArabicModern'
};
export function necklaceFontFamily(latin, arabic) {
  const en = Object.hasOwn(latinFaces,latin) ? latinFaces[latin] : latinFaces.allura;
  const ar = Object.hasOwn(arabicFaces,arabic) ? arabicFaces[arabic] : arabicFaces.ruqaa;
  return en+', '+ar+', Georgia, Tahoma, serif';
}
