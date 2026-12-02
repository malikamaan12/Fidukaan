import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import fontkit from '@pdf-lib/fontkit';
import { zipSync } from 'fflate';

// The ribbon is drawn on a 68-unit square. A 34-unit outer bend wraps a
// 13-unit counter, leaving a 21-unit band. A 13-unit diagonal cut opens it.
// Only the straight stem leans. Both circular arcs share the centre (37.6,34).
const ribbon = 'M7.15 0H37.6a34 34 0 0 1 0 68H0l1.37-13 22.37-13-.53 5H37.6a13 13 0 0 0 0-26H25.95l-.84 8L2.74 42Z';
const fold = 'M1.37 55l22.37-13-1.37 13L0 68Z';
const blue = '#1455F5';
const citron = '#EAF615';
const rose = '#FFABCC';
const ink = '#101B35';
const berry = '#C72970';
const folder = new URL('../public/site/brand/', import.meta.url);
await mkdir(folder, { recursive: true });

// Original lettering. The repeated single-storey a is drawn from one outline.
const lower = {
  u: 'M0 20h16v26q0 10 8 10t9-11V20h16v48H34v-6q-5 7-16 7Q0 69 0 49Z',
  k: 'M0 0h16v37l14-17h19L30 42l20 26H31L19 51l-3 3v14H0Z',
  a: 'M34 20h15v48H34v-6q-5 7-14 7C8 69 0 60 0 44S8 19 21 19q8 0 13 6Zm-18 24q0 12 9 12t9-12q0-12-9-12t-9 12Z',
  n: 'M0 20h15v6q6-7 16-7 18 0 18 20v29H33V42q0-10-8-10-9 0-9 11v25H0Z',
};
const placements = [['u', 74], ['k', 128], ['a', 179], ['a', 232], ['n', 286]];
const englishWidth = 343;

function emblem(paper) {
  return `<path d="${ribbon}"/>${paper ? `<path fill="${paper}" d="${fold}"/>` : ''}`;
}

function english(paper) {
  const letters = placements.map(([letter, x]) =>
    `<path transform="translate(${x} 0)" d="${lower[letter]}"/>`).join('');
  return `${emblem(paper)}<g transform="translate(7.15 0) skewX(-6)">${letters}</g>`;
}

// Shape the Arabic as one right-to-left run, including the positioned nūn dot.
// Outlines keep the published artwork independent of installed fonts or locale.
const kufi = fontkit.create(await readFile(new URL('../public/site/fonts/necklace/reem-kufi-arabic-600.woff2', import.meta.url)));
const run = kufi.layout('دكـان');
let advance = 0;
const bounds = { left: Infinity, bottom: Infinity, right: -Infinity, top: -Infinity };
const outlines = run.glyphs.map((glyph, index) => {
  const { xOffset, yOffset, xAdvance } = run.positions[index];
  const x = advance + xOffset;
  advance += xAdvance;
  const box = glyph.bbox;
  bounds.left = Math.min(bounds.left, x + box.minX);
  bounds.right = Math.max(bounds.right, x + box.maxX);
  bounds.bottom = Math.min(bounds.bottom, yOffset + box.minY);
  bounds.top = Math.max(bounds.top, yOffset + box.maxY);
  return `<path transform="translate(${x} ${yOffset})" d="${glyph.path.toSVG()}"/>`;
}).join('');

const arabicRatio = (bounds.right - bounds.left) / (bounds.top - bounds.bottom);
const number = (value) => Number(value.toFixed(5));

function arabic(x, y, height) {
  const size = number(height / (bounds.top - bounds.bottom));
  return `<g transform="translate(${number(x)} ${number(y)}) scale(${size} -${size}) translate(${-bounds.left} ${-bounds.top})">${outlines}</g>`;
}

function svg(width, height, title, contents) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="title"><title id="title">${title}</title>${contents}</svg>\n`;
}

const name = 'Dukaan · دكان';
function signature(colour, paper) {
  const arabicHeight = 70;
  const x = englishWidth + 21;
  return svg(Math.ceil(x + arabicRatio * arabicHeight + 4), 76, name,
    `<g fill="${colour}" transform="translate(2 3)">${english(paper)}${arabic(x, 0, arabicHeight)}</g>`);
}

// The display lockup has two lines, centred on their visible ink bounds. A
// 21-unit interval separates the scripts. The Arabic gets extra optical size.
function stacked(colour, paper) {
  const h = 89;
  const arabicX = (englishWidth - arabicRatio * h) / 2;
  return `<g fill="${colour}">${english(paper)}${arabic(arabicX, 69 + 21, h)}</g>`;
}

const signatureInk = signature(ink, berry);
const signatureBright = signature(citron, rose);
const master = (colour, paper) => svg(375, 211, name, `<g transform="translate(16 16)">${stacked(colour, paper)}</g>`);
const primary = master(ink, berry);
const field = svg(610, 610, name, `<rect width="610" height="610" fill="${blue}"/><g transform="translate(42 167) scale(1.55)">${stacked(citron, rose)}</g>`);
// A solid tile retains its silhouette against light and dark browser chrome.
const icon = svg(89, 89, 'Dukaan', `<rect width="89" height="89" rx="17" fill="${blue}"/><g fill="${citron}" transform="translate(8.7 10.5)">${emblem(rose)}</g>`);

// Dimension lines use the master geometry. The three labelled lengths are in
// the same units, so the drawing remains measurable at every output scale.
const diagram = svg(610, 377, 'Dukaan · دكان · Fibonacci', `<rect width="610" height="377" fill="#F6F5EF"/>
  <g transform="translate(38 62) scale(3.65)"><g fill="${ink}">${emblem(berry)}</g>
    <g fill="none" stroke="#6B89AF" stroke-width=".42" stroke-dasharray="1.6 1.25"><circle cx="37.6" cy="34" r="34"/><circle cx="37.6" cy="34" r="13"/><path d="M37.6-5v78M-2 34h79"/></g>
    <g fill="none" stroke="${blue}" stroke-width=".65"><path d="M37.6 0v-4m0 2h34m0-2v4M37.6 34v5m13-5v5m-13-2h13m0 8v4m21-4v4m-21-2h21"/></g>
    <g fill="${citron}"><circle cx="37.6" cy="34" r="1"/><circle cx="50.6" cy="34" r=".8"/><circle cx="71.6" cy="34" r=".8"/></g>
  </g>
  <g font-family="Arial,sans-serif" fill="${ink}">
    <g font-weight="700" font-size="36"><text x="341" y="104">34</text><text x="341" y="188">21</text><text x="341" y="272">13</text></g>
    <g font-size="15"><text x="341" y="126">Outer radius</text><text x="341" y="210">Ribbon width</text><text x="341" y="294">Inner radius</text>
      <g direction="rtl" lang="ar"><text x="575" y="126">نصف القطر الخارجي</text><text x="575" y="210">عرض الشريط</text><text x="575" y="294">نصف القطر الداخلي</text></g>
    </g>
  </g>`);
const assets = {
  'dukaan-signature.svg': signatureInk,
  'dukaan-signature-reverse.svg': signatureBright,
  'dukaan-logo.svg': primary,
  'dukaan-logo-reverse.svg': master(citron, rose),
  'dukaan-logo-one-ink.svg': master('#000000', null),
  'dukaan-field.svg': field,
  'dukaan-icon.svg': icon,
  'dukaan-construction.svg': diagram,
};
for (const [filename, contents] of Object.entries(assets)) {
  await writeFile(new URL(filename, folder), contents);
}
await writeFile(new URL('../public/favicon.svg', import.meta.url), icon);

// Raster companions for print downloads and Apple devices that require PNG.
const { default: sharp } = await import('sharp');
async function png(source, width, destination) {
  await sharp(Buffer.from(source)).resize({ width }).png().toFile(fileURLToPath(new URL(destination, folder)));
}
await png(primary, 1800, 'dukaan-logo.png');
await png(icon, 180, 'dukaan-touch.png');

const filenames = [...Object.keys(assets), 'dukaan-logo.png', 'dukaan-touch.png'];
const files = await Promise.all(filenames.map(async (name) => [name, await readFile(new URL(name, folder))]));
await writeFile(new URL('dukaan-logo-kit.zip', folder), zipSync(Object.fromEntries(files), {
  level: 6, mtime: new Date(2000, 0, 1),
}));
