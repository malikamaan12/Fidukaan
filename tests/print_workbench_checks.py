"""Run print preparation, transfer and production tracking against isolated sample orders."""
from contextlib import closing
from datetime import date, timedelta
from pathlib import Path
from uuid import uuid4
import sqlite3
import struct

from playwright.sync_api import expect
from fresh_quote_checks import fixture_database
from service_quote_checks import verify_quote


def count_facets(data):
    count=struct.unpack_from('<I',data,80)[0]
    assert len(data)==84+count*50
    return count


def integer(text):
    return int(''.join(c for c in text if c.isdecimal()))


def run_order(browser,base,messages,language,headers,artifacts,state,locale):
    ar=locale=='ar'
    opt=dict(viewport={'width':390 if ar else 1320,'height':890},reduced_motion='reduce',locale='ar-QA' if ar else 'en-GB')
    with browser.new_context(**opt) as initial, browser.new_context(**opt) as customer, browser.new_context(**opt,extra_http_headers=headers) as owner:
        maker_url=base+'/site/#/service/3d-printing/model'
        p=initial.new_page();p.goto(maker_url);language(p,locale)
        if ar:
            source=Path(__file__).with_name('fixtures')/'tetrahedron.glb'
            p.locator('[data-pm-source=upload]').click()
            tall=b'v 0 0 0\nv 36 0 0\nv 0 108 0\nv 0 0 5\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\n'
            p.locator('#model-file').set_input_files({'name':'sideways.obj','mimeType':'text/plain','buffer':tall})
            expect(p.locator('[data-print-maker]')).to_have_attribute('data-ready','true')
            p.locator('[data-pm-tab=settings]').click();p.locator('#model-material').select_option('resin')
            p.locator('[data-pm-tab=plate]').click();expect(p.locator('#pm-base-advice')).to_contain_text('٩٠°')
            with p.expect_download() as rotated:p.locator('#pm-download').click()
            data=rotated.value.path().read_bytes();points=[struct.unpack_from('<fff',data,84+i*50+12+v*12) for i in range(count_facets(data)) for v in range(3)]
            assert [max(c)-min(c) for c in zip(*points)]==[108,36,5]
            p.locator('[data-pm-tab=settings]').click();p.locator('#model-material').select_option('pla')
            p.locator('[data-pm-tab=design]').click();p.locator('#model-file').set_input_files(source)
        else:
            p.locator('[data-shape=keytag]').click();p.locator('#pm-lettering').fill('Doha')
            p.locator('[data-pm-side=back]').click();p.locator('#pm-lettering').fill('دكان');p.locator('#pm-lettering').press('Tab')
            p.locator('[data-pm-tab=settings]').click();p.locator('#model-scale').fill('500')
        expect(p.locator('[data-print-maker]')).to_have_attribute('data-mesh-status','oversize')
        p.locator('[data-pm-tab=plate]').click();p.locator('#pm-fit-bed').click()
        expect(p.locator('[data-print-maker]')).to_have_attribute('data-mesh-status','fits')
        p.locator('#pm-target-length').fill('٨٠' if ar else '80');p.locator('#pm-set-length').click()
        expect(p.locator('#pm-size-result')).to_contain_text('النسب' if ar else 'Proportions')
        p.locator('[data-pm-base=x]').click();expect(p.locator('[data-pm-base=x]')).to_have_attribute('aria-pressed','true')
        p.locator('[data-pm-base=z]').click();p.locator('#model-plateGap').select_option('6')
        p.locator('#model-quantity').fill('٣٥' if ar else '35')
        expect(p.locator('#pm-plate-map')).to_be_visible()
        readings=p.locator('#pm-batch-readings dd')
        capacity=integer(readings.nth(1).inner_text()); plates=integer(readings.nth(2).inner_text())
        assert 1<capacity<35 and plates==(35+capacity-1)//capacity
        with p.expect_download() as single: p.locator('#pm-download').click()
        part_count=count_facets(single.value.path().read_bytes())
        exported={}
        for key,copies in [('first',capacity),('last',35-(plates-1)*capacity)]:
            p.locator('#pm-plate-select').select_option(key)
            with p.expect_download() as dl:p.locator('#pm-plate-download').click()
            data=dl.value.path().read_bytes();assert count_facets(data)==part_count*copies
            assert dl.value.suggested_filename==f'dukaan-build-{plates if key=="last" else 1}-mm.stl'
            exported[key]=data
        p.locator('#pm-plate-select').select_option('first')
        p.locator('[data-plate-view=orbit]').click();expect(p.locator('#pm-plate-orbit canvas').first).to_be_visible()
        orbit=p.locator('#pm-plate-orbit canvas').first;before=orbit.screenshot()
        p.locator('#pm-plate-orbit').press('ArrowRight');assert orbit.screenshot()!=before
        p.locator('[data-plate-view=map]').click()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if artifacts:p.locator('.pm-plate').screenshot(path=artifacts/f'build-plate-{locale}.png')
        p.locator('.pm-project summary').click()
        with p.expect_download() as saved:p.locator('#pm-project-save').click()
        file={'name':saved.value.suggested_filename,'mimeType':'application/octet-stream','buffer':saved.value.path().read_bytes()}
        assert file['name'].endswith('.dukaan3d')
        p=customer.new_page();p.goto(maker_url);language(p,locale);p.locator('.pm-project summary').click()
        p.locator('#pm-project-file').set_input_files(file)
        expect(p.locator('#pm-project-note')).to_contain_text('فُتح' if ar else 'opened')
        expect(p.locator('#model-quantity')).to_have_value('35')
        if ar:expect(p.locator('#pm-model-name')).to_have_text(source.name)
        else:expect(p.locator('#pm-lettering')).to_have_value('دكان')
        p.locator('#pm-project-file').set_input_files({'name':'bad.dukaan3d','mimeType':'application/octet-stream','buffer':b'not a project'})
        expect(p.locator('#pm-project-note')).to_contain_text('تعذّر' if ar else 'Could not')
        expect(p.locator('#model-next')).to_be_enabled()
        p.locator('#model-next').click();form=p.locator('#enquiry')
        email=f'builds-{locale}-{uuid4().hex[:7]}@example.invalid'
        form.locator('[name=name]').fill('طلب تجريبي' if ar else 'Sample print order');form.locator('[name=email]').fill(email)
        expect(form.locator('.tide-scope')).to_contain_text('توزيع القطع' if ar else 'Build plate layout')
        with p.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:form.locator('[type=submit]').click()
        assert sent.value.status==201,sent.value.text()
        enquiry=sent.value.json()['id'];record=owner.request.get(base+'/api/admin?id='+enquiry).json()
        brief=record['serviceQuote']['brief'];scope=brief['scope'];rates=[(i['quantity'],i['price']) for i in record['serviceQuote']['items']]
        assert scope['printPlan']['plateGap']==6 and scope['quantity']==35
        total=round(sum(q*r for q,r in rates),2);filename=scope['designFile'];original=owner.request.get(base+'/api/admin?file='+enquiry).body()
        if ar:assert original==source.read_bytes()
        team,review,quote_id,link=verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,brief,rates,total,filename,original)
        team.reload();team.locator('[data-enquiry="'+enquiry+'"]').click();expect(team.locator('#pj-detail [data-print-stage]')).to_have_attribute('data-print-stage','queued')
        team.locator('[data-admin-model] summary').first.click();team.locator('[data-proof-toggle]').click()
        team.locator('[data-proof-plate]').select_option('last')
        with team.expect_download() as plate:team.locator('[data-proof-stl]').click()
        assert plate.value.path().read_bytes()==exported['last']
        tracker=customer.new_page();tracking_url=review.locator('#print-tracking-link').get_attribute('href')
        tracker.goto(base+'/site/'+tracking_url);track=tracker.locator('[data-print-stage]')
        expect(track).to_have_attribute('data-print-stage','queued');expect(tracker.locator('html')).to_have_attribute('lang',locale)
        ready=(date.today()+timedelta(days=10)).isoformat()
        payload={'action':'print-job','id':enquiry,'quoteId':quote_id,'stage':'complete','revision':0,'readyDate':ready}
        assert owner.request.post(base+'/api/admin',data=payload).status==409
        assert customer.request.post(base+'/api/admin',data=payload).status==403
        updates=team.locator('#pj-detail .pj-edit')
        for i,stage in enumerate(['printing','finishing','ready','complete']):
            updates.locator('select').select_option(stage);updates.locator('[type=date]').fill(ready)
            with team.expect_response(lambda r:r.url==base+'/api/admin' and r.request.method=='POST' and r.status not in (502,503),timeout=10000) as changed:updates.locator('button').click()
            assert changed.value.ok,(changed.value.status,changed.value.text(),changed.value.request.post_data)
            expect(team.locator('#pj-detail [data-print-stage]')).to_have_attribute('data-print-stage',stage)
            tracker.locator('#tracking-refresh').click();expect(track).to_have_attribute('data-print-stage',stage)
            if i==0:
                stale={**payload,'stage':'finishing','revision':0}
                assert owner.request.post(base+'/api/admin',data=stale).status==409
                repeat={**payload,'stage':'printing','revision':0}
                result=owner.request.post(base+'/api/admin',data=repeat)
                assert result.status==200 and result.json()['job']['revision']==1
            if i==2 and artifacts:
                tracker.screenshot(path=artifacts/f'production-tracking-{locale}.png')
                team.locator('#pj-detail').screenshot(path=artifacts/f'studio-print-job-{locale}.png')
        language(tracker,'en' if ar else 'ar');expect(track).to_have_attribute('data-print-stage','complete')
        language(tracker,locale)
        ref,key=tracking_url.split('#')[1].split('/')
        public=customer.request.post(base+'/api/print-tracking',data={'reference':ref,'key':key}).json()
        assert set(public)=={'reference','language','job'} and public['job']['readyDate']==ready
        assert set(public['job'])=={'stage','readyDate','updatedAt'}
        assert customer.request.post(base+'/api/print-tracking',data={'reference':ref,'key':'0'*64}).status==404
        with closing(sqlite3.connect(fixture_database(state),timeout=10)) as db,db:
            assert db.execute("UPDATE quote_deliveries SET expires_at=1 WHERE quote_id=? AND status='accepted'",(ref,)).rowcount==1
        assert customer.request.post(base+'/api/quote-access',data={'token':link.split('#')[1],'action':'view'}).status==410
        tracker.reload();expect(track).to_have_attribute('data-print-stage','complete')
        team.locator('#back-admin').click();team.locator('.pj-queue summary').click();team.locator('#pj-filter').select_option('complete')
        team.locator('[data-print-enquiry="'+enquiry+'"]').click();expect(team.locator('#pj-detail [data-print-stage]')).to_have_attribute('data-print-stage','complete')
        print(f'{locale} | {capacity} per plate, {plates} builds, project reopened, sample QAR {total:.2f}, tracking through completion',flush=True)


def check_print_workbench(browser,base,messages,language,headers,artifacts,state):
    for locale in ['en','ar']:run_order(browser,base,messages,language,headers,artifacts,state,locale)
