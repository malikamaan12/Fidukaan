import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import sharp from 'sharp';

const folder = new URL('../public/site/brand/', import.meta.url);
// The four outlines come from Dukaan’s supplied Arabic artwork, including
// the original connections, the full bowl of noon and its separate dot.
const arabic = JSON.parse(await readFile(new URL('./dukaan-lettering.json', import.meta.url), 'utf8')).arabic;
const phi = (1 + Math.sqrt(5)) / 2;
const cap = 89;
const part = n => cap / phi ** n;
const ink = '#101B35', blue = '#1455F5', lime = '#EAF615';
const pink = '#FFABCC', berry = '#C72970', paper = '#F6F5EF';
const f = value => Number(value.toFixed(6));
const xy = (x,y) => f(x)+' '+f(y);
const name = 'Dukaan · دكان';

const dWidth = cap;
const center = cap / 2;
const petalRadius = part(1) / 2;
const dOutline = 'M5.5 0H42C70.4 0 89 16.1 89 43.6C89 71.4 70.4 89 42.3 89H5.5Q0 89 0 83.5V5.5Q0 0 5.5 0Z';

// All five petals form one knockout, so a stamp or etching carries the
// same silhouette as the colour mark. All five tips lie on a Ø89/φ circle.
function flowerCounter() {
  const halfSector = Math.PI / 5;
  const notchX = .56 * Math.sin(halfSector), notchY = -.56 * Math.cos(halfSector);
  function point(petal, x, y) {
    const angle = petal * 2 * halfSector - 8 * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    return xy(center + petalRadius * (x*cos-y*sin), center + petalRadius * (x*sin+y*cos));
  }
  let path = 'M'+point(0,-notchX,notchY);
  for (let petal=0; petal<5; petal++) {
    path += 'C'+point(petal,-.51,-.72)+' '+point(petal,-.34,-1)+' '+point(petal,0,-1);
    path += 'C'+point(petal,.34,-1)+' '+point(petal,.51,-.72)+' '+point(petal,notchX,notchY);
  }
  return path+'Z';
}
const counter = flowerCounter();
function initial(main, pollen, small=false) {
  const centerDot = small ? '' : '<circle cx="'+center+'" cy="'+center+'" r="4" fill="'+(pollen || main)+'"/>';
  return '<path fill="'+main+'" fill-rule="evenodd" d="'+dOutline+counter+'"/>'+centerDot;
}

// Upright, individually drawn letters. The open hooks and generous lower
// bowls of the paired a's carry the character of the original shop lettering.
const lowercase = {
  u:'M4.2 24.6H16.8Q21 24.6 21 28.8V60.6C21 69.2 23.6 73.3 30.4 73.3C37.1 73.3 40.3 68.1 40.3 60V28.8Q40.3 24.6 44.5 24.6H56.8Q61 24.6 61 28.8V85.1Q61 89 57.1 89H45.4Q42.1 89 41.4 86L40.5 81.9C36.5 87.4 30.6 90.2 22.4 90.2C7.7 90.2 0 80.5 0 64.2V28.8Q0 24.6 4.2 24.6Z',
  k:'M4.3 0H16.7Q21 0 21 4.3V49.2L38.3 27Q40.2 24.6 43.1 24.6H56.8Q62.5 24.6 59.1 29.1L40.6 51.7L60.9 84.5Q63.8 89 58.5 89H43.2Q40.3 89 38.8 86.3L26.5 65.5L21 71.3V85Q21 89 16.9 89H4.2Q0 89 0 84.8V4.3Q0 0 4.3 0Z',
  a:'M3.4 40.3C6.8 29.1 17.3 23.5 31.1 23.5C49.1 23.5 59 32.8 59 49.3V85Q59 89 55 89H44.1Q41.2 89 40.4 86L39.4 82.1C35 87.6 28.8 90.2 21.1 90.2C8.2 90.2 0 82.6 0 71.1C0 57.9 10.6 51.1 28.8 50.8L39.3 50.6V49.1C39.3 42.8 36 39.4 30.2 39.4C25.5 39.4 22.1 41.1 19.7 44.5Q18.6 46.2 16.2 45.9L5.6 44.4Q2.1 44 3.4 40.3ZM39.7 62.9H31C23.7 62.9 20.1 65.5 20.1 70C20.1 74.2 23.1 76.5 28 76.5C34.7 76.5 39.7 71.7 39.7 65.5Z',
  n:'M4.1 24.6H16.5Q19.5 24.6 20.3 27.6L21.3 31.7C26.2 26 32.3 23.5 40.3 23.5C56 23.5 64 33 64 50.1V84.8Q64 89 59.8 89H47.2Q43 89 43 84.8V54.1C43 45.1 40.1 40.6 33.1 40.6C25.8 40.6 21 46 21 54.3V84.8Q21 89 16.8 89H4.2Q0 89 0 84.8V28.7Q0 24.6 4.1 24.6Z'
};
const opticallySpaced=[['u',95],['k',163],['a',228],['a',292],['n',356]];
const englishWidth=420, bottom=90.2;
function english(main,pollen) {
  const letters = opticallySpaced.map(([key,x]) =>
    '<path transform="translate('+x+' 0)" d="'+lowercase[key]+'"/>').join('');
  return initial(main,pollen)+'<g fill="'+main+'" fill-rule="evenodd">'+letters+'</g>';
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

// The ink bounds of the two lines form a golden rectangle. Scale the
// complete Arabic drawing uniformly, preserving its original proportions.
const primaryH=englishWidth/phi, lineGap=part(3), secondY=bottom+lineGap;
const secondH=primaryH-secondY;
function stacked(main,pollen) {
  return english(main,pollen)+arabicWord((englishWidth-arabicRatio*secondH)/2,secondY,secondH,main);
}
function wide(main,pollen) {
  const arH=cap*1.06, y=(arH-bottom)/2, x=englishWidth+part(2);
  return svg(x+arabicRatio*arH,arH,name,group(0,y,1,english(main,pollen))+arabicWord(x,0,arH,main));
}

function construction() {
  const x=46, y=86, scale=.96, w=englishWidth*scale, h=primaryH*scale;
  const left=group(x,y,scale,stacked(ink,berry));
  const frame='<g fill="none" stroke="#8C98AF" stroke-width=".8"><rect x="'+x+'" y="'+y+'" width="'+f(w)+'" height="'+f(h)+'"/><path stroke-dasharray="3 5" d="M'+xy(x+h,y)+'v'+f(h)+'"/></g>';
  const measure='<g fill="none" stroke="#596783"><path d="M'+xy(x,y-14)+'h'+f(w)+'m0-3v6M'+xy(x,y-17)+'v6M'+xy(x-13,y)+'v'+f(h)+'m-3 0h6M'+xy(x-16,y)+'h6"/></g>';
  const labels='<g fill="'+ink+'" font-family="Arial,sans-serif" font-size="13" text-anchor="middle"><text x="'+f(x+w/2)+'" y="'+(y-24)+'">420</text><text transform="translate('+xy(x-22,y+h/2)+') rotate(-90)">259.574</text></g>';
  const stamp=group(501,109,2,'<path fill="'+ink+'" fill-opacity=".13" fill-rule="evenodd" d="'+dOutline+counter+'"/><g fill="none" stroke-width=".65"><path d="'+dOutline+'" stroke="'+ink+'"/><circle cx="'+center+'" cy="'+center+'" r="'+f(petalRadius)+'" stroke="'+blue+'" stroke-dasharray="2 2"/><path stroke="'+berry+'" d="'+counter+'"/><path stroke="'+ink+'" stroke-width=".3" d="M0 '+center+'h89M'+center+' 0v89"/></g><circle cx="'+center+'" cy="'+center+'" r="4" fill="'+berry+'"/>');
  const notes='<g fill="'+ink+'" font-family="Arial,sans-serif" font-size="17" text-anchor="middle"><text x="'+f(x+w/2)+'" y="379">420 ÷ 259.574 ≈ 1.618</text><text x="590" y="379">89 ÷ '+part(1).toFixed(3)+' ≈ 1.618</text></g>';
  return svg(735,403,'Dukaan · دكان · φ','<rect width="735" height="403" fill="'+paper+'"/>'+left+frame+measure+labels+stamp+notes,
    'Stacked wordmark and the circle through the five petal tips. الشعار الثنائي ودائرة تمرّ بأطراف البتلات الخمس.');
}
const emblem=(main,pollen)=>svg(dWidth,cap,name,initial(main,pollen));
const master=(main,pollen)=>svg(englishWidth,primaryH,name,stacked(main,pollen));
const primary=master(ink,berry);
const iconScale=84/dWidth;
const icon=svg(100,100,name,'<rect width="100" height="100" rx="20" fill="'+blue+'"/>'+group(8,8,iconScale,initial(lime,null,true)));
const fieldWidth=490;
const field=svg(610,610,name,'<rect width="610" height="610" fill="'+blue+'"/>'+group((610-fieldWidth)/2,(610-fieldWidth/phi)/2,fieldWidth/englishWidth,stacked(lime,pink)));
const assets={
  'dukaan-symbol.svg':emblem(ink,berry),'dukaan-symbol-reverse.svg':emblem(lime,pink),'dukaan-symbol-one-ink.svg':emblem('#000000',null),
  'dukaan-signature.svg':wide(ink,berry),'dukaan-signature-reverse.svg':wide(lime,pink),'dukaan-signature-one-ink.svg':wide('#000000',null),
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
