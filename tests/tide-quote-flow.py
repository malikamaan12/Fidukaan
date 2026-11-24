"""Run after npm run build with Python Playwright and Chrome. All mail and data stay on loopback."""
import argparse
from collections import Counter
from hashlib import sha256
from contextlib import contextmanager, nullcontext
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import signal
import shutil
import socket
import subprocess
import tempfile
from threading import Lock, Thread
import time
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen
from uuid import uuid4

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OWNER = 'tide-owner@example.invalid'
FIXTURE_KEY = 'tide-local-fixture'
REMINDER_RUN_KEY = sha256(b'dukaan-local-reminder-test').hexdigest()
WRANGLER = ['node', '--import', './scripts/sites-env.mjs', './node_modules/wrangler/bin/wrangler.js']
HEADERS = {'oai-authenticated-user-id':'local-tide-owner', 'oai-authenticated-user-email':OWNER}


@contextmanager
def mailbox(port):
    class Inbox(dict):
        def __init__(self):
            super().__init__()
            self.attempts=Counter()
            self.lookups=Counter()
            self.deliveries=Counter()
            self.first_payload={}
            self.rejected=set()
            self.on_reminder=None
            self.outcome=None
            self.receipt=None
            self.lock=Lock()
    messages = Inbox()
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        def handle(self):
            try:
                super().handle()
            except (ConnectionResetError, BrokenPipeError):
                pass  # The local Worker can close an idle keep-alive connection during teardown.
        def log_message(self, *args):
            pass
        def reply(self,body,status=200):
            result=json.dumps(body).encode()
            self.send_response(status)
            self.send_header('Content-Type','application/json')
            self.send_header('Content-Length',str(len(result)))
            self.end_headers()
            self.wfile.write(result)
        def do_GET(self):
            url=urlsplit(self.path)
            key=parse_qs(url.query).get('idempotency_key',[''])[0]
            if url.path!='/test-mail' or self.headers.get('Authorization')!='Bearer '+FIXTURE_KEY or self.headers.get('Idempotency-Key')!=key:
                return self.send_error(403)
            with messages.lock:
                messages.lookups[key]+=1
                accepted=key in messages
                rejected=key in messages.rejected
            if messages.receipt:
                custom=messages.receipt(key)
                if custom is not None: return self.reply(custom)
            if accepted: return self.reply(dict(status='accepted',message_id='fixture-'+key,idempotency_key=key))
            if rejected: return self.reply(dict(status='not_accepted',idempotency_key=key))
            self.reply(dict(status='unknown',idempotency_key=key),404)
        def do_POST(self):
            if self.path != '/test-mail' or self.headers.get('Authorization') != 'Bearer '+FIXTURE_KEY:
                self.send_error(403)
                return
            data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            if not data['to'].endswith('@example.invalid') or self.headers['Idempotency-Key'] != data['idempotency_key']:
                self.send_error(400)
                return
            key=data['idempotency_key']
            with messages.lock:
                messages.attempts[key]+=1
                attempt=messages.attempts[key]
                original=messages.first_payload.setdefault(key,data)
            if original!=data: return self.reply(dict(status='payload_conflict'),409)
            if key.startswith('quote-reminder/') and messages.on_reminder:
                if not messages.on_reminder(key):
                    self.send_error(502)
                    return
            outcome=messages.outcome(key,attempt) if key.startswith('quote-reminder/') and messages.outcome else 'ok'
            with messages.lock:
                if key in messages:
                    return self.reply(dict(status='accepted',message_id='fixture-'+key,idempotency_key=key))
                if outcome in ('reject','reject_receipt_lost'):
                    messages.rejected.add(key)
                    if outcome=='reject_receipt_lost': return self.reply(dict(status='unknown'),502)
                    return self.reply(dict(status='not_accepted',idempotency_key=key),422)
                messages.rejected.discard(key)
                messages[key]=data
                messages.deliveries[(data['to'],'reminder' if key.startswith('quote-reminder/') else 'quote')]+=1
            if outcome=='accept_receipt_lost': return self.reply(dict(status='unknown'),502)
            self.reply(dict(status='accepted',message_id='fixture-'+key,idempotency_key=key))
    with ThreadingHTTPServer(('127.0.0.1',port),Handler) as server:
        thread=Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            yield server.server_port,messages
        finally:
            server.shutdown()
            thread.join()


@contextmanager
def local_worker(gateway_port,*,include_state=False):
    with tempfile.TemporaryDirectory(prefix='dukaan-tide-') as temp:
        folder=Path(temp)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            port=sock.getsockname()[1]
        base=f'http://127.0.0.1:{port}'
        # Use a private build and registry so other previews cannot restart this worker mid-retry.
        shutil.copytree(ROOT/'dist',folder/'dist')
        config=folder/'dist/server/wrangler.json'
        db=json.loads(config.read_text())['d1_databases'][0]
        migration_config=folder/'migrations.json'
        migration_config.write_text(json.dumps({'name':'dukaan-tide-test','compatibility_date':'2026-05-15',
            'd1_databases':[{**db,'migrations_dir':str(ROOT/'drizzle')}]}))
        state=['--local','--persist-to',str(folder/'state')]
        local_env={**os.environ,'WRANGLER_SEND_METRICS':'false','CI':'true','SITES_RUNTIME_ROOT':str(folder/'runtime'),
                   'WRANGLER_REGISTRY_PATH':str(folder/'runtime/dev-registry'),'MINIFLARE_REGISTRY_PATH':str(folder/'runtime/registry')}
        subprocess.run([*WRANGLER,'d1','migrations','apply','DB','--config',str(migration_config),*state],cwd=ROOT,check=True,stdout=subprocess.DEVNULL,env=local_env)
        variables={'ADMIN_EMAIL':OWNER,'QUOTE_DELIVERY_ENABLED':'true','QUOTE_CUSTOMER_ACCESS_READY':'true',
            'QUOTE_DELIVERY_TEST_MODE':'true','QUOTE_EMAIL_GATEWAY_URL':f'http://127.0.0.1:{gateway_port}/test-mail',
            'QUOTE_REMINDER_RUN_KEY':REMINDER_RUN_KEY,'QUOTE_EMAIL_GATEWAY_KEY':FIXTURE_KEY,'QUOTE_FROM_EMAIL':'studio@example.invalid','QUOTE_CUSTOMER_BASE_URL':base}
        args=[a for key,value in variables.items() for a in ('--var',f'{key}:{value}')]
        with (folder/'preview.log').open('w') as log:
            process=subprocess.Popen([*WRANGLER,'dev','--config',str(config),*state,'--ip','127.0.0.1','--port',str(port),'--inspector-port','0',*args],
                cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,env=local_env,start_new_session=os.name!='nt')
            try:
                for _ in range(120):
                    if process.poll() is not None: raise RuntimeError('Local Worker exited before startup')
                    try:
                        with urlopen(base+'/site/',timeout=.5) as response:
                            if response.status==200: break
                    except OSError: pass
                    time.sleep(.25)
                else: raise RuntimeError('Local Worker did not become ready')
                yield (base,folder/'state') if include_state else base
            finally:
                if process.poll() is None:
                    if os.name=='nt':
                        subprocess.run(['taskkill','/PID',str(process.pid),'/T','/F'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                    else:
                        os.killpg(process.pid,signal.SIGTERM)
                process.wait(timeout=20)


def language(page,locale):
    if page.locator('html').get_attribute('lang')!=locale:
        page.locator('#language').click()
    expect(page.locator('html')).to_have_attribute('dir','rtl' if locale=='ar' else 'ltr')


def check_intake(browser,base):
    context=browser.new_context()
    try:
        target=(date.today()+timedelta(days=60)).isoformat()
        selection={'kind':'portfolio','serviceCode':'websites','referenceCode':'tide-objects','productCount':12,
                   'catalogueLanguages':'both','targetLaunchDate':target}
        fields={'service':'websites','name':'Intake fixture','email':'intake@example.invalid','language':'en','details':''}
        for field,value in [('productCount',0),('productCount','1.5'),('catalogueLanguages','fr'),('targetLaunchDate','2020-01-01')]:
            bad=context.request.post(base+'/api/enquiries',multipart={**fields,'design':json.dumps({**selection,field:value})})
            assert bad.status==400 and bad.json()['field']==field
        # Courtyard House uses page and booking scope rather than the catalogue's product fields.
        other={'kind':'portfolio','serviceCode':'websites','referenceCode':'courtyard-house','reference':'Courtyard House'}
        missing=context.request.post(base+'/api/enquiries',multipart={**fields,'details':'A guesthouse website','design':json.dumps(other)})
        assert missing.status==400 and missing.json()['field']=='pageCount'
        scope={'pageCount':4,'siteLanguages':'en','bookingNeeds':'none','launchDate':target}
        saved=context.request.post(base+'/api/enquiries',multipart={**fields,'design':json.dumps({**other,'quoteScope':scope})})
        assert saved.status==201
        record=context.request.get(base+'/api/admin?id='+saved.json()['id'],headers=HEADERS).json()
        assert record['catalogueQuote'] is None and record['serviceQuote']['brief']=={'service':'websites','project':'courtyard-house','scope':scope}
    finally:
        context.close()


def check_flow(browser,base,messages,locale,artifacts):
    arabic=locale=='ar'
    other='en' if arabic else 'ar'
    count=8 if arabic else 12
    choice='ar' if arabic else 'both'
    total=1700 if arabic else 1980
    target=(date.today()+timedelta(days=60)).isoformat()
    valid=(date.today()+timedelta(days=10)).isoformat()
    email=f'tide-{locale}-{uuid4().hex[:7]}@example.invalid'
    options={'viewport':{'width':390 if arabic else 1360,'height':870},'locale':'ar-QA' if arabic else 'en-GB','reduced_motion':'reduce'}
    creator=browser.new_context(**options)
    owner=browser.new_context(**options,extra_http_headers=HEADERS)
    customer=browser.new_context(**options)
    for context in (creator,owner,customer):
        context.set_default_timeout(9000)
    # Keep this local fixture identity on the loopback preview.
    owner.route(re.compile(r'^https?://(?!127\.0\.0\.1:)'),lambda route:route.abort())
    try:
        public=creator.new_page()
        public.goto(base+'/site/#/portfolio/websites/tide-objects')
        language(public,locale)
        public.locator('.pf-case-opening .pf-button').click()
        form=public.locator('#enquiry')
        count_input=form.locator('[name=productCount]')
        count_input.fill('1.2')
        assert not count_input.evaluate('e=>e.checkValidity()')
        count_input.fill('٨' if arabic else '۱۲')
        form.locator('[name=catalogueLanguages]').select_option(choice)
        form.locator('[name=targetLaunchDate]').fill('2020-01-01')
        assert not form.locator('[name=targetLaunchDate]').evaluate('e=>e.checkValidity()')
        form.locator('[name=targetLaunchDate]').fill(target)
        form.locator('[name=name]').fill('عميل تجريبي' if arabic else 'Sample catalogue studio')
        form.locator('[name=email]').fill(email)
        form.locator('#attachment').set_input_files({'name':'catalogue.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4 local sample'})
        language(public,other)
        public.locator('#draft-summary a').click()
        public.locator('.pf-case-opening .pf-button').click()
        language(public,locale)
        expect(count_input).to_have_value('٨' if arabic else '۱۲')
        expect(form.locator('[name=catalogueLanguages]')).to_have_value(choice)
        expect(form.locator('[name=targetLaunchDate]')).to_have_value(target)
        assert form.locator('#attachment').evaluate("e=>e.files[0].name")=='catalogue.pdf'
        form.locator('[name=service]').select_option('seo')
        assert not form.locator('[data-tide-fields]').is_visible()
        expect(form.locator('[name=seoFocus]')).to_be_visible()
        assert not form.locator('[name=details]').evaluate('e=>e.required')
        form.locator('[name=service]').select_option('websites')
        assert form.evaluate('e=>e.checkValidity()')
        assert public.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if artifacts: public.screenshot(path=artifacts/f'{locale}-catalogue-form.jpg')
        with public.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:
            form.locator('[type=submit]').click()
        assert sent.value.status==201,sent.value.text()
        enquiry=sent.value.json()['id']
        print(f'{locale}: catalogue enquiry saved, opening the owner workspace.',flush=True)
        assert not any(m['to']==email for m in messages.values())
        team=owner.new_page()
        team.goto(base+'/site/#/admin')
        language(team,locale)
        team.locator('[data-enquiry="'+enquiry+'"]').click()
        scope=team.locator('.tide-scope')
        expect(scope.locator('dd')).to_have_count(3)
        assert scope.locator('dd').first.inner_text()==('٨' if arabic else '12')
        draft=team.locator('#quote-form')
        rows=draft.locator('.quote-row')
        expected_rows=2 if arabic else 3
        expect(rows).to_have_count(expected_rows)
        assert rows.locator('.price').evaluate_all('(els)=>els.map(e=>+e.value)')==([1500,25] if arabic else [1500,25,15])
        assert rows.locator('.qty').evaluate_all('(els)=>els.map(e=>+e.value)')==([1,count] if arabic else [1,count,count])
        expect(draft.locator('#quote-total')).to_have_text(f'{total:.2f} QAR')
        doclang=draft.locator('[name=language]')
        expect(doclang).to_have_value(locale)
        original=rows.nth(1).locator('.desc').input_value()
        design=rows.first.locator('.desc').input_value()
        rows.nth(1).locator('.desc').fill('Owner-edited sample')
        rows.nth(1).locator('.price').fill('29.50')
        doclang.select_option(other)
        assert rows.first.locator('.desc').input_value()!=design
        expect(rows.nth(1).locator('.desc')).to_have_value('Owner-edited sample')
        expect(rows.nth(1).locator('.price')).to_have_value('29.50')
        doclang.select_option(locale)
        rows.nth(1).locator('.desc').fill(original)
        rows.nth(1).locator('.price').fill('25')
        draft.locator('[name=validUntil]').fill(valid)
        print(f'{locale}: quote items, prices and language edits verified.',flush=True)
        draft.locator('button.pill').click()
        saved=team.locator('#quote-history [data-print]')
        expect(saved).to_have_count(1)
        quote_id=saved.get_attribute('data-print')
        print(f'{locale}: sample draft saved, checking the owner preview and delivery.',flush=True)
        card=team.locator('.quote-history-card').filter(has=team.locator('[data-print="'+quote_id+'"]'))
        card.locator('[data-print]').click()
        expect(team.locator('.quote-print-preview .tide-scope dd')).to_have_count(3)
        team.locator('[data-close]').click()
        print(f'{locale}: print preview verified.',flush=True)
        card.get_by_role('button',name='مراجعة وإرسال' if arabic else 'Review & send').click()
        card.locator('.delivery-confirm .pill').click()
        expect(card.locator('.delivery-status')).to_contain_text('قبلت خدمة البريد' if arabic else 'Accepted by the email gateway')
        print(f'{locale}: local mailbox received the approval link.',flush=True)
        message=messages['quote/'+quote_id]
        assert message['to']==email and ('عرض السعر' if arabic else 'Your quote') in message['subject']
        link=re.search(re.escape(base)+r'/site/quote\.html#[a-f0-9]{64}',message['text']).group()
        review=customer.new_page()
        review.goto(link)
        expect(review.locator('#approve')).to_be_visible()
        expect(review.locator('html')).to_have_attribute('lang',locale)
        expect(review.locator('.tide-scope dd')).to_have_count(3)
        expect(review.locator('.tide-scope dd').nth(1)).to_have_text('العربية' if arabic else 'English and Arabic')
        assert review.locator('tbody tr').count()==expected_rows
        assert review.locator('tbody tr').first.locator('td').first.inner_text()==design
        assert review.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        review.locator('#approve').click()
        language(review,other)
        expect(review.locator('#confirm-action')).to_be_visible()
        assert review.locator('tbody tr').first.locator('td').first.inner_text()!=design
        language(review,locale)
        review.locator('#cancel-action').click()
        assert review.locator('#confirm-action').count()==0
        review.locator('#approve').click()
        with review.expect_response(lambda r:r.url==base+'/api/quote-access' and r.request.method=='POST') as approved:
            review.locator('#confirm-action').click()
        q=approved.value.json()['quote']
        assert q['status']=='accepted' and q['currency']=='QAR' and q['validUntil']==valid
        assert q['catalogue']=={'productCount':count,'catalogueLanguages':choice,'targetLaunchDate':target}
        assert sum(item['quantity']*item['price'] for item in q['items'])==total
        assert 'email' not in q and 'design' not in q and 'file_key' not in q
        expected='تم تسجيل موافقتك. شكراً لك.' if arabic else 'Your approval has been recorded. Thank you.'
        expect(review.locator('.notice')).to_have_text(expected)
        review.reload()
        expect(review.locator('.notice')).to_have_text(expected)
        if artifacts: review.screenshot(path=artifacts/f'{locale}-approved.jpg',full_page=True)
        again=customer.request.post(base+'/api/quote-access',data={'token':link.split('#')[1],'action':'approve'})
        assert again.status==409
        record=owner.request.get(base+'/api/admin?id='+enquiry,headers=HEADERS).json()
        design_record=json.loads(record['enquiry']['design'])
        assert design_record['referenceCode']=='tide-objects' and record['enquiry']['file_name']=='catalogue.pdf'
        assert record['enquiry']['status']=='accepted'
        quote=next(q for q in record['quotes'] if q['id']==quote_id)
        assert quote['status']==quote['delivery_status']=='accepted' and quote['responded_at']
        if not arabic:
            card.locator('[data-revise]').click()
            rows.nth(1).locator('.price').fill('28.50')
            rows.nth(1).locator('.desc').fill('Owner-edited product entry')
            draft.locator('button.pill').click()
            expect(team.locator('#quote-history [data-print]')).to_have_count(2)
            history=owner.request.get(base+'/api/admin?id='+enquiry,headers=HEADERS).json()['quotes']
            revision=next(q for q in history if q['revision_of']==quote_id)
            assert revision['status']=='draft' and json.loads(revision['items'])[1]['price']==28.5
            assert json.loads(revision['items'])[1]['description']=='Owner-edited product entry'
            original=next(q for q in history if q['id']==quote_id)
            assert original['status']=='accepted' and json.loads(original['items'])[1]['price']==25
        print(f'{locale}: {count} products, {choice}, QAR {total:.2f}, confirmed by the customer and recorded for the owner.',flush=True)
    finally:
        for context in (creator,owner,customer): context.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--existing-preview',action='store_true',help='Use the matching local fixture Worker on port 8798 and mailbox on 8800.')
    parser.add_argument('--artifacts',type=Path,help='Optional directory for test screenshots.')
    parser.add_argument('--digital-services',action='store_true',help='Also exercise each digital service in English and Arabic.')
    parser.add_argument('--website-services',action='store_true',help='Exercise general website and Courtyard House quotes in English and Arabic.')
    parser.add_argument('--quote-revisions',action='store_true',help='Exercise customer change requests, revised deliveries and approvals for every service.')
    parser.add_argument('--keytag-pdf',action='store_true',help='Render and scan real-size English and Arabic key-tag PDFs.')
    parser.add_argument('--keytag-qr',action='store_true',help='Verify both QR scans from the printable tag through bilingual customer approval.')
    parser.add_argument('--keytag-sides',action='store_true',help='Test two-sided key tag editing, 3D flip and quote approvals.')
    parser.add_argument('--print-logos',action='store_true',help='Test logo placement, printable relief and bilingual quote approval.')
    parser.add_argument('--print-workbench',action='store_true',help='Test portable projects, batch models and approved print production tracking.')
    parser.add_argument('--print-builder',action='store_true',help='Test model creation, imports, STL export and print quote approvals.')
    parser.add_argument('--production-services',action='store_true',help='Exercise all four production worlds, including both gift designers.')
    parser.add_argument('--fresh-quotes',action='store_true',help='Test declines, expiry and fresh approvals for every service in both languages.')
    parser.add_argument('--quote-reminders',action='store_true',help='Verify the expiry reminder inbox and exclusions across all services in both languages.')
    parser.add_argument('--uv-workspace',action='store_true',help='Verify layered UV prints, editable projects, physical proofs and quote approval.')
    parser.add_argument('--storefront',action='store_true',help='Personalise all 19 items and approve a whole-bag quote in English and Arabic.')
    parser.add_argument('--uv-shop',action='store_true',help='Verify bilingual UV artwork and mixed-product shop quote approvals.')
    parser.add_argument('--reminder-tracking',action='store_true',help='Verify bilingual dashboard tracking and duplicate-safe retries with a disposable inbox.')
    args=parser.parse_args()
    isolated=args.print_workbench or args.fresh_quotes or args.quote_reminders or args.reminder_tracking
    if isolated and args.existing_preview:
        parser.error('These checks age sample deliveries in an isolated temporary database.')
    if args.artifacts: args.artifacts.mkdir(parents=True,exist_ok=True)
    with mailbox(8800 if args.existing_preview else 0) as (port,messages):
        preview=nullcontext('http://127.0.0.1:8798') if args.existing_preview else local_worker(port,include_state=isolated)
        with preview as instance, sync_playwright() as pw:
            base,state=instance if isolated else (instance,None)
            browser=pw.chromium.launch(channel='chrome',headless=True)
            try:
                check_intake(browser,base)
                for locale in ('en','ar'): check_flow(browser,base,messages,locale,args.artifacts)
                if args.reminder_tracking:
                    from reminder_tracking_checks import check_tracking
                    if args.quote_reminders:
                        with mailbox(0) as (tracking_port,tracking_mail), local_worker(tracking_port,include_state=True) as tracking_instance:
                            check_tracking(browser,tracking_instance[0],tracking_mail,language,HEADERS,REMINDER_RUN_KEY,args.artifacts,tracking_instance[1])
                    else:
                        check_tracking(browser,base,messages,language,HEADERS,REMINDER_RUN_KEY,args.artifacts,state)
                if args.quote_reminders:
                    from quote_reminder_checks import check_quote_reminders
                    check_quote_reminders(browser,base,messages,language,HEADERS,REMINDER_RUN_KEY,args.artifacts,state)
                if args.fresh_quotes:
                    from fresh_quote_checks import check_fresh_quotes
                    check_fresh_quotes(browser,base,messages,language,HEADERS,args.artifacts,state)
                if args.quote_revisions:
                    from quote_revision_checks import check_quote_revisions
                    check_quote_revisions(browser,base,messages,language,HEADERS,args.artifacts)
                if args.website_services:
                    from website_quote_checks import check_website_services
                    check_website_services(browser,base,messages,language,HEADERS,args.artifacts)
                if args.digital_services:
                    from service_quote_checks import check_digital_services
                    check_digital_services(browser,base,messages,language,HEADERS,args.artifacts)
                if args.print_workbench:
                    from print_workbench_checks import check_print_workbench
                    check_print_workbench(browser,base,messages,language,HEADERS,args.artifacts,state)
                if args.keytag_pdf:
                    from keytag_paper_checks import check_keytag_paper
                    check_keytag_paper(browser,base,language,args.artifacts)
                if args.keytag_qr:
                    from keytag_qr_checks import check_keytag_qr
                    check_keytag_qr(browser,base,messages,language,HEADERS,args.artifacts)
                if args.keytag_sides:
                    from keytag_side_checks import check_keytag_sides
                    check_keytag_sides(browser,base,messages,language,HEADERS,args.artifacts)
                if args.print_logos:
                    from print_logo_checks import check_print_logos
                    check_print_logos(browser,base,messages,language,HEADERS,args.artifacts)
                if args.print_builder:
                    from print_builder_checks import check_print_builder
                    check_print_builder(browser,base,messages,language,HEADERS,args.artifacts)
                if args.storefront:
                    from storefront_checks import check_storefront
                    check_storefront(browser,base,messages,language,HEADERS,args.artifacts)
                if args.uv_workspace:
                    from uv_workspace_checks import check_uv_workspace
                    check_uv_workspace(browser,base,messages,language,HEADERS,args.artifacts)
                if args.uv_shop:
                    from uv_shop_checks import check_uv_shop
                    check_uv_shop(browser,base,messages,language,HEADERS,args.artifacts)
                if args.production_services:
                    from production_quote_checks import check_production_services
                    check_production_services(browser,base,messages,language,HEADERS,args.artifacts)
            finally: browser.close()
