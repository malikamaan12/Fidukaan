"""Run after npm run build with Python Playwright and Chrome. All mail and data stay on loopback."""
import argparse
from collections import Counter
from hashlib import sha256
from contextlib import contextmanager, nullcontext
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
            self.delivered_keys=Counter()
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
            outcome=messages.outcome(key,attempt) if key.startswith(('quote/','quote-reminder/','payout/','chain-stock/')) and messages.outcome else 'ok'
            with messages.lock:
                if key in messages:
                    return self.reply(dict(status='accepted',message_id='fixture-'+key,idempotency_key=key))
                if outcome in ('reject','reject_receipt_lost'):
                    messages.rejected.add(key)
                    if outcome=='reject_receipt_lost': return self.reply(dict(status='unknown'),502)
                    return self.reply(dict(status='not_accepted',idempotency_key=key),422)
                messages.rejected.discard(key)
                messages[key]=data
                kind=key.split('/',1)[0]
                if kind=='quote-reminder': kind='reminder'
                messages.deliveries[(data['to'],kind)]+=1
                messages.delivered_keys[key]+=1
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
def local_worker(gateway_port,*,include_state=False,mail_enabled=True,customer_access_ready=True,restore_state=None,before_upgrade=None):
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
        if restore_state is not None:
            shutil.copytree(restore_state,folder/'state')
        state=['--local','--persist-to',str(folder/'state')]
        local_env={**os.environ,'WRANGLER_SEND_METRICS':'false','CI':'true','SITES_RUNTIME_ROOT':str(folder/'runtime'),
                   'WRANGLER_REGISTRY_PATH':str(folder/'runtime/dev-registry'),'MINIFLARE_REGISTRY_PATH':str(folder/'runtime/registry')}
        def migrate(directory):
            migration_config.write_text(json.dumps({'name':'dukaan-tide-test','compatibility_date':'2026-05-15',
                'd1_databases':[{**db,'migrations_dir':str(directory)}]}))
            subprocess.run([*WRANGLER,'d1','migrations','apply','DB','--config',str(migration_config),*state],cwd=ROOT,check=True,stdout=subprocess.DEVNULL,env=local_env)
        if before_upgrade:
            version,seed=before_upgrade
            previous=folder/'previous-schema'
            previous.mkdir()
            for migration in (ROOT/'drizzle').glob('*.sql'):
                if int(migration.name.split('_',1)[0])<version:
                    shutil.copy2(migration,previous/migration.name)
            migrate(previous)
            seed(folder/'state')
        migrate(ROOT/'drizzle')
        variables={'ADMIN_EMAIL':OWNER,'QUOTE_DELIVERY_ENABLED':'true' if mail_enabled else 'false',
            'QUOTE_CUSTOMER_ACCESS_READY':'true' if customer_access_ready else 'false',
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
                        stopped=subprocess.run(['taskkill','/PID',str(process.pid),'/T','/F'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                        if stopped.returncode and process.poll() is None:
                            # AppContainer can launch the local workers while taskkill cannot authenticate to enumerate them.
                            import psutil
                            worker=psutil.Process(process.pid)
                            children=worker.children(recursive=True)
                            for child in reversed(children):
                                try: child.terminate()
                                except psutil.NoSuchProcess: pass
                            process.terminate()
                            psutil.wait_procs(children,timeout=5)
                    else:
                        os.killpg(process.pid,signal.SIGTERM)
                process.wait(timeout=20)


def language(page,locale):
    if page.locator('html').get_attribute('lang')!=locale:
        page.locator('#language').click()
    expect(page.locator('html')).to_have_attribute('dir','rtl' if locale=='ar' else 'ltr')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--existing-preview',action='store_true',help='Use the matching local fixture Worker on port 8798 and mailbox on 8800.')
    parser.add_argument('--artifacts',type=Path,help='Optional directory for test screenshots.')
    parser.add_argument('--digital-services',action='store_true',help='Verify existing archived digital-service quotes and approvals in English and Arabic.')
    parser.add_argument('--website-services',action='store_true',help='Verify existing website, Tide Objects and Courtyard House quote records in English and Arabic.')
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
    parser.add_argument('--catalogue-merchandising',action='store_true',help='Verify featured SKUs, photo galleries, editable exports and quote continuity on a disposable Worker.')
    parser.add_argument('--payout-notices',action='store_true',help='Verify bilingual payout notifications, balances and duplicate-safe email using the test inbox.')
    parser.add_argument('--payout-requests',action='store_true',help='Verify partner payout requests, reserved balances and staff payment approval on an isolated Worker.')
    parser.add_argument('--partner-accounts',action='store_true',help='Verify bilingual partner onboarding, SKU offers, referral commissions, payouts and privacy.')
    parser.add_argument('--admin-catalogue',action='store_true',help='Verify bilingual SKU management, photo uploads, CSV imports, storefront checkout and historical quotes.')
    parser.add_argument('--recipient-boxes',action='store_true',help='Personalise packaging, recipients and cards per box and approve one combined bilingual quote.')
    parser.add_argument('--split-boxes',action='store_true',help='Offer a measured split, preview each parcel and approve a combined quotation in both languages.')
    parser.add_argument('--gift-box',action='store_true',help='Build a gift box across five collections and approve its quote in both languages.')
    parser.add_argument('--storefront',action='store_true',help='Personalise all 19 items and approve a whole-bag quote in English and Arabic.')
    parser.add_argument('--storefront-handoff',action='store_true',help='Check studio designs, editable print logos and saved bag receipts on one bilingual quote.')
    parser.add_argument('--uv-shop',action='store_true',help='Verify bilingual UV artwork and mixed-product shop quote approvals.')
    parser.add_argument('--reminder-tracking',action='store_true',help='Verify bilingual dashboard tracking and duplicate-safe retries with a disposable inbox.')
    args=parser.parse_args()
    isolated=any((args.payout_notices,args.payout_requests,args.partner_accounts,args.catalogue_merchandising,args.admin_catalogue,args.print_workbench,args.fresh_quotes,args.quote_reminders,args.reminder_tracking,args.quote_revisions,args.digital_services,args.website_services))
    if isolated and args.existing_preview:
        parser.error('These checks use historical sample records in an isolated temporary database.')
    if args.artifacts: args.artifacts.mkdir(parents=True,exist_ok=True)
    with mailbox(8800 if args.existing_preview else 0) as (port,messages):
        preview=nullcontext('http://127.0.0.1:8798') if args.existing_preview else local_worker(port,include_state=isolated)
        with preview as instance, sync_playwright() as pw:
            base,state=instance if isolated else (instance,None)
            browser=pw.chromium.launch(channel='chrome',headless=True)
            try:
                from product_site_checks import check_product_site,check_historical_quotes
                from fresh_quote_checks import fixture_database
                check_product_site(browser,base,language,args.artifacts)
                if args.digital_services or args.website_services:
                    check_historical_quotes(browser,base,messages,language,HEADERS,fixture_database(state),args.digital_services,args.website_services)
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
                    check_quote_revisions(browser,base,messages,language,HEADERS,args.artifacts,fixture_database(state))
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
                if args.admin_catalogue:
                    from catalogue_admin_checks import check_admin_catalogue
                    check_admin_catalogue(browser,base,messages,language,HEADERS,args.artifacts)
                if args.recipient_boxes:
                    from gift_recipient_checks import check_recipient_boxes
                    check_recipient_boxes(browser,base,messages,language,HEADERS,args.artifacts)
                if args.split_boxes:
                    from gift_split_checks import check_split_boxes
                    check_split_boxes(browser,base,messages,language,HEADERS,args.artifacts)
                if args.gift_box:
                    from gift_box_checks import check_gift_boxes
                    check_gift_boxes(browser,base,messages,language,HEADERS,args.artifacts)
                if args.storefront:
                    from storefront_checks import check_storefront
                    check_storefront(browser,base,messages,language,HEADERS,args.artifacts)
                if args.storefront_handoff:
                    from storefront_handoff_checks import check_storefront_handoff
                    check_storefront_handoff(browser,base,messages,language,HEADERS,args.artifacts)
                if args.uv_workspace:
                    from uv_workspace_checks import check_uv_workspace
                    check_uv_workspace(browser,base,messages,language,HEADERS,args.artifacts)
                if args.uv_shop:
                    from uv_shop_checks import check_uv_shop
                    check_uv_shop(browser,base,messages,language,HEADERS,args.artifacts)
                if args.production_services:
                    from production_quote_checks import check_production_services
                    check_production_services(browser,base,messages,language,HEADERS,args.artifacts)
                if args.catalogue_merchandising:
                    from catalogue_merchandising_checks import check_catalogue_merchandising
                    check_catalogue_merchandising(browser,base,messages,language,HEADERS,args.artifacts)
                if args.partner_accounts:
                    from partner_account_checks import check_partner_accounts
                    check_partner_accounts(browser,base,messages,language,HEADERS,args.artifacts,state)
                if args.payout_requests:
                    from payout_request_checks import check_payout_requests
                    check_payout_requests(browser,base,messages,language,HEADERS,args.artifacts,state)
                if args.payout_notices:
                    from payout_notice_checks import check_payout_notices
                    check_payout_notices(browser,base,messages,language,HEADERS,args.artifacts,state,REMINDER_RUN_KEY)
            finally: browser.close()
