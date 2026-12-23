import {productPath} from './shop-urls.js';
import {catalogueCollections} from './catalogue-print.js';
import {printMedia, printMediaButtons} from './print-media.js';
import {shopSamplePhoto} from './shop-catalogue.js';

const hero = [
  ['spiral-vase', 53, 63],
  ['orbit-lattice-led-shell', 70, 35],
  ['joyful-planter', 92, 66]
];
const picks = ['hoodie-name-pen-cup', 'alpine-glow-led-shell', 'mechanical-dragon-bust', 'articulated-fox-charm'];
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const icon = path => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const arrow = icon('<path d="M4 12h16m-6-6 6 6-6 6"/>');
const plus = icon('<path d="M5 12h14M12 5v14"/>');
const bag = icon('<path d="M4.6 7.8h14.8l1.2 12a1 1 0 0 1-1 1.1H4.4a1 1 0 0 1-1-1.1zM8.5 8V6a3.5 3.5 0 1 1 7 0v2"/>');
const globe = icon('<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M3 12h18"/>');

export const printHomeTitle = locale => locale === 'ar' ? 'طباعة ثلاثية الأبعاد حسب الطلب في قطر' : 'Custom 3D printing in Qatar';
export function printAnswers(locale,lamp){
  const t=(en,ar)=>locale==='ar'?ar:en;
  return [
    [t('How do I order a 3D print in Qatar?','كيف أطلب طباعة ثلاثية الأبعاد في قطر؟'),
      t('Choose a print or upload your model. Set the size and material, then request a quote. Dukaan emails the price and timing for your approval.','اختر تصميمًا أو ارفع نموذجك وحدّد المقاس والخامة ثم اطلب عرض سعر. يرسل دكان السعر والمدة بالبريد للموافقة.')],
    [t('What files can I upload?','ما الملفات التي يمكنني رفعها؟'),t('The studio accepts STL, OBJ and GLB models up to 10 MB. You can preview the model and check its dimensions before sending it.','يمكنك رفع ملفات STL وOBJ وGLB بحجم يصل إلى ١٠ ميغابايت ومعاينة أبعاد النموذج قبل الإرسال.')],
    [t('How much will my print cost?','كم تبلغ تكلفة الطباعة؟'),t('For priced items, the one-piece estimate includes setup. Size, finish and quantity can change the total. We confirm delivery separately before you approve.','يشمل تقدير سعر القطعة الواحدة تجهيزها إذا كان السعر معروضًا. يعتمد الإجمالي على المقاس والتشطيب والكمية. نؤكد التوصيل بشكل منفصل قبل الموافقة.')],
    ...(lamp?[[t('Can I choose the shadow on a wall lamp?','هل يمكنني اختيار ظلّ المصباح الجداري؟'),t('Yes. Start with falcon wings, the Doha skyline, palm fronds or a crescent and stars. You can also ask for your own design. Include the wall size in your request.','نعم، اختر جناحي صقر أو أفق الدوحة أو سعف النخيل أو هلالًا ونجومًا. يمكنك طلب تصميم خاص. أرسل أبعاد الجدار مع طلبك.')]]:[])
  ];
}
export const printHomeDescription = locale => locale === 'ar'
  ? 'اكتشف تصاميم دكان المطبوعة بتقنية ثلاثية الأبعاد أو ارفع نموذجك الخاص واطلب عرض سعر في قطر.'
  : 'Explore 3D-printed lighting, planters and desk accessories from Dukaan or upload your own 3D model for a quote in Qatar.';

// Both the initial HTML and the interactive site use the same selection and layout.
// The group photograph is only accurate when all three pictured pieces are on sale.
export function printHomepage({locale, products, enabled, server = false, social = ''}) {
  const ar = locale === 'ar', t = (en, arabic) => ar ? arabic : en;
  const open = enabled.includes('print');
  const available = open ? products.filter(p => p.active !== false && p.comingSoon === false && catalogueCollections(p).includes('print')) : [];
  const bySku = new Map(available.map(p => [p.sku, p]));
  const trio = hero.every(([sku]) => bySku.has(sku));
  const single = !trio && (hero.map(([sku]) => bySku.get(sku)).find(Boolean) || available[0]);
  const shown = new Set(trio ? hero.map(([sku]) => sku) : single ? [single.sku] : []);
  const lamp = bySku.get('falcon-wall-projection-lamp');
  if(lamp)shown.add(lamp.sku);
  const choices = [...new Set([...picks, ...available.filter(p => p.featured).map(p => p.sku), ...bySku.keys()])]
    .filter(sku => bySku.has(sku) && !shown.has(sku)).slice(0, 4).map(sku => bySku.get(sku));
  const name = p => esc(p.name[ar ? 1 : 0]);
  const productUrl = p => productPath(locale,p.sku);
  const shop = `/${locale}/shop/collection/print`;
  const upload = '#/service/3d-printing/model/upload';
  const other = ar ? 'en' : 'ar';
  const contact = t('Contact', 'تواصل معنا');
  const print = t('Shop 3D prints', 'تسوّق المطبوعات');
  const custom = t('Print your model', 'اطبع نموذجك');
  const how = t('How it works', 'طريقة الطلب');
  const language = t('العربية','English');
  const logo = `<a class="ph-brand" href="/${locale}" aria-label="${t('Dukaan home','صفحة دكان الرئيسية')}"><img width="472" height="286" src="brand/dukaan-header.svg?v=755fc97a2fc8" alt=""></a>`;
  const navigation = `${available.length ? `<a href="${shop}">${t('3D prints','مطبوعات ثلاثية الأبعاد')}</a>` : ''}
    ${lamp ? `<a href="${productUrl(lamp)}">${t('Luma lamp','مصباح لوما')}</a>` : ''}
    ${open ? `<a href="${upload}">${custom}</a><a href="#/approach">${how}</a>` : ''}<a href="/${locale}/contact">${contact}</a>`;

  function photo(p, large = false, eager = false) {
    const sample = shopSamplePhoto(p.template, p.image, locale);
    const sizes = large ? '(max-width:800px) 100vw, 50vw' : '(max-width:800px) 44vw, 22vw';
    return `<img src="${esc(p.image)}"${sample ? ` srcset="${esc(sample.srcset)}" sizes="${sizes}"` : ''} width="${sample?.width || 1000}" height="${sample?.height || 1000}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}>`;
  }
  function hotspot(p, x, y) {
    const label = t('View ', 'عرض ') + name(p);
    const element = server ? 'a' : 'button';
    const action = server ? `href="${productUrl(p)}"` : `type="button" data-market-quick="${esc(p.sku)}" aria-haspopup="dialog"`;
    return `<${element} class="ph-pin" ${action} style="--x:${x}%;--y:${y}%" aria-label="${label}">
      <span>${plus}</span><bdi aria-hidden="true">${name(p)}</bdi></${element}>`;
  }
  const scene = trio ? `<div class="ph-stage">
      <img class="ph-art" src="shop-media/print-hero.webp" width="1774" height="887" fetchpriority="high" alt="${t('A blue spiral vase, a glowing ivory lantern and a pink planter making a heart with its hands.','مزهرية زرقاء لولبية وفانوس عاجي مضيء وأصيص وردي يرسم قلباً بيديه.')}">
      ${hero.map(([sku, x, y]) => hotspot(bySku.get(sku), x, y)).join('')}
    </div>` : single ? `<div class="ph-single">${photo(single, true, true)}${hotspot(single, 50, 78)}</div>` : '';
  const intro = !open ? t('Coming soon', 'قريبًا') : scene
    ? t('Choose a studio design or upload your own. We print each piece to order in Qatar.', 'اختر من تصاميمنا أو ارفع نموذجك الخاص. نطبع كل قطعة حسب الطلب في قطر.')
    : t('Upload your own design for a custom 3D print in Qatar.', 'ارفع تصميمك لنطبعه لك حسب الطلب في قطر.');
  const start = `<a class="ph-primary" href="${upload}">${custom}${arrow}</a>`;

  return `<main class="print-home${server ? '' : ' studio-home'}" ${server ? 'data-print-preview' : ''} id="main-content" lang="${locale}">
    <header class="ph-bar ph-wrap">
      ${logo}
      <nav class="ph-links" aria-label="${t('Main navigation','التنقل الرئيسي')}">${navigation}</nav>
      <div class="ph-tools">
        ${server ? `<a class="ph-lang" lang="${other}" href="/${other}">${globe}${language}</a>` : `<button class="ph-lang" type="button" id="language" lang="${other}">${globe}${language}</button>`}
        <a class="ph-bag" href="#/shop/bag" aria-label="${t('Quote bag','سلّة عرض السعر')}">${bag}<span data-shop-badge></span></a>
        <details class="studio-menu ph-menu"><summary aria-label="${t('Menu','القائمة')}">${icon('<path d="M3 8h18M3 16h18"/>')}</summary>
          <nav>${navigation}</nav>
        </details>
      </div>
    </header>
    <section class="ph-hero${scene ? '' : ' ph-empty'}" aria-labelledby="ph-title">
      <div class="ph-copy">
        <h1 id="ph-title">${t('3D printing.', 'طباعة ثلاثية الأبعاد')}<br><span>${t('Made yours.', 'بلمستك.')}</span></h1>
        <p>${intro}</p>
        <div class="ph-actions">${!open ? `<a href="/${locale}/contact" class="ph-primary">${contact}</a>` : !scene ? start :
          `<a class="ph-primary" href="${shop}">${print}</a><a class="ph-link" href="${upload}">${t('Upload a model','ارفع نموذجك')}${arrow}</a>`}</div>
      </div>
      ${scene}
    </section>
    ${lamp && single !== lamp ? `<section class="ph-lamp" aria-labelledby="ph-lamp-title">
      <a class="ph-projection" href="${productUrl(lamp)}" aria-label="${name(lamp)}">${photo(lamp, true)}</a>
      <div class="ph-copy">
        <strong>${t('Wall projection lamp','مصباح للإسقاط الجداري')}</strong>
        <h2 id="ph-lamp-title">${t('Luma.', 'لوما.')}</h2>
        <p>${t('One light. Four shadows. Choose wings, the Doha skyline, palm fronds or a crescent and stars.', 'ضوء واحد وأربعة ظلال. اختر الجناحين أو أفق الدوحة أو سعف النخيل أو الهلال والنجوم.')}</p>
        <a class="ph-primary" href="${productUrl(lamp)}">${t('Explore Luma','اكتشف مصباح لوما')}${arrow}</a>
        ${server ? '' : printMediaButtons(lamp, locale)}
      </div>
    </section>` : ''}
    ${choices.length ? `<section class="ph-picks ph-wrap" aria-labelledby="ph-picks-title">
      <div class="ph-heading"><h2 id="ph-picks-title">${t('Studio picks.', 'مختارات الاستوديو')}</h2>
        <a class="ph-link" href="${shop}">${t('View all prints','كل المطبوعات')}${arrow}</a></div>
      <div class="ph-grid">${choices.map(p => {
        const media = printMedia(p, locale);
        return `<article class="ph-card"><a class="ph-item" href="${productUrl(p)}">
          <div>${media ? `<img src="${media.image}" width="619" height="619" loading="lazy" alt="${esc(media.alt)}">` : photo(p)}</div>
          <h3><bdi>${name(p)}</bdi>${arrow}</h3>
        </a>${server ? '' : printMediaButtons(p,locale)}</article>`;
      }).join('')}</div>
    </section>` : ''}
    ${open ? `<section id="services" class="ph-custom" aria-labelledby="ph-make-title">
      <div class="ph-copy">
        <h2 id="ph-make-title">${t('From file<br>to form.', 'من ملفّك<br>إلى يديك.')}</h2>
        <p>${t('Upload an STL, OBJ or GLB file. Preview your model, set the size and choose a material.', 'ارفع ملفًا بصيغة STL أو OBJ أو GLB. عاين نموذجك وحدّد أبعاده واختر الخامة.')}</p>
        ${start}
      </div>
      <div class="ph-stage"><img class="ph-art" src="shop-media/print-studio.webp" width="1774" height="887" loading="lazy" alt="${t('A 3D printer laying down a fine blue layer on a spiral vase.', 'طابعة ثلاثية الأبعاد تضيف طبقة زرقاء دقيقة إلى مزهرية لولبية.')}"></div>
    </section>
    <section class="ph-how ph-wrap" id="approach" aria-labelledby="ph-how-title">
      <div><h2 id="ph-how-title">${how}</h2>
        <a class="ph-link" href="#/contact/3d-printing">${t('Talk to the studio','تواصل مع الاستوديو')}${arrow}</a></div>
      <div class="ph-steps">
        ${[
          [t('Choose a design', 'اختر التصميم'), available.length
            ? t('Choose a print from the collection, or bring your own 3D model. The studio accepts files up to 10 MB.', 'اختر قطعة من المجموعة أو ارفع نموذجك ثلاثي الأبعاد بحجم يصل إلى ١٠ ميغابايت.')
            : t('Upload your 3D model in the studio. Files can be up to 10 MB.', 'ارفع نموذجك ثلاثي الأبعاد بحجم يصل إلى ١٠ ميغابايت.')],
          [t('Make it yours', 'أضف لمستك'), t('Check the dimensions and choose from the materials and finishes available for your design.', 'راجع الأبعاد واختر من بين الخامات والتشطيبات المتاحة لتصميمك.')],
          [t('Request a quote', 'اطلب عرض سعر'), t('Send your selections to the studio for a quote. We’ll confirm the price and timing with you before printing.', 'أرسل اختياراتك إلى الاستوديو لطلب عرض سعر. سنؤكد معك السعر وموعد التسليم قبل الطباعة.')]
        ].map(([title, body], i) => `<details${i === 0 ? ' open' : ''}><summary>${title}${plus}</summary><p>${body}</p></details>`).join('')}
      </div>
    </section>
    <section class="ph-how ph-wrap ph-answers" aria-labelledby="ph-answers-title">
      <div><h2 id="ph-answers-title">${t('Before you order.', 'قبل أن تطلب.')}</h2><a class="ph-link" hreflang="en" href="/en/guides">${t('Explore printing guides','أدلة الطباعة بالإنجليزية')}${arrow}</a><br><a class="ph-link" href="/${locale}/contact">${t('Ask a question','اسألنا')}${arrow}</a></div>
      <div class="ph-steps">${printAnswers(locale,lamp).map(([q,a])=>`<details><summary>${q}${plus}</summary><p>${a}</p></details>`).join('')}</div>
    </section>` : ''}
    <footer class="ph-footer"><div class="ph-wrap">
      <div class="ph-footer-top"><div>${logo}<a href="mailto:info@fidukaan.com" dir="ltr">info@fidukaan.com</a></div>${social}</div>
      <div class="ph-footer-bottom"><span>© ${t('Dukaan Qatar','دكان قطر')}</span>
        ${server?'':`<button type="button" class="account-entry" data-rewards="account">${t('My account & newsletters','حسابي والنشرات البريدية')}</button>`}
        <a href="/${locale}/contact">${contact}</a><a href="#/privacy">${t('Privacy','الخصوصية')}</a>
        <a href="brand/dukaan-brand-guidelines-${locale}.pdf" type="application/pdf">${t('Brand guidelines','دليل الهوية')}</a>
        <a href="#/partners">${t('Partner account','حساب الشريك')}</a><a href="#/admin">${t('Team workspace','مساحة الفريق')}</a>
      </div>
    </div></footer>
    ${server ? '' : '<dialog class="market-preview" data-lenis-prevent aria-labelledby="market-preview-title"></dialog>'}
  </main>`;
}
