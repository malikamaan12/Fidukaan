"""Render downloaded production PDFs with Poppler and read their QR codes from the paper layout."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess

import pymupdf as fitz
from PIL import Image
from playwright.sync_api import expect

from print_logo_checks import artwork

MM=72/25.4
SAGE=(140/255,186/255,168/255)
ROOT=Path(__file__).resolve().parents[1]


def decode(image):
    rgba=image.convert('RGBA')
    reader="const d=require('jsqr')(new Uint8ClampedArray(require('node:fs').readFileSync(0)),+process.argv[1],+process.argv[2],{inversionAttempts:'dontInvert'});process.stdout.write(d?.data||'');"
    result=subprocess.run(['node','-e',reader,str(rgba.width),str(rgba.height)],input=rgba.tobytes(),capture_output=True,check=True,cwd=ROOT)
    return result.stdout.decode()


def render(path,directory,dpi):
    prefix=directory/(path.stem+'-'+str(dpi))
    subprocess.run(['pdftoppm','-png','-r',str(dpi),str(path),str(prefix)],check=True,capture_output=True)
    return sorted(directory.glob(prefix.name+'-*.png'),key=lambda f:int(f.stem.rsplit('-',1)[-1]))


def crop(image,rect,page):
    return image.crop(tuple(round(n*scale) for n,scale in zip(rect,[image.width/page.rect.width,image.height/page.rect.height]*2)))


def printed_faces(page):
    return [d['rect'] for d in page.get_drawings() if d['fill'] and all(abs(v-w)<.002 for v,w in zip(d['fill'],SAGE))]


def verify_scale(page):
    lines=[item for d in page.get_drawings() if d['type']=='s' for item in d['items'] if item[0]=='l']
    assert any(abs(a.y-b.y)<.01 and abs(abs(b.x-a.x)/MM-50)<.012 for _,a,b,*_ in lines), '50 mm reference ruler missing'


def check_regular(path,temp,targets,dimensions,qr_centres,locale,artifacts):
    images=render(path,temp,300)
    with fitz.open(path) as pdf:
        assert len(pdf)==len(images)==1
        page=pdf[0];assert abs(page.rect.width/MM-210)<.02 and abs(page.rect.height/MM-297)<.02
        assert pdf.xref_get_key(pdf.pdf_catalog(),'Lang')[1]==locale+'-QA';verify_scale(page)
        printed=sorted(printed_faces(page),key=lambda x:x.y0);assert len(printed)==2
        white=[d['rect'] for d in page.get_drawings() if d['fill'] and min(d['fill'])>.995 and d['rect'].width>2]
        content=page.get_text()
        if locale=='en':assert 'Front side' in content and 'Back side' in content
        else:
            assert any('PlexSansArabic' in f[3] for f in page.get_fonts())
            assert 'معاينة الميدالية للطباعة' in content and 'الوجه الأمامي' in content and 'الوجه الخلفي' in content
            assert 'اطبع بالحجم الفعلي' in content and 'امسح كل رمز بكاميرا هاتفك' in content
            assert '٦٨٫٤ × ٣٠٫٦' in content and '٥٠' in content
        for link in targets:assert link in content.replace('\n','')
        with Image.open(images[0]) as page_image:
            for rect,link,q in zip(printed,targets,qr_centres):
                assert abs(rect.width/MM-dimensions[0])<.025 and abs(rect.height/MM-dimensions[1])<.025
                square=next(r for r in white if rect.contains(r))
                actual=[(square.x0+square.x1-2*rect.x0)/2/MM,(square.y0+square.y1-2*rect.y0)/2/MM,square.width/MM]
                assert all(abs(got-exp)<.035 for got,exp in zip(actual,q)),(actual,q)
                assert decode(crop(page_image,rect+(-2,-2,2,2),page))==link
            if artifacts:
                thumb=page_image.copy();thumb.thumbnail((990,1270));thumb.save(artifacts/('paper-proof-'+locale+'.png'))
        if artifacts:(artifacts/('dukaan-key-tag-actual-size-'+locale+'.pdf')).write_bytes(path.read_bytes())
    print(f'{locale} | A4 proof, exact {dimensions[0]:.2f} × {dimensions[1]:.2f} mm, 50 mm ruler and both printed destinations verified',flush=True)


def download(page,locale,path):
    button=page.locator('#pm-paper-download')
    expect(button).to_be_enabled()
    with page.expect_download(timeout=20000) as dl:button.click()
    assert dl.value.suggested_filename=='dukaan-key-tag-actual-size-'+locale+'.pdf'
    dl.value.save_as(path)
    assert path.read_bytes().startswith(b'%PDF')


def check_stale_download(browser,base,language,temp):
    # Hold the first PDF font fetch while a customer changes their design.
    with browser.new_context(reduced_motion='reduce',accept_downloads=True) as context:
        page=context.new_page();page.goto(base+'/site/#/service/3d-printing/model');language(page,'ar')
        page.locator('[data-shape=keytag]').click()
        held=[];downloads=[];page.on('download',lambda f:downloads.append(f))
        font='**/fonts/print/IBMPlexSansArabic-Medium.ttf';page.route(font,lambda route:held.append(route))
        button=page.locator('#pm-paper-download');expect(button).to_be_enabled()
        with page.expect_request(lambda req:'IBMPlexSansArabic-Medium.ttf' in req.url):button.click()
        expect(button).to_have_attribute('aria-busy','true')
        page.locator('#pm-exact-width').fill('85');page.locator('#pm-exact-width').press('Tab')
        expect(button).to_be_enabled();assert len(held)==1
        held[0].continue_()
        tested=temp/'updated-during-export.pdf';download(page,'ar',tested)
        expect(button).to_have_attribute('aria-busy','false')
        assert len(downloads)==1
        with fitz.open(tested) as doc:
            bodies=[d['rect'] for d in doc[0].get_drawings() if d['fill'] and abs(d['fill'][0]-237/255)<.002]
            assert len(bodies)==2 and all(abs(b.width/MM-85)<.02 for b in bodies)


def check_keytag_paper(browser,base,language,artifacts=None):
    with TemporaryDirectory() as work:
        temp=Path(work)
        check_stale_download(browser,base,language,temp)
        for locale in ('ar','en'):
            ar=locale=='ar'
            with browser.new_context(viewport={'width':390 if ar else 1370,'height':900},accept_downloads=True,reduced_motion='reduce') as context:
                p=context.new_page();p.goto(base+'/site/#/service/3d-printing/model');language(p,locale)
                box=p.locator('#pm-paper');button=p.locator('#pm-paper-download');quote=p.locator('#model-next')
                expect(box).to_be_hidden();p.locator('[data-shape=keytag]').click()
                expect(box).to_be_visible();expect(button).to_have_text('تنزيل PDF بالحجم الفعلي' if ar else 'Download actual-size PDF')
                def field(id,value):
                    el=p.locator('#'+id);el.fill(value);el.press('Tab')
                def side(which):p.locator('[data-pm-side='+which+']').click()
                field('pm-exact-width','٧٦' if ar else '76');field('pm-exact-depth','٣٤' if ar else '34')
                field('pm-lettering','نور' if ar else 'Dukaan')
                p.locator('#pm-logo-file').set_input_files(artwork('svg'));expect(p.locator('.pm-logo-file')).to_have_text('studio-mark.svg')
                # A blank back is still part of the proof, with the keyring on both faces.
                if not ar:
                    plain=temp/'plain.pdf';download(p,locale,plain)
                    with fitz.open(plain) as pdf:assert len(pdf)==1 and 'Back side' in pdf[0].get_text() and 'QR destination' not in pdf[0].get_text()
                studio='https://creative-studio-qatar-concept-2026.e3qatar.chatgpt.site/site/#/service/'
                targets=[studio+'3d-printing',studio+'gifts']
                def apply(link):field('pm-qr-link',link);p.locator('#pm-qr-apply').click()
                apply(targets[0])
                if not ar:
                    one=temp/'one-side.pdf';download(p,locale,one)
                    with fitz.open(one) as pdf:
                        assert pdf[0].get_text().count('QR destination')==1 and 'Back side' in pdf[0].get_text()
                side('back');field('pm-lettering','الدوحة' if ar else 'Doha')
                p.locator('#pm-side-finish').select_option('engraved');apply(targets[1])
                p.locator('#pm-qr-map').press('Shift+ArrowLeft')
                p.locator('#pm-qr-x').evaluate("(e)=>{e.value=10;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}")
                p.locator('#pm-qr-link').fill('https://example.net/edited');side('front');expect(button).to_be_disabled()
                side('back');p.locator('#pm-qr-discard').click()
                p.locator('[data-pm-tab=settings]').click()
                scale=.9 if ar else 1.25
                field('model-scale','٩٠' if ar else '125');p.locator('#model-colour').select_option('sage');p.locator('#model-axis').select_option('x')
                expect(button).to_be_enabled();expect(quote).to_be_disabled()
                centres=p.evaluate("""()=>['front','back'].map(side=>{
                  const q=ServiceQuotes.faceLayout(pmFace(side)).qr,f=pmState.settings.scale/100;
                  return [q.leftMM*f,q.topMM*f,q.width*f];
                })""")
                path=temp/('sample-'+locale+'.pdf');download(p,locale,path)
                expect(quote).to_be_disabled()
                check_regular(path,temp,targets,(76*scale,34*scale),centres,locale,artifacts)
                if artifacts:p.locator('#pm-paper').screenshot(path=artifacts/('paper-button-'+locale+'.png'))
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                p.locator('[data-pm-tab=design]').click()
                for which in ('front','back'):
                    side(which);p.locator('#pm-qr-scan').click();expect(p.locator('#pm-qr-result')).to_have_attribute('data-status','passed')
                expect(quote).to_be_enabled()
                if not ar:
                    side('front');field('pm-exact-width','95');field('pm-exact-depth','42')
                    p.locator('[data-pm-tab=settings]').click();field('model-scale','500')
                    tiles=temp/'tiles.pdf';download(p,locale,tiles);expect(quote).to_be_disabled()
                    found=set()
                    images=render(tiles,temp,120)
                    with fitz.open(tiles) as doc:
                        assert 4<=len(doc)==len(images)<=20,(len(doc),len(images))
                        for page,img in zip(doc,images):
                            verify_scale(page)
                            body=printed_faces(page)
                            assert len(body)==1 and abs(body[0].width/MM-475)<.05 and abs(body[0].height/MM-210)<.05
                            for d in page.get_drawings():
                                r=d['rect']
                                if not d['fill'] or min(d['fill'])<.995 or r.width<20*MM:continue
                                area=next(d['scissor'] for d in page.get_drawings(extended=True) if d['type']=='clip')+(-.035,-.035,.035,.035)
                                if not area.contains(r):continue
                                with Image.open(img) as sheet:found.add(decode(crop(sheet,r,page)))
                        assert found.issuperset(targets),found
                        if artifacts:
                            doc[0].get_pixmap(matrix=fitz.Matrix(1.3,1.3)).save(artifacts/'tiled-front.png')
                    print(f'Large tag | {len(images)} A4 sheets | 475 × 210 mm | both QR codes readable on individual sheets',flush=True)
                else:
                    quote.click()
                    for target in targets:expect(p.locator('.tide-scope').first).to_contain_text(target)

