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
const scriptRanges = {
  latinFont:'U+0000-02FF,U+0300-036F,U+1D00-1DBF,U+1E00-1EFF,U+2000-200B,U+200F-206F,U+20A0-20CF,U+2100-214F,U+2190-21FF,U+2212,U+2C60-2C7F,U+A720-A7FF,U+AB30-AB6F,U+FB00-FB06',
  arabicFont:'U+0600-06FF,U+0750-077F,U+0870-08FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFC,U+10EC0-10EFF,U+1EE00-1EEFF'
};
const registeredFonts = new WeakMap();

function customFamily(group, entry) {
  const key=entry?.fontKey;
  if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))return null;
  return (group==='latinFont'?'DukaanCustomLatin':'DukaanCustomArabic')+key;
}

// Adding the face synchronously lets the caller's document.fonts.load() wait for the actual upload.
export function registerNecklaceFonts(customOptions) {
  const fontSet=globalThis.document?.fonts || globalThis.fonts;
  if(!fontSet || typeof globalThis.FontFace!=='function' || !customOptions)return;
  let known=registeredFonts.get(fontSet);
  if(!known){known=new Map();registeredFonts.set(fontSet,known);}
  for(const group of Object.keys(scriptRanges)) {
    for(const entry of Object.values(customOptions[group]||{})) {
      const family=customFamily(group,entry);
      if(!family)continue;
      const previous=known.get(family);
      if(previous && previous.status!=='error' && fontSet.has(previous))continue;
      if(previous)fontSet.delete(previous);
      const face=new globalThis.FontFace(family,'url("/api/catalogue/font?id='+entry.fontKey+'")',{
        unicodeRange:scriptRanges[group],style:'normal',weight:'400',display:'swap'
      });
      fontSet.add(face);
      known.set(family,face);
    }
  }
}

export function necklaceFontFamily(latin, arabic, customOptions) {
  const en = Object.hasOwn(latinFaces,latin) ? latinFaces[latin] : customFamily('latinFont',customOptions?.latinFont?.[latin])||latinFaces.allura;
  const ar = Object.hasOwn(arabicFaces,arabic) ? arabicFaces[arabic] : customFamily('arabicFont',customOptions?.arabicFont?.[arabic])||arabicFaces.ruqaa;
  return en+', '+ar+', Georgia, Tahoma, serif';
}
