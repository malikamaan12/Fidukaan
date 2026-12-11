import { shopItems } from './shop-catalogue.js';
import { defaultShape, unitMM } from './print-plan.js';
import {printDimensions as cataloguePrintDimensions} from './catalogue-print.js';

export const decorFormats={
  'desk-object':{size:[160,180,60],material:'wood',options:{freestanding:['Freestanding','قائمة بذاتها'],plinth:['Display plinth','قاعدة عرض']}},
  'wall-piece':{size:[360,300,24],material:'metal',options:{flush:['Flush wall mount','تثبيت ملاصق للحائط'],standoff:['Raised wall mount','تثبيت بارز عن الحائط']}},
  'event-display':{size:[420,300,100],material:'acrylic',options:{counter:['Counter display','عرض على طاولة'],foot:['Removable foot','قاعدة قابلة للفك']}}
};

// Sample stock envelopes. All measurements are tray width, front-to-back depth, then height, in mm.
export const giftCardDimensions = [85, 49, 1];
const giftStock = {
  'gift-box': [140, 140, 45],
  'gift-keyring': [45, 65, 6],
  'gift-award': [150, 105, 32]
};

function uvDimensions(product, plan) {
  const [width, length] = product.size;
  const relief = plan?.finish === 'raised' ? {fine: .2, medium: .44, bold: .72}[plan.relief] : 0;
  // A tumbler rests on its side. The design's print window only changes the artwork.
  if (product.shape === 'cylinder') return [width + 2 * relief, length, width + 2 * relief];
  const thickness = {disc: 4, card: 1.3, decal: .65, case: 8}[product.shape] ?? 5;
  const lip = product.shape === 'case' ? 1.4 : 0;
  return [width, length, thickness + Math.max(lip, relief)];
}

function printDimensions(product, plan) {
  if (plan) {
    const factor = unitMM[plan.units] * plan.scale / 100;
    const [x, y, z] = plan.mesh.size.map(length => length * factor);
    // The attached STL includes both faces' relief. Its print-bed orientation does not change its packing pose.
    return product.code === 'organiser' ? [x, z, y] : [x, y, z];
  }
  const shape = defaultShape(product.code);
  if (shape.kind === 'organiser') return [shape.width, shape.depth, shape.width];
  return [shape.width, shape.depth, shape.wall + shape.relief];
}

function decorDimensions(sku, decor) {
  const [width, length, thickness] = decor?.size ?? decorFormats[sku].size;
  // Decor travels face up. Allow for the fitted base, rear spacers or a removable foot laid on the piece.
  if (sku === 'desk-object' && (decor?.display === 'plinth' || decor?.text)) {
    return [width, Math.ceil(length * 1.06), thickness];
  }
  if (decor?.display === 'standoff') return [width, length, Math.ceil(thickness * 1.4)];
  if (decor?.display === 'foot') {
    return [width, Math.max(length, thickness), thickness + Math.ceil(length * .07)];
  }
  return [width, length, thickness];
}

export function giftProductDimensions(line) {
  if(line.sku==='catalogue-print' && line.product?.printDetails)return cataloguePrintDimensions(line.product,line.spec?.cataloguePrint);
  const product = shopItems[line.sku];
  switch (product.group) {
    case 'uv': return uvDimensions(product, line.uvPlan);
    case 'print': return printDimensions(product, line.spec?.printPlan);
    case 'decor': return decorDimensions(line.sku, line.spec?.decor);
    case 'gifts': return [...giftStock[line.sku]];
    case 'jewellery': {
      // The chain is draped over a 55.5 × 44.5 mm insert. Tall lettering can project below it.
      const chainCm = Number(line.spec?.chainLength ?? 45);
      const pendantMm = Number(line.spec?.pendantSize ?? 32);
      const depth = Math.max(45, Math.ceil(23 + 9.2 * chainCm / 45 + pendantMm / 2));
      return [56, depth, 6];
    }
    default: throw new Error('Unknown gift box product');
  }
}
