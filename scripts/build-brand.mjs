import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import sharp from 'sharp';

const folder = new URL('../public/site/brand/', import.meta.url);
// The Arabic word is optically sized, shaped right to left and kept as paths.
// Its source is Reem Kufi at weight 650, including the positioned noon dot.
const arabic = JSON.parse(await readFile(new URL('./dukaan-lettering.json', import.meta.url), 'utf8')).arabic;
const phi = (1 + Math.sqrt(5)) / 2;
const cap = 89;
const part = n => cap / phi ** n;
const slope = Math.tan(5.5 * Math.PI / 180);
const ink = '#101B35', blue = '#1455F5', lime = '#EAF615';
const pink = '#FFABCC', berry = '#C72970', paper = '#F6F5EF';
const f = value => Number(value.toFixed(6));
const xy = (x,y) => f(x)+' '+f(y);
const name = 'Dukaan · دكان';

const outerR = cap / 2, band = outerR / phi, innerR = outerR - band;
const centerX = outerR + (cap * slope) / 2;
const dWidth = centerX + outerR;
const leftAt = y => (cap-y)*slope;
const rightAt = y => leftAt(y) + band;

// Only the stem leans. The outer and inner semicircles stay concentric.
// The fold is a face of the ribbon and shares the same physical edge in one ink.
function initial(main, crease, small=false) {
  const upper = small ? part(1)-4 : part(1);
  const lower = cap-part(3), rise = part(4);
  const t = band, b = cap-band;
  const outline = 'M'+xy(leftAt(0),0)+'H'+f(centerX)+
    'A'+xy(outerR,outerR)+' 0 0 1 '+xy(centerX,cap)+'H0'+
    'L'+xy(leftAt(lower),lower)+'L'+xy(rightAt(lower-rise),lower-rise)+
    'L'+xy(rightAt(b),b)+'H'+f(centerX)+
    'A'+xy(innerR,innerR)+' 0 0 0 '+xy(centerX,t)+'H'+f(rightAt(t))+
    'L'+xy(rightAt(upper-rise),upper-rise)+'L'+xy(leftAt(upper),upper)+'Z';
  const fold = 'M'+xy(leftAt(lower),lower)+'L'+xy(rightAt(lower-rise),lower-rise)+
    'L'+xy(rightAt(lower),lower)+'L0 '+cap+'Z';
  return '<path fill="'+main+'" d="'+outline+'"/>'+(crease?'<path fill="'+crease+'" d="'+fold+'"/>':'');
}

const xline=cap-part(1), bottom=90.2, top=f(xline);
const lowercase = {
  u:'M0 '+top+'H19v29.6q0 12.1 9.6 12.1 11.4 0 11.4-14.2V'+top+'h19V89H41.2v-7.2q-6.1 8.4-18.9 8.4Q0 90.2 0 67.6Z',
  k:'M0 0h19v54.4l17.3-20.405h23L36.4 59.5 60 89H38.2L24 69.3 19 75v14H0Z',
  a:'M40.7 '+top+'H59V89H41.1v-7.3q-6.1 8.5-17.4 8.5C9.2 90.2 0 79.4 0 61.9 0 44.7 9.3 32.8 24.5 32.8q10.2 0 16.2 7.4ZM18.7 61.8q0 13.9 11.1 13.9 11.5 0 11.5-14 0-13.9-11.4-13.9-11.2 0-11.2 14Z',
};
const nEnd=64, nX=356, englishWidth=nX+nEnd;
// The final n is drawn on its own slanted axes. Its shoulder is tangent to
// x=64, giving the signature a real, reproducible right-hand ink bound.
const finalN='M'+xy(leftAt(xline),xline)+'H23.3l-.7 7.1q7.4-8.3 20.3-8.3C56.5 32.795 64 41.1 64 53.5q0 3-.4 6.6L60.8 89H41.7l2.9-29.2c.8-8.2-2.6-11.8-9.3-11.8-7 0-12.4 4.9-13.3 14.6L19.2 89H0Z';
const opticallySpaced=[['u',96],['k',163],['a',228],['a',292]];

function english(main,crease) {
  const letters=opticallySpaced.map(([key,x])=>
    '<path transform="translate('+x+' 0)" d="'+lowercase[key]+'"/>').join('');
  return initial(main,crease)+'<g fill="'+main+'" fill-rule="evenodd" transform="translate('+f(leftAt(0))+' 0) skewX(-5.5)">'+letters+'</g>'+
    '<path fill="'+main+'" transform="translate('+nX+' 0)" d="'+finalN+'"/>';
}
function group(x,y,scale,art) {
  return '<g transform="translate('+xy(x,y)+') scale('+f(scale)+')">'+art+'</g>';
}
const arabicRatio=arabic.width/arabic.height;
function arabicWord(x,y,h,colour) {
  return group(x,y,h/arabic.height,'<path fill="'+colour+'" d="'+arabic.contours.join('')+'"/>');
}
function svg(w,h,title,body,description='') {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+f(w)+'" height="'+f(h)+'" viewBox="0 0 '+xy(w,h)+'" role="img" aria-labelledby="title"><title id="title">'+title+'</title>'+
    (description?'<desc>'+description+'</desc>':'')+body+'</svg>\n';
}

// Both lines occupy a genuine golden rectangle. The Arabic is scaled as one
// shaped word, without stretching its letterforms or inserting a kashida.
const primaryH=englishWidth/phi, lineGap=part(2), secondY=bottom+lineGap;
const secondH=primaryH-secondY;
function stacked(main,crease) {
  return english(main,crease)+arabicWord((englishWidth-arabicRatio*secondH)/2,secondY,secondH,main);
}
function wide(main,crease) {
  const arH=cap*1.06, y=(arH-bottom)/2, x=englishWidth+part(2);
  return svg(x+arabicRatio*arH,arH,name,group(0,y,1,english(main,crease))+arabicWord(x,0,arH,main));
}

function construction() {
  // Full lockup on the left, the actual circular bowl on the right.
  const s=.96,x=40,y=88,w=englishWidth*s,h=primaryH*s;
  const dim='<g fill="none" stroke="#56627A" stroke-width=".9"><path d="M'+xy(x,y-12)+'H'+f(x+w)+'m0-4v8M'+xy(x,y-16)+'v8M'+xy(x-12,y)+'V'+f(y+h)+'m-4 0h8M'+xy(x-16,y)+'h8"/></g>';
  const frame='<g fill="none" stroke="#8190AA" stroke-width=".8"><rect x="'+x+'" y="'+y+'" width="'+f(w)+'" height="'+f(h)+'"/><path stroke-dasharray="4 6" d="M'+xy(x+h,y)+'v'+f(h)+'"/></g>';
  const dims='<g font-family="Arial,sans-serif" font-size="13" fill="'+ink+'"><text x="'+f(x+w/2)+'" y="'+(y-21)+'" text-anchor="middle">420</text><text transform="translate('+xy(x-20,y+h/2)+') rotate(-90)" text-anchor="middle">259.574</text></g>';
  const posx=505,posy=114,k=1.95;
  const radii='<g transform="translate('+xy(posx,posy)+') scale('+k+')"><g opacity=".13">'+initial(ink,null)+'</g>'+
    '<path d="M'+xy(centerX,0)+quarter(outerR,centerX,cap)+' M'+xy(centerX,band)+quarter(innerR,centerX,cap-band)+'" fill="none" stroke="'+blue+'" stroke-width=".8"/>'+
    '<path d="M'+xy(centerX,outerR)+'H'+f(dWidth)+' M'+xy(centerX,outerR-2)+'v4M'+xy(centerX+innerR,outerR-2)+'v4M'+xy(dWidth,outerR-2)+'v4" fill="none" stroke="'+ink+'" stroke-width=".45"/>'+
    '<circle cx="'+f(centerX)+'" cy="'+f(outerR)+'" r=".95" fill="'+ink+'"/></g>';
  const value='<g fill="'+ink+'" font-family="Arial,sans-serif" text-anchor="middle"><text font-size="18" x="'+f(x+w/2)+'" y="380">420 ÷ 259.574 ≈ 1.618</text><text font-size="18" x="596" y="380">27.503 ÷ 16.997 ≈ 1.618</text></g>';
  return svg(735,403,'Dukaan · دكان · φ','<rect width="735" height="403" fill="'+paper+'"/>'+group(x,y,s,stacked(ink,berry))+frame+dim+dims+radii+value,
    'Golden rectangle and the folded D bowl. المستطيل الذهبي ونسب انحناءة حرف D.');
}
function quarter(radius,x,y){return 'A'+xy(radius,radius)+' 0 0 1 '+xy(x,y);}
const emblem=(main,crease)=>svg(dWidth,cap,name,initial(main,crease));
const master=(main,crease)=>svg(englishWidth,primaryH,name,stacked(main,crease));
const primary=master(ink,berry);
const iconScale=84/dWidth;
const icon=svg(100,100,name,'<rect width="100" height="100" rx="17" fill="'+blue+'"/>'+group(8,(100-cap*iconScale)/2,iconScale,initial(lime,pink,true)));
const fieldWidth=490;
const field=svg(610,610,name,'<rect width="610" height="610" fill="'+blue+'"/>'+group((610-fieldWidth)/2,(610-fieldWidth/phi)/2,fieldWidth/englishWidth,stacked(lime,pink)));
const assets={
  'dukaan-symbol.svg':emblem(ink,berry),'dukaan-symbol-reverse.svg':emblem(lime,pink),'dukaan-symbol-one-ink.svg':emblem('#000000',null),
  'dukaan-signature.svg':wide(ink,berry),'dukaan-signature-reverse.svg':wide(lime,pink),
  'dukaan-logo.svg':primary,'dukaan-logo-reverse.svg':master(lime,pink),'dukaan-logo-one-ink.svg':master('#000000',null),
  'dukaan-field.svg':field,'dukaan-icon.svg':icon,'dukaan-construction.svg':construction(),
};
await mkdir(folder,{recursive:true});
for(const [file,art] of Object.entries(assets)) await writeFile(new URL(file,folder),art);
await writeFile(new URL('../public/favicon.svg',import.meta.url),icon);
async function png(art,w,name){
  await sharp(Buffer.from(art)).resize({width:w}).png().toFile(fileURLToPath(new URL(name,folder)));
}
await png(primary,1800,'dukaan-logo.png');
await png(icon,180,'dukaan-touch.png');
const files=[...Object.keys(assets),'dukaan-logo.png','dukaan-touch.png'];
const entries=await Promise.all(files.map(async name=>[name,await readFile(new URL(name,folder))]));
await writeFile(new URL('dukaan-logo-kit.zip',folder),zipSync(Object.fromEntries(entries),{level:6,mtime:new Date(2000,0,1)}));

// Preserve the download filenames while making the browser request new artwork
// on the first visit after a rebrand, including its cached favicon.
const revisions = new Map(entries.map(([name, bytes]) => [
  name, createHash('sha256').update(bytes).digest('hex').slice(0,12),
]));
const placements = [
  'public/site/index.html', 'public/site/quote.html', 'public/site/print-status.html',
  'public/site/studio-layout.js', 'public/site/editorial-home.js', 'public/site/gift-packing-ui.js',
  'experience/packed-packaging.js', 'app/p/[sku]/route.ts',
];
for (const path of placements) {
  const url = new URL('../' + path, import.meta.url);
  const current = await readFile(url, 'utf8');
  const updated = current.replace(/(dukaan-[a-z-]+\.(?:svg|png))(?:\?v=[a-f0-9]+)?/g, (original, file) =>
    revisions.has(file) ? file+'?v='+revisions.get(file) : original);
  if (updated !== current) await writeFile(url, updated);
}
