"""Compare a real mixed-artwork basket with pre-upgrade enquiries and an already-issued sample quote."""
import argparse
import hashlib
import io
import json
import re
import runpy
import sqlite3
from contextlib import closing
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

from PIL import Image
from playwright.sync_api import expect, sync_playwright
from fresh_quote_checks import fixture_database
from print_logo_checks import artwork
from storefront_checks import money


def compare(browser,base,database,headers,messages,lang):
    assert urlsplit(base).hostname=='127.0.0.1'
    ctx=browser.new_context(reduced_motion='reduce')
    owner=browser.new_context(extra_http_headers=headers)
    p=ctx.new_page()
    ar=lang=='ar'
    rgb=artwork('png')
    flipped=io.BytesIO()
    with Image.open(io.BytesIO(rgb['buffer'])) as picture:
        picture.transpose(Image.Transpose.FLIP_LEFT_RIGHT).save(flipped,'PNG')
    pieces=[rgb,{**rgb,'name':'نسخة.png' if ar else 'renamed.png'},{**rgb,'buffer':flipped.getvalue()}]
    expected_prices=[35,30,0,30,35,30]
    try:
        for i,file in enumerate(pieces):
            p.goto(base+'/site/?lang='+lang+'#/shop/gift-keyring/customise',wait_until='domcontentloaded')
            p.locator('#message').fill('دكان' if ar else 'Dukaan')
            p.locator('#art').set_input_files(file)
            expect(p.locator('#art-status')).to_have_text(file['name'])
            p.locator('#gift-editor [type=submit]').click()
            expect(p.locator('.bag-line')).to_have_count(i+1)
            assert money(p.locator('[data-bag-total]').inner_text())==[65,95,160][i]
        checkout=p.locator('.bag-checkout')
        checkout.locator('[name=name]').fill('مقارنة' if ar else 'Sample buyer')
        checkout.locator('[name=email]').fill('original-'+uuid4().hex[:8]+'@example.invalid')
        with p.expect_response(lambda r:r.request.method=='POST' and r.url.endswith('/api/enquiries')) as result:
            checkout.locator('[type=submit]').click()
        assert result.value.status==201,result.value.text()
        eid=result.value.json()['id']
        read=lambda key:owner.request.get(base+'/api/admin?id='+key).json()
        current=read(eid)
        assert [r['price'] for r in current['serviceQuote']['items']]==expected_prices
        digests=[hashlib.sha256(x['buffer']).hexdigest() for x in pieces]
        assert [r['artworkDigest'] for r in current['serviceQuote']['brief']['scope']['lines']]==digests
        assert digests[0]==digests[1]!=digests[2]

        old=json.loads(current['enquiry']['design'])
        old['quoteScope'].pop('setupPricing')
        for row in old['quoteScope']['lines']:
            row.pop('artworkDigest')
        pending,issued=str(uuid4()),str(uuid4())
        with closing(sqlite3.connect(database,timeout=10)) as db,db:
            for key in (pending,issued):
                db.execute("""INSERT INTO enquiries (id,name,email,service,details,language,design,file_key,status,notes,created_at)
                    SELECT ?,name,?,service,details,language,?,file_key,'new','',created_at-86400000 FROM enquiries WHERE id=?""",
                    (key,'legacy-'+key+'@example.invalid',json.dumps(old,ensure_ascii=False),eid))
        new_offer=read(pending)
        assert not new_offer['quotes']
        assert [r['price'] for r in new_offer['serviceQuote']['items']]==expected_prices
        assert 'setupPricing' not in new_offer['serviceQuote']['brief']['scope']
        # Legacy offers charged QAR 35 for each separate setup, including the identical re-upload.
        rows=[{'description':r['labels'][lang],'quantity':r['quantity'],'price':30 if i%2 else 35}
              for i,r in enumerate(new_offer['serviceQuote']['items'])]
        response=owner.request.post(base+'/api/admin',data={'action':'quote','id':issued,'language':lang,'items':rows})
        assert response.status==201,response.text()
        qid=response.json()['id']
        response=owner.request.post(base+'/api/quote-send',data={'enquiryId':issued,'quoteId':qid})
        assert response.ok,response.text()
        token=re.search(r'/site/quote\.html#([a-f0-9]{64})',messages['quote/'+qid]['text']).group(1)
        stored_before=read(issued)
        assert [r['price'] for r in stored_before['serviceQuote']['items']]==expected_prices
        issued_rows=json.loads(stored_before['quotes'][0]['items'])
        assert sum(x['quantity']*x['price'] for x in issued_rows)==195
        for action in ('view','approve','view'):
            approval=ctx.request.post(base+'/api/quote-access',data={'token':token,'action':action})
            assert approval.status==200,approval.text()
            quote=approval.json()['quote']
            assert all(row['labels']['en'] and row['labels']['ar'] for row in quote['items'])
            assert sum(x['quantity']*x['price'] for x in quote['items'])==195
        after=read(issued)
        assert after['quotes'][0]['items']==stored_before['quotes'][0]['items']
        assert after['quotes'][0]['status']=='accepted' and quote['status']=='accepted'
        return {'language':lang,'basket_after_each_upload':[65,95,160],'new_enquiry_qar':160,
                'old_unquoted_enquiry_qar':160,'old_issued_customer_approval_qar':195,
                'originals':['original','same bytes, renamed','same filename, different image'],'historical_rows_unchanged':True}
    finally:
        owner.close()
        ctx.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--artifacts',type=Path)
    args=parser.parse_args()
    if args.artifacts:
        args.artifacts.mkdir(parents=True,exist_ok=True)
    flow=runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with flow['mailbox'](0) as (port,messages),flow['local_worker'](port,include_state=True) as (base,state),sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True)
        try:
            for locale in ('en','ar'):
                outcome=compare(browser,base,fixture_database(state),flow['HEADERS'],messages,locale)
                print(outcome,flush=True)
                if args.artifacts:
                    (args.artifacts/f'shopper-historical-{locale}.json').write_text(json.dumps(outcome,indent=2),encoding='utf-8')
        finally:
            browser.close()
