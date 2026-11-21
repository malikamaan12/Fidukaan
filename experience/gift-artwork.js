const inkColours = { dark: '#272433', gold: '#aa712c', white: '#fffaf2' };
const engraving = { ivory: '#876647', rose: '#875652', sage: '#536d59' };
export const surfaceFinishes = {
  matte: { roughness: .93, metalness: 0, clearcoat: 0, relief: .001 },
  gloss: { roughness: .19, metalness: .06, clearcoat: 1, relief: .012 },
  foil: { roughness: .24, metalness: .86, clearcoat: .52, relief: .005 },
  engraved: { roughness: .96, metalness: 0, clearcoat: 0, relief: -.011 }
};

export function letteringDirection(value) {
  for (const letter of value) {
    if (!/\p{Letter}/u.test(letter)) continue;
    return /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(letter) ? 'rtl' : 'ltr';
  }
  return 'ltr';
}

function wrapWords(ctx, words, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function paintText(ctx, value, x, y, width, height, size) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = letteringDirection(value);
  const words = value.trim().split(/\s+/u);
  let fontSize = Math.floor(height * ({ small: .34, medium: .47, large: .62 }[size] || .47));
  let lines, spacing;
  do {
    ctx.font = '650 ' + fontSize + 'px "Segoe UI", Tahoma, Arial, sans-serif';
    lines = wrapWords(ctx, words, width);
    spacing = fontSize * 1.35;
    if (spacing * lines.length <= height && lines.every(line => ctx.measureText(line).width <= width)) break;
    fontSize -= 1;
  } while (fontSize > 6);
  lines.forEach((line, i) => ctx.fillText(line, x, y + (i - (lines.length - 1) / 2) * spacing, width));
}

// The GPU decal and the software projection both read these same transparent pixels.
export function paintGiftArtwork(canvas, bump, state, surface, language) {
  const w = 1024, h = Math.round(w * surface.height / surface.width);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = bump.width = w; canvas.height = bump.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const logo = state.artImage;
  const text = state.message.trim() || (!logo && state.sampleLettering!==false ? (language === 'ar' ? 'دكان' : 'Dukaan') : '');
  const cY = h * ({ top: .35, center: .50, bottom: .65 }[state.placement] || .5);
  const areaHeight = h * .64;
  const logoHeight = areaHeight * (text ? .53 : .91);
  if (logo) {
    const scale = Math.min(w * .77 / logo.naturalWidth, logoHeight / logo.naturalHeight);
    const lw = logo.naturalWidth * scale, lh = logo.naturalHeight * scale;
    const cy = cY - (text ? areaHeight * .19 : 0);
    ctx.drawImage(logo, (w - lw) / 2, cy - lh / 2, lw, lh);
  }
  if (text) {
    ctx.fillStyle = inkColours[state.ink] || inkColours.dark;
    const textHeight = logo ? areaHeight * .44 : areaHeight;
    paintText(ctx, text, w / 2, cY + (logo ? areaHeight * .30 : 0), w * .92, textHeight, state.textSize);
  }
  if (state.finish === 'foil' || state.finish === 'engraved') {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = state.finish === 'foil' ? '#d8a749' : engraving[state.colour];
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  const depth = bump.getContext('2d');
  depth.clearRect(0, 0, w, h);
  depth.drawImage(canvas, 0, 0);
  depth.globalCompositeOperation = 'source-in';
  depth.fillStyle = '#fff'; depth.fillRect(0, 0, w, h);
  depth.globalCompositeOperation = 'destination-over';
  depth.fillStyle = '#000'; depth.fillRect(0, 0, w, h);
  depth.globalCompositeOperation = 'source-over';
}
