/* The coming-soon service pages use the same catalogue photography. */
function homeStudioPhotos(){
  return {
    gifts:{image:'edition-07/flower-name-pendant',name:['Floral name pendant','قلادة اسم بنقش زهري'],alt:['Gold-tone pendant with a floral engraving and the personalised name Noor.','قلادة بلون ذهبي بنقش زهري واسم نور.']},
    decor:{image:'edition-03/orbit-lattice-led-shell',name:['Sculptural light','إضاءة بتصميم منحوت'],alt:['Ivory sculptural lantern with warm light on a stone tabletop.','فانوس عاجي بتصميم منحوت وإضاءة دافئة على طاولة حجرية.']},
    'uv-printing':{image:'edition-05/botanical-photo-uv-frame',name:['Personalised photo frame','إطار صور مخصّص'],alt:['Floral photo frame displaying an illustrative family portrait.','إطار مزخرف بالزهور يعرض صورة عائلية توضيحية.']},
    '3d-printing':{image:'edition-03/hoodie-name-pen-cup',name:['Hoodie pen holder','حامل أقلام بتصميم هودي'],alt:['Cobalt hoodie-shaped pen holder with pencils on a wooden desk.','حامل أقلام أزرق بشكل هودي على مكتب خشبي.']}
  };
}
function homeProductPhoto(image,alt,sizes){
  return `<img src="shop-media/${image}.webp" srcset="shop-media/${image}-480.webp 480w, shop-media/${image}.webp 1000w" sizes="${sizes}" width="1000" height="1000" alt="${esc(studioPair(alt))}" loading="lazy" decoding="async" draggable="false">`;
}

const studioSocialProfiles = [
  ['Facebook', 'فيسبوك', 'https://www.facebook.com/fidukaan/'],
  ['Instagram', 'إنستغرام', 'https://www.instagram.com/fidukaan/'],
  ['TikTok', 'تيك توك', 'https://www.tiktok.com/@fidukaan'],
  ['Snapchat', 'سناب شات', 'https://www.snapchat.com/@fidukaan'],
  ['Threads', 'ثريدز', 'https://www.threads.com/@fidukaan'],
  ['YouTube', 'يوتيوب', 'https://www.youtube.com/@fidukaan'],
  ['Pinterest', 'بنترست', 'https://www.pinterest.com/fidukaan/'],
  ['X', 'إكس', 'https://x.com/fidukaan']
];

function studioSocialIcon(name){
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><use href="brand/social-icons.svg#${name.toLowerCase()}"></use></svg>`;
}

function studioSocialLinks(){
  const tr=studioText;
  return `<nav class="footer-social" aria-label="${tr('Dukaan on social media','دكان على مواقع التواصل الاجتماعي')}">
    <strong>${tr('Follow','تابعنا على')} <bdi lang="en" dir="ltr">@fidukaan</bdi></strong>
    <div class="footer-social-icons">${studioSocialProfiles.map(([name,arabic,href])=>{
      const platform=tr(name,arabic);
      return `<a href="${href}" target="_blank" rel="noopener noreferrer" title="${platform}"
        aria-label="${tr('Dukaan on '+name+' (opens in a new tab)','دكان على '+arabic+' (يفتح في علامة تبويب جديدة)')}">
        ${studioSocialIcon(name)}
      </a>`;
    }).join('')}</div>
  </nav>`;
}

// Start with the original Short. Only load third-party feeds on request.
const studioShort = {
  file:'/site/first-print.mp4',
  post:'https://youtube.com/shorts/E7FnvxwLHb8'
};
const studioPublicFeeds = {
  Facebook: (href,width,height)=>`https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(href)}&tabs=timeline&width=${width}&height=${height}&adapt_container_width=true&show_facepile=false&locale=${lang==='ar'?'ar_AR':'en_US'}`,
  Instagram: href=>href+'embed/',
  TikTok: href=>href.replace('/@','/embed/@')
};

function studioSocialSection(){
  const tr=studioText;
  const channels=[['YouTube','يوتيوب',studioShort.post],...studioSocialProfiles.filter(([name])=>Object.hasOwn(studioPublicFeeds,name))];
  return `<section class="studio-social" aria-labelledby="studio-social-title">
    <div class="studio-social-inner">
      <div class="studio-social-copy">
        <bdi dir="ltr" lang="en">@fidukaan</bdi>
        <h2 id="studio-social-title">${tr('Latest from <span>Dukaan.</span>','أحدث منشورات <span>دكان.</span>')}</h2>
        <p class="studio-short-copy">${tr('A name in lights, a miniature you or a tag for the charger everyone borrows. What should we print first?', 'مصباح باسمك، مجسّم يشبهك، أو اسمك على الشاحن اللي الكل يستعيره. وش نطبع أول؟')}</p>
        <div class="studio-social-choices" role="group" aria-label="${tr('Choose a social feed','اختر منصة التواصل')}">
          ${channels.map(([name,arabic],i)=>`<button type="button" data-feed="${name}" aria-controls="studio-feed" aria-pressed="${i===0}">
            ${studioSocialIcon(name)}<span>${tr(name,arabic)}</span>
          </button>`).join('')}
        </div>
        <a class="studio-social-profile" href="${channels[0][2]}" target="_blank" rel="noopener noreferrer"></a>
      </div>
      <div id="studio-feed" aria-live="polite"></div>
    </div>
  </section>`;
}

function bindStudioSocialSection(){
  const section=document.querySelector('.studio-social');
  if(!section)return;
  const buttons=section.querySelectorAll('[data-feed]');
  const panel=section.querySelector('#studio-feed');
  const profile=section.querySelector('.studio-social-profile');
  const caption=section.querySelector('.studio-short-copy');
  function showFeed(selected){
    const [name,arabic,href]=studioSocialProfiles.find(([key])=>key===selected.dataset.feed);
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button===selected)));
    const featured=name==='YouTube';
    caption.hidden=!featured;
    profile.href=featured?studioShort.post:href;
    profile.textContent=studioText('View on '+name+' ↗','شاهد على '+arabic+' ↖');
    if(featured){
      const video=document.createElement('video');
      video.controls=true;
      video.playsInline=true;
      video.preload='metadata';
      video.width=1080;
      video.height=1920;
      video.setAttribute('aria-label',studioText('Dukaan’s first print, 12 seconds. ','أول فيديو لدكان، ١٢ ثانية. ')+caption.textContent);
      video.src=studioShort.file;
      panel.replaceChildren(video);
      return;
    }
    const width=Math.max(180,Math.min(380,panel.clientWidth));
    const height=name==='Facebook'?width+410:450;
    const frame=document.createElement('iframe');
    frame.title=studioText('Dukaan posts on '+name,'منشورات دكان على '+arabic);
    frame.loading='lazy';
    frame.referrerPolicy='no-referrer';
    frame.width=width;
    frame.height=height;
    frame.src=studioPublicFeeds[name](href,width,height);
    panel.replaceChildren(frame);
  }
  buttons.forEach(button=>button.addEventListener('click',()=>{
    if(button.getAttribute('aria-pressed')!=='true')showFeed(button);
  }));
  showFeed(buttons[0]);
}

function makerFooter(){
  const tr=studioText;
  return `<footer class="footer maker-footer"><div class="wrap">
    <div class="footer-grid"><div>${studioHomeLink('brand')}<p>${t().footer}</p><a href="mailto:info@fidukaan.com" dir="ltr">info@fidukaan.com</a>${studioSocialLinks()}</div>
    <div><strong>${tr('Shop','تسوّق')}</strong><a href="/${lang}/shop">${tr('All products','كل المنتجات')}</a>${collectionOpen('print')?`<a href="#/shop/collection/print">${tr('3D prints','مطبوعات ثلاثية الأبعاد')}</a>`:''}${collectionOpen('gifts')?`<a href="${boxPath}">${tr('Build a gift box','كوّن صندوق هدايا')}</a>`:''}<a href="#/shop/bag">${tr('Your quote bag','سلّة عرض السعر')}</a>${studioRoute().startsWith('#/shop')?`<button type="button" class="account-entry" data-rewards="account">${tr('My account & newsletters','حسابي والنشرات البريدية')}</button>`:''}</div>
    <div><strong>${tr('Dukaan studio','استوديو دكان')}</strong><a href="#/services">${tr('Making studios','استوديوهات التصميم')}</a><a href="/en/guides" hreflang="en">${tr('Printing guides','أدلة الطباعة بالإنجليزية')}</a><a href="#/help">${tr('Contact the studio','تواصل مع الاستوديو')}</a><a href="#/privacy">${tr('Your details and artwork','بياناتك وملفات التصميم')}</a><a href="#/partners">${tr('Partner account','حساب الشريك')}</a>
      <a href="brand/dukaan-brand-guidelines-${lang}.pdf" hreflang="${lang}" type="application/pdf">${tr('Brand guidelines (PDF)','دليل الهوية (PDF)')}</a></div></div>
    <div class="footer-bottom"><span>© ${tr('Dukaan','دكان')}</span><bdi lang="en" dir="ltr">fidukaan.com</bdi><span>${tr('Qatar','قطر')}</span></div>
  </div></footer>`;
}

home = function studioHome(){
  return ServiceQuotes.printHomepage({
    locale: lang, products: shopListings(), enabled: shopAvailability.enabled, social: studioSocialLinks()
  });
};

render();
