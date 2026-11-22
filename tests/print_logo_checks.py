"""Test the editable artwork, exported geometry and both sides of a sample quote."""
from io import BytesIO
from pathlib import Path
import struct
from uuid import uuid4

from PIL import Image, ImageDraw
from playwright.sync_api import expect

from service_quote_checks import verify_quote


def artwork(extension):
    name='studio-mark.'+extension
    if extension=='svg':
        return dict(name=name,mimeType='image/svg+xml',buffer=Path(__file__).with_name('fixtures').joinpath(name).read_bytes())
    paper=(246,245,239,255) if extension=='jpg' else (0,0,0,0)
    image=Image.new('RGBA',(140,96),paper)
    pen=ImageDraw.Draw(image)
    colour=(40,79,82,255)
    pen.ellipse((11,10,79,78),fill=colour)
    pen.ellipse((21,20,69,68),fill=paper)
    pen.ellipse((37,36,53,52),fill=colour)
    pen.polygon([(76,82),(95,16),(107,16),(88,82)],fill=colour)
    pen.polygon([(98,82),(113,33),(125,33),(110,82)],fill=colour)
    data=BytesIO()
    if extension=='jpg':image.convert('RGB').save(data,'JPEG',quality=95)
    else:image.save(data,extension.upper(),lossless=True)
    return dict(name=name,mimeType='image/'+('jpeg' if extension=='jpg' else extension),buffer=data.getvalue())


def set_range(page,key,value):
    control=page.locator('#pm-logo-'+key)
    current=float(control.input_value())
    step=float(control.get_attribute('step'))
    for _ in range(round(abs(value-current)/step)):
        control.press('ArrowUp' if value>current else 'ArrowDown')
    assert abs(float(control.input_value())-value)<.0001


def download(page):
    with page.expect_download() as event:
        page.locator('#pm-download').click()
    return Path(event.value.path()).read_bytes()


def relief_bounds(raw,z):
    triangles=struct.unpack_from('<I',raw,80)[0]
    assert len(raw)==84+50*triangles
    xs,ys=[],[]
    for i in range(triangles):
        vertices=struct.unpack_from('<9f',raw,96+i*50)
        if all(abs(v-z)<.0001 for v in vertices[2::3]):
            xs.extend(vertices[::3]);ys.extend(vertices[1::3])
    assert xs,('Missing artwork at the selected height',z)
    return max(xs)-min(xs),max(ys)-min(ys),(min(xs)+max(xs))/2,(min(ys)+max(ys))/2


def verify_face(raw,shape,scale=1):
    logo=shape['logo']
    margin=shape['hole']+7 if shape['kind']=='keytag' else 0
    width,depth=shape['width'],shape['depth']
    available_w,available_h=width-margin-8,depth-8
    factor=min(available_w/logo['pw'],available_h/logo['ph'])*logo['size']/100
    w,h=factor*logo['pw'],factor*logo['ph']
    x=-width/2+margin+4+w/2+(available_w-w)*logo['x']/100
    y=depth/2-4-h/2-(available_h-h)*logo['y']/100
    z=shape['wall']+(logo['depth'] if logo['style']=='raised' else -logo['depth'])
    found=relief_bounds(raw,z*scale)
    for actual,expected in zip(found,(w,h,x,y)):
        assert abs(actual-expected*scale)<.002,(actual,expected,shape['kind'],logo['style'])


def summary(scope,brief,locale):
    ar=locale=='ar'
    shape=brief['scope']['printPlan']['shape'];logo=shape['logo']
    for label in (['ملف الشعار','بروز الشعار أو حفره','أبعاد الشعار','مركز الشعار على الوجه'] if ar else
                  ['Logo artwork','Logo relief','Logo size','Logo centre on the face']):
        expect(scope.get_by_text(label,exact=True)).to_have_count(1)
    expect(scope).to_contain_text(logo['name'])
    position='من اليسار' if ar else 'from left'
    expect(scope).to_contain_text(position)
    expected=('بارز' if ar else 'Raised') if logo['style']=='raised' else ('غائر' if ar else 'Engraved')
    expect(scope).to_contain_text(expected+' · '+('١٫٤ مم' if ar else '1.4 mm'))


def submit_sample(browser,base,messages,language,headers,artifacts,kind,locale,source,final_style):
    ar=locale=='ar'
    options=dict(viewport={'width':390 if ar else 1440,'height':900},locale='ar-QA' if ar else 'en-GB',reduced_motion='reduce')
    with browser.new_context(**options) as creator,browser.new_context(**options,extra_http_headers=headers) as owner,browser.new_context(**options) as customer:
        page=creator.new_page()
        page.goto(base+'/site/#/service/3d-printing')
        language(page,locale);page.locator('#view-model-link').click()
        maker=page.locator('[data-print-maker]')
        expect(page.locator('#pm-logo-file')).to_have_count(0)
        page.locator('[data-shape="'+kind+'"]').click()
        text=('دكان' if ar else 'Dukaan') if kind=='nameplate' else ('نور' if ar else '')
        inscription=page.locator('#pm-lettering')
        inscription.fill(text);inscription.press('Tab')
        page.locator('#pm-letter-style').select_option('raised' if final_style=='engraved' else 'engraved')
        file=artwork(source)
        upload=page.locator('#pm-logo-file')
        expect(upload).to_have_accessible_name('رفع شعار' if ar else 'Upload logo')
        upload.set_input_files(file)
        name=page.locator('.pm-logo-file')
        expect(name).to_have_text(file['name'])
        expect(maker).to_have_attribute('data-mesh-status','fits')
        if kind=='nameplate':
            upload.set_input_files(dict(name='blank.png',mimeType='image/png',buffer=b'invalid'))
            expect(page.locator('.pm-logo-status')).to_contain_text('يظل شعارك السابق' if ar else 'previous logo')
            expect(name).to_have_text(file['name'])
            upload.set_input_files(dict(name='active.svg',mimeType='image/svg+xml',buffer=b'<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))
            expect(page.locator('.pm-logo-status')).to_contain_text('SVG')
            upload.set_input_files(file);expect(page.locator('.pm-logo-status')).to_be_empty()
        page.locator('#pm-logo-remove').click();expect(name).to_have_count(0)
        page.locator('#pm-undo').click();expect(name).to_have_text(file['name'])
        page.locator('#pm-redo').click();expect(name).to_have_count(0)
        page.locator('#pm-undo').click();expect(name).to_have_text(file['name'])
        set_range(page,'size',68)
        set_range(page,'depth',1.4)
        page.locator('#pm-logo-centre').click()
        placement=page.locator('#pm-logo-map')
        placement.press('Shift+ArrowLeft')
        expect(page.locator('#pm-logo-x')).to_have_value('40')
        placement.press('ArrowDown');expect(page.locator('#pm-logo-y')).to_have_value('51')
        placement.scroll_into_view_if_needed();box=placement.bounding_box()
        page.mouse.move(box['x']+box['width']*.5,box['y']+box['height']*.5)
        page.mouse.down();page.mouse.move(box['x']+box['width']*.27,box['y']+box['height']*.48,steps=5);page.mouse.up()
        assert int(page.locator('#pm-logo-x').input_value())<40
        set_range(page,'x',15);set_range(page,'y',62)
        if ar:
            page.locator('#pm-logo-preview').click()
            expect(page.locator('#model-canvas')).to_be_focused()
            page.locator('#pm-edit-logo').click();expect(placement).to_be_focused()
        page.reload();expect(name).to_have_text(file['name'])
        expect(page.locator('#pm-logo-size')).to_have_value('68')
        expect(page.locator('#pm-logo-x')).to_have_value('15')
        expect(page.locator('#pm-logo-y')).to_have_value('62')
        def local_shape():
            return page.evaluate("JSON.parse(localStorage.getItem('dukaan-print-maker-v1')).shape")
        previews=[]
        for style in (('engraved','raised') if final_style=='raised' else ('raised','engraved')):
            page.locator('#pm-logo-style').select_option(style)
            expect(page.locator('#model-next')).to_be_enabled()
            expect(maker).to_have_attribute('data-mesh-status','fits')
            raw=download(page);previews.append(raw)
            verify_face(raw,local_shape())
        assert previews[0]!=previews[1]
        page.locator('[data-pm-camera=top]').click()
        view=page.locator('#model-canvas canvas').first
        before=view.screenshot();page.locator('[data-pm-camera=home]').click()
        assert view.screenshot()!=before
        if artifacts and kind=='nameplate':
            if ar:page.locator('.pm-stage-card').screenshot(path=artifacts/'logo-model-ar.jpg')
            else:
                page.locator('.pm-editor-tabs').evaluate("(e)=>e.scrollIntoView({block:'start'})")
                page.screenshot(path=artifacts/'logo-placement-en.jpg')
        chosen=local_shape()
        page.locator('#model-quantity').fill('٢' if ar else '2')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        page.locator('#model-next').click()
        form=page.locator('#enquiry');expect(form.locator('.tide-scope')).to_contain_text(file['name'])
        expect(page.locator('[data-design-preview=print] .proof-controls')).to_be_visible(timeout=20000)
        email=f'logo-{kind}-{locale}-{uuid4().hex[:6]}@example.invalid'
        form.locator('[name=name]').fill('عميل تجريبي' if ar else 'Sample Maker')
        form.locator('[name=email]').fill(email)
        # Chromium omits multipart POST bytes from the network event when a file is present.
        page.evaluate("""() => {
            const send=window.fetch;
            window.fetch=function(url,options){
                if(url==='/api/enquiries')window.submittedPrintDesign=options.body.get('design');
                return send.apply(this,arguments);
            };
        }""")
        with page.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as posted:
            form.locator('[type=submit]').click()
        response=posted.value
        assert response.status==201,response.text()
        payload=page.evaluate('window.submittedPrintDesign')
        assert isinstance(payload,str) and chosen['logo']['mask'] not in payload and '"mask"' not in payload
        eid=response.json()['id']
        record=owner.request.get(base+'/api/admin?id='+eid).json()
        brief=record['serviceQuote']['brief'];scope=brief['scope']
        del chosen['logo']['mask']
        assert scope['printPlan']['shape']==chosen and scope['quantity']==2
        assert all(scope['printPlan']['mesh'][key]==0 for key in ('degenerate','nonManifold','boundary','winding'))
        actual=owner.request.get(base+'/api/admin?file='+eid).body()
        assert actual==raw
        rates=[(line['quantity'],line['price']) for line in record['serviceQuote']['items']]
        total=round(sum(q*rate for q,rate in rates),2)
        verify_quote(owner,customer,base,messages,language,headers,artifacts,eid,email,locale,brief,rates,total,scope['designFile'],actual,summary)
        print(f'Logo {kind} {locale} | {source} | {final_style} | identical print geometry, approval, QAR {total:.2f}',flush=True)


def check_editing_continuity(browser,base,language):
    with browser.new_context(viewport={'width':390,'height':860},reduced_motion='reduce') as context:
        # Hold one local image decode so navigation and replacement are exercised deterministically.
        context.add_init_script("""const decode=HTMLImageElement.prototype.decode;
            HTMLImageElement.prototype.decode=async function(){
                if(window.holdArtwork&&this.src.startsWith('blob:')){
                    window.holdArtwork=false;
                    await new Promise(done=>window.resumeArtwork=done);
                }
                return decode.call(this);
            };
            const get=HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext=function(type,...args){
                return type.startsWith('webgl')?null:get.call(this,type,...args);
            };""")
        p=context.new_page();p.goto(base+'/site/#/service/3d-printing/model')
        p.locator('[data-shape=nameplate]').click()
        p.locator('#pm-lettering').fill('دار');p.locator('#pm-lettering').press('Tab')
        expect(p.locator('#model-canvas')).to_have_attribute('data-renderer','canvas')
        file=p.locator('#pm-logo-file');name=p.locator('.pm-logo-file')
        original=artwork('png');new=artwork('jpg')
        file.set_input_files(dict(name='large.png',mimeType='image/png',buffer=b'0'*5000001))
        expect(p.locator('.pm-logo-status')).to_contain_text('up to 5 MB')
        def hold(sample):
            p.evaluate("window.resumeArtwork=null;window.holdArtwork=true")
            file.set_input_files(sample)
            p.wait_for_function("typeof window.resumeArtwork==='function'")
            expect(p.locator('#model-next')).to_be_disabled()
        hold(original);p.locator('[data-pm-tab=settings]').click()
        language(p,'ar')
        p.evaluate('window.resumeArtwork()')
        expect(p.locator('#model-next')).to_be_enabled()
        p.locator('[data-pm-tab=design]').click();expect(name).to_have_text(original['name'])
        p.locator('#pm-logo-map').press('Shift+ArrowRight');set_range(p,'depth',1.4)
        p.locator('#pm-logo-style').select_option('engraved')
        p.locator('[data-shape=keytag]').click()
        expect(name).to_have_text(original['name']);expect(p.locator('#pm-lettering')).to_have_value('دار')
        expect(p.locator('#pm-logo-x')).to_have_value('22');expect(p.locator('#pm-logo-depth')).to_have_value('1.4')
        expect(p.locator('#pm-logo-style')).to_have_value('engraved')
        expect(p.locator('[data-print-maker]')).to_have_attribute('data-mesh-status','fits')
        current=p.locator('#model-canvas canvas').first
        before=current.screenshot();p.locator('#pm-logo-style').select_option('raised')
        expect(p.locator('#model-next')).to_be_enabled();assert before!=current.screenshot()
        hold(artwork('webp'));file.set_input_files(new)
        expect(name).to_have_text(new['name']);p.evaluate('window.resumeArtwork()')
        expect(p.locator('#model-next')).to_be_enabled()
        expect(name).to_have_text(new['name']);expect(p.locator('#pm-logo-x')).to_have_value('22')
        hold(artwork('svg'))
        p.locator('[data-shape=organiser]').click();p.evaluate('window.resumeArtwork()')
        expect(file).to_have_count(0);expect(p.locator('#model-next')).to_be_enabled()
        p.locator('#pm-undo').click();expect(name).to_have_text(new['name'])


def check_print_logos(browser,base,messages,language,headers,artifacts):
    check_editing_continuity(browser,base,language)
    cases=[('nameplate','en','svg','raised'),('keytag','ar','png','engraved'),
           ('nameplate','ar','jpg','engraved'),('keytag','en','webp','raised')]
    for case in cases:submit_sample(browser,base,messages,language,headers,artifacts,*case)

