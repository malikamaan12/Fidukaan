"""Verify Dukaan's product storefront, retired digital routes and existing customer quotes."""
import json
from uuid import uuid4
from playwright.sync_api import expect
from enquiry_fixtures import DIGITAL_SERVICES, fixture_enquiry

STUDIOS=['gifts','decor','uv-printing','3d-printing']
COLLECTIONS=['gifts','jewellery','decor','uv','print']

def check_product_site(browser,base,language,artifacts):
    for locale,width in [('en',1440),('ar',390)]:
        ar=locale=='ar'
        context=browser.new_context(viewport={'width':width,'height':860},reduced_motion='reduce')
        page=context.new_page();page.set_default_timeout(9000)
        errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
        shop=base+'/site/#/shop'
        try:
            page.goto(base+'/site/#/');language(page,locale)
            home=page.locator('.maker-opening')
            expect(home.locator('h1')).to_contain_text('صمّم هديتك' if ar else 'Design your')
            assert home.locator('.maker-collections a').evaluate_all('links=>links.map(a=>a.hash.split("/").pop())')==COLLECTIONS
            assert page.locator('[data-world]').evaluate_all('links=>links.map(a=>a.dataset.world)')==STUDIOS
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            page.wait_for_function("document.querySelector('.maker-image img').naturalWidth>0")
            if artifacts:page.screenshot(path=artifacts/('home-'+locale+'.jpg'),quality=85)
            home.locator('.studio-menu summary').click();expect(home.locator('.studio-menu a[href="#/shop"]')).to_be_visible()
            home.locator('.studio-menu summary').click()
            paths=home.locator('.maker-pin').evaluate_all('pins=>pins.map(p=>p.hash)')
            for index,path in enumerate(paths):
                home.locator('.maker-pin').nth(index).click()
                expect(page).to_have_url(base+'/site/'+path)
                expect(page.locator('#uv-add,#model-next,#gift-next,#necklace-editor,.shop-grid,[data-box-workspace]').first).to_be_visible(timeout=15000)
                page.goto(base+'/site/#/')
            for studio in STUDIOS:
                page.goto(base+'/site/#/service/'+studio)
                expect(page.locator('h1').first).to_be_visible()
                for href in page.locator('a[href^="#/service/"]').evaluate_all('links=>links.map(a=>a.hash)'):
                    assert href.split('/')[2] in STUDIOS,href
                if studio in ['decor','3d-printing']:
                    expect(page.locator('.product-example-grid a')).to_have_count(3)
            for route in ['portfolio','portfolio/websites/courtyard-house','portfolio/video/first-light','contact/websites/tide-objects']+[p+'/'+s for s in DIGITAL_SERVICES for p in ('service','contact')]:
                page.goto(base+'/site/#/'+route);expect(page).to_have_url(shop)
                expect(page.locator('.shop-card')).to_have_count(19)
            page.goto(base+'/site/#/contact')
            choices=page.locator('#enquiry [name=service]')
            assert choices.locator('option').evaluate_all('o=>o.map(x=>x.value)')==STUDIOS
            for studio in STUDIOS:
                choices.select_option(studio)
                expect(page.locator('[data-quote-world]')).to_have_attribute('data-quote-world',studio)
            page.set_viewport_size({'width':320,'height':740})
            for path in ('contact','shop','service/decor',''):
                page.goto(base+'/site/#/'+path);expect(page.locator('#language')).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(locale,path)
            wrong=[link for link in page.locator('a[href^="#/"]').evaluate_all('links=>links.map(a=>a.hash)') if '/portfolio' in link]
            assert not wrong and not errors,(wrong,errors)
            for retired in DIGITAL_SERVICES:
                data=dict(name='Sample',email='archived@example.invalid',language=locale,service=retired,details='Example')
                response=context.request.post(base+'/api/enquiries',multipart=data)
                assert response.status==410 and ('دكان' if ar else 'Dukaan') in response.json()['error']
            print(locale+' | five collections and photo links, four product studios, digital redirects and retired enquiry intake verified.',flush=True)
        finally:context.close()

def check_historical_quotes(browser,base,messages,language,headers,database,digital,websites):
    from quote_revision_checks import samples,save_draft,send_quote,respond,check_total
    for locale in ['en','ar']:
        owner=browser.new_context(extra_http_headers=headers,reduced_motion='reduce')
        customer=browser.new_context(reduced_motion='reduce')
        try:
            team=owner.new_page();review=customer.new_page()
            for label,service,design,rates,total in samples(locale):
                if service not in DIGITAL_SERVICES or not (websites if service=='websites' else digital):continue
                email='historical-'+uuid4().hex[:8]+'@example.invalid'
                fields=dict(service=service,language=locale,details='Saved sample brief',design=json.dumps(design),email=email,name='Sample customer')
                enquiry=fixture_enquiry(owner.request,base,fields,database)
                team.goto(base+'/site/#/admin');team.reload();language(team,locale)
                select=team.locator('#admin-service');expect(select.locator('option[value="'+service+'"]')).to_have_count(1)
                select.select_option(service);team.locator('[data-enquiry="'+enquiry+'"]').click()
                expect(team.locator('#quote-total')).to_have_text(f'{total:.2f} QAR')
                quote=save_draft(team);link=send_quote(team,base,messages,quote,email,locale)
                review.goto(link);expect(review.locator('html')).to_have_attribute('lang',locale)
                check_total(review,locale,total)
                expect(review.locator('.tide-scope dd').first).to_be_visible()
                review.locator('#approve').click();approved=respond(review,base)
                assert approved['status']=='accepted'
                print(f'{locale} | existing {label} customer quote approved at QAR {total:,.2f}.',flush=True)
        finally:
            owner.close();customer.close()
