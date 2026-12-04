"""Exercise quote decisions and delivery recovery on a disposable Worker and loopback inbox."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import date, timedelta
import argparse
import json
from pathlib import Path
import re
import runpy
import sqlite3
import secrets
import time
from hashlib import sha256
from threading import Barrier, Event
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from fresh_quote_checks import age_sample, fixture_database
from quote_reminder_checks import fixture as sample_offer, LINK
from quote_revision_checks import check_total, history_card, respond, samples, send_quote

ROOT = Path(__file__).resolve().parents[1]
FLOW = runpy.run_path(str(ROOT / 'tests/tide-quote-flow.py'))

def seed_legacy_offers(state,records):
    now=int(time.time()*1000)-86400000
    digest=lambda value:sha256(value.encode()).hexdigest()
    with closing(sqlite3.connect(fixture_database(state))) as db,db:
        assert 'attempted_at' not in {r[1] for r in db.execute('PRAGMA table_info(quote_deliveries)')}
        for lang in ('en','ar'):
            _,service,design,_,total=next(s for s in samples(lang) if s[0]=='gift')
            for name,enquiry_state,delivery in [('staff-closed','declined','sent'),('live','quoted','sent'),
                    ('customer-declined','declined','declined'),('uncertain-closed','declined','uncertain')]:
                eid,qid=str(uuid4()),str(uuid4())
                token,reminder=secrets.token_hex(32),secrets.token_hex(32)
                items=json.dumps([dict(description='عرض تجريبي' if lang=='ar' else 'Sample gift',quantity=1,price=total)])
                email=name+'-'+lang+'@example.invalid'
                db.execute('INSERT INTO enquiries (id,name,email,service,details,language,design,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
                    (eid,'Legacy sample',email,service,'',lang,json.dumps(design),enquiry_state,now))
                db.execute('INSERT INTO quotes (id,enquiry_id,items,status,language,created_at) VALUES(?,?,?,?,?,?)',
                    (qid,eid,items,'declined' if delivery=='declined' else 'issued',lang,now))
                db.execute('INSERT INTO quote_deliveries(id,quote_id,token_hash,status,created_at,expires_at,sent_at,responded_at) VALUES(?,?,?,?,?,?,?,?)',
                    (str(uuid4()),qid,digest(token),delivery,now,now+9*86400000,now,now if delivery=='declined' else None))
                if delivery=='sent':
                    db.execute("INSERT INTO quote_reminders(quote_id,token_hash,status,attempted_at,sent_at) VALUES(?,?,'sent',?,?)",
                        (qid,digest(reminder),now,now))
                item=dict(id=qid,enquiry=eid,locale=lang,email=email,total=total,token=token,reminder=reminder)
                if name=='uncertain-closed':
                    child=str(uuid4())
                    db.execute("INSERT INTO quotes (id,enquiry_id,items,status,language,created_at,revision_of) VALUES(?,?,?,'draft',?,?,?)",
                        (child,eid,items,lang,now+1000,qid))
                    item['child']=child
                records[(lang,name)]=item


def simultaneous(*operations):
    gate = Barrier(len(operations))

    def perform(operation):
        gate.wait(timeout=10)
        return operation()

    with ThreadPoolExecutor(len(operations)) as workers:
        return list(workers.map(perform, operations))


class Quotes:
    def __init__(self, base, db, inbox, owner, customer):
        self.base, self.db, self.inbox = base, db, inbox
        self.owner, self.customer = owner, customer
        self.team, self.review = owner.new_page(), customer.new_page()

    def api(self, path, body=None, *, admin=False, form=False):
        headers = dict(FLOW['HEADERS']) if admin else {}
        if body is not None:
            headers['Content-Type'] = 'application/x-www-form-urlencoded' if form else 'application/json'
            body = (urlencode(body) if form else json.dumps(body)).encode()
        try:
            with urlopen(Request(self.base + path, data=body, headers=headers), timeout=25) as result:
                return result.status, json.load(result)
        except HTTPError as err:
            return err.code, json.load(err)

    def data(self, item):
        status, record = self.api('/api/admin?id=' + item['enquiry'], admin=True)
        assert status == 200, record
        return record, next(q for q in record['quotes'] if q['id'] == item['id'])

    def mail(self, item, action='send', attempt=None):
        return self.api('/api/quote-send', dict(action=action, enquiryId=item['enquiry'],
            quoteId=item['id'], attempt=attempt), admin=True)

    def manual(self, item, value='accepted'):
        return self.api('/api/admin', dict(action='quote-status', id=item['enquiry'], quoteId=item['id'], status=value), admin=True)

    def decide(self, token, action, **fields):
        return self.api('/api/quote-access', dict(action=action, token=token, **fields))

    def sample(self, lang, scenario='draft'):
        sample = next(s for s in samples(lang) if s[0] == 'gift')
        return sample_offer(self.customer, self.owner, self.base, self.inbox, sample, lang, scenario, '', self.db)

    def draft(self, item, parent=True):
        record, _ = self.data(item)
        items = [dict(description=x['labels'][item['locale']], price=x['price'], quantity=x['quantity'])
                 for x in record['serviceQuote']['items']]
        status, result = self.api('/api/admin', dict(action='quote', id=item['enquiry'], language=item['locale'],
            items=items, revisionOf=item['id'] if parent else None, validUntil=str(date.today() + timedelta(days=9))), admin=True)
        assert status == 201, result
        return dict(item, id=result['id'])

    def open(self, item):
        self.team.goto('about:blank')
        self.team.goto(self.base + '/site/?lang=' + item['locale'] + '#/admin')
        self.team.locator('[data-enquiry="' + item['enquiry'] + '"]').click()
        return history_card(self.team, item['id'])

    def token(self, item, kind='quote'):
        return LINK.search(self.inbox[kind + '/' + item['id']]['text']).group().split('#')[1]

    def email_button(self, card, action):
        with self.team.expect_response(lambda r: r.url.endswith('/api/quote-send') and r.request.method=='POST') as save:
            card.locator('[data-quote-mail="' + action + '"]').click()
            if action != 'check':
                card.locator('.delivery-confirm .pill').click()
        return save.value.status, save.value.json()

    def recover(self, lang):
        item = self.sample(lang)
        key = 'quote/' + item['id']
        self.inbox.outcome = lambda k, n: 'reject' if k == key and n == 1 else 'ok'
        card = self.open(item)
        assert self.email_button(card, 'send')[1]['code'] == 'failed'
        retry = card.locator('[data-quote-mail="retry"]')
        expect(retry).to_have_text('إعادة إرسال رسالة العرض' if lang == 'ar' else 'Retry quote email')
        assert self.data(item)[1]['delivery_status'] == 'failed' and self.inbox.delivered_keys[key] == 0
        if lang == 'en':
            answers = simultaneous(lambda: self.mail(item, 'retry', 1), lambda: self.mail(item, 'retry', 1))
            assert any(result[1]['code'] == 'accepted' for result in answers), answers
        else:
            assert self.email_button(card, 'retry')[1]['code'] == 'accepted'
        assert self.mail(item, 'retry', 1)[1]['code'] == 'already_sent'
        assert self.inbox.delivered_keys[key] == 1 and self.inbox.attempts[key] == 2
        assert self.data(item)[1]['delivery_attempts'] == 2
        old_token = self.token(item)

        updated = self.draft(item)
        new_key = 'quote/' + updated['id']
        self.inbox.outcome = lambda k, n: 'accept_receipt_lost' if k == new_key else 'ok'
        assert self.mail(updated)[1]['code'] == 'uncertain'
        assert self.mail(updated, 'retry', 1)[1]['code'] == 'check_first'
        assert self.decide(old_token, 'approve')[0] == 409
        self.review.goto(LINK.search(self.inbox[key]['text']).group())
        expect(self.review.locator('#refresh-offer')).to_have_text('تحديث حالة العرض' if lang=='ar' else 'Refresh quote status')
        expect(self.review.locator('#approve')).to_have_count(0)
        assert self.manual(item)[0] == 409
        self.inbox.receipt = lambda k: dict(status='unknown', idempotency_key=k) if k == new_key else None
        assert self.mail(updated, 'check', 1)[1]['code'] == 'unconfirmed'
        self.inbox.receipt = None
        new_card = self.open(updated)
        expect(new_card.locator('[data-quote-mail="check"]')).to_have_text('التحقّق من إيصال البريد' if lang == 'ar' else 'Check email receipt')
        assert self.email_button(new_card, 'check')[1]['code'] == 'accepted'
        assert self.mail(updated, 'check', 1)[1]['code'] == 'already_sent'
        assert self.data(item)[1]['delivery_status'] == 'superseded'
        self.review.locator('#refresh-offer').click()
        expect(self.review.locator('.notice')).to_contain_text('عرضاً معدّلاً' if lang=='ar' else 'a revised quote')
        assert self.inbox.delivered_keys[new_key] == self.inbox.attempts[new_key] == 1
        assert self.inbox.lookups[new_key] == 2
        assert self.decide(old_token, 'approve')[0] == 409
        assert self.manual(item)[0] == 409
        self.review.goto(LINK.search(self.inbox[new_key]['text']).group())
        check_total(self.review, lang, item['total'])
        self.review.locator('#approve').click()
        decision = respond(self.review, self.base)
        assert decision['status'] == 'accepted' and decision['respondedBy'] == 'customer'
        self.inbox.outcome = None
        return dict(locale=lang, giftQAR=item['total'], originalAttempts=2, originalMessages=1,
                    revisionAttempts=1, revisionMessages=1, receiptLookups=2, approved=True)

    def withdrawal(self, lang):
        item = self.sample(lang, 'open')
        age_sample(self.db, item['enquiry'], item['id'], 30 * 3600000)
        def sweep():
            return self.customer.request.post(self.base + '/api/quote-reminders', headers={'X-Dukaan-Reminder-Key': FLOW['REMINDER_RUN_KEY']}).json()
        assert sweep()['sent'] == 1
        tokens = [self.token(item, kind) for kind in ('quote', 'quote-reminder')]
        assert tokens[0] != tokens[1]
        self.open(item)
        form = self.team.locator('#update-enquiry')
        form.locator('[name=status]').select_option('declined')
        with self.team.expect_response(lambda r: r.url.endswith('/api/admin') and r.request.method=='POST') as saved:
            form.locator('button').click()
        assert saved.value.ok
        for token in tokens:
            for action in ('view', 'approve', 'design-file'):
                code, data = self.decide(token, action)
                assert (code, data) == (410, dict(code='withdrawn', language=lang)), (code, data)
        self.review.goto(item['link'])
        expect(self.review.locator('h1')).to_have_text('سُحب عرض السعر' if lang=='ar' else 'Quote withdrawn')
        expect(self.review.locator('#approve')).to_have_count(0)
        assert sweep()['sent'] == 0 and self.inbox.delivered_keys['quote-reminder/' + item['id']] == 1
        fresh = self.draft(item)
        self.open(fresh)
        link = send_quote(self.team,self.base,self.inbox,fresh['id'],item['email'],lang,fresh=True)
        assert self.decide(link.split('#')[1], 'approve')[1]['quote']['status'] == 'accepted'
        assert all(self.decide(t, 'approve')[0] == 410 for t in tokens)
        return dict(locale=lang, revokedLinks=2, staleDecisions=0, duplicateReminders=0, freshApproved=True)

    def necklace(self, locale, quantity=1):
        sku, key = 'test-necklace-' + uuid4().hex[:7], 'cable|45|gold|polished'
        template = next(p for p in self.api('/api/admin/catalogue',admin=True)[1]['templates'] if p['sku']=='name-necklace')
        combination = dict(length='45', metal='gold', finish='polished', priceMinor=2275, available=True)
        option = dict(label=['Cable','سلسلة'],profile=dict(pattern='cable',width=100,length=100,thickness=100),combinations=[combination])
        stock = dict(template,sku=sku,necklaceOptions={'chainStyle':{'cable':option}},chainCombinationVersion=1,
            chainStockVersion=1,chainStockEdits=[dict(key=key,expected=None,quantity=quantity)])
        saved, product = self.api('/api/admin/catalogue', dict(action='save',expectedRevision=None,product=stock),admin=True)
        assert saved == 201, product
        spec = dict(item='name-necklace',inscription='نُور' if locale=='ar' else 'Noor',chainStyle='cable',
            chainLength='45',metalColour='gold',finish='polished',material='steel',pendantSize='32')
        line = dict(sku='name-necklace',product=dict(sku=sku,revision=product['product']['quoteRevision']),quantity=1,note='',spec=spec)
        def create(lang):
            design = dict(kind='shop',serviceCode='storefront',quoteScope={'lines':[line]})
            code, r = self.api('/api/enquiries',dict(name='Local shopper',language=lang,email='example@example.invalid',
                requestKey=str(uuid4()),service='storefront',design=json.dumps(design)),form=True)
            assert code == 201, r
            eid=r['id']
            record=self.api('/api/admin?id='+eid,admin=True)[1]
            items=[dict(description=i['labels'][lang],quantity=i['quantity'],price=i['price']) for i in record['serviceQuote']['items']]
            amount=sum(i['quantity']*i['price'] for i in items)
            assert amount==168.75
            status, quote=self.api('/api/admin',dict(action='quote',id=eid,items=items,language=lang),admin=True)
            assert status==201,quote
            return dict(enquiry=eid,id=quote['id'],locale=lang,total=amount)
        def sales():
            entries=self.api('/api/admin/inventory?'+urlencode(dict(view='history',sku=sku,key=key)),admin=True)[1]['entries']
            return [(e['change'],e['balance'],e['quoteId']) for e in entries if e['kind']=='quote_approved']
        return create,sales

    def stock(self, locale):
        create,sales=self.necklace(locale)
        item=create(locale)
        card=self.open(item)
        card.locator('.quote-actions select').select_option('accepted')
        card.locator('[data-status-save]').click()
        with self.team.expect_response(lambda r:r.url.endswith('/api/admin') and r.request.method=='POST') as saved:
            card.locator('.team-quote-confirm .pill').click()
        assert saved.value.ok, saved.value.text()
        record,quote=self.data(item)
        assert (record['enquiry']['status'],quote['status'],quote['delivery_status'],quote['response_source'])==('accepted','accepted','accepted','staff')
        assert self.manual(item)[0]==200 and sales()==[(-1,0,item['id'])]
        assert self.mail(item)[0]==409 and self.manual(item,'withdrawn')[0]==409
        jobs=self.api('/api/admin?view=production',admin=True)[1]['jobs']
        assert sum(job['reference']==item['id'] for job in jobs)==1
        assert self.inbox.attempts['quote/'+item['id']]==0
        create,sales=self.necklace(locale)
        paper,online=create(locale),create(locale)
        assert self.mail(online)[0]==200
        answers=simultaneous(lambda:self.manual(paper),lambda:self.decide(self.token(online),'approve'))
        assert sorted(a[0] for a in answers)==[200,409],answers
        assert next(a for a in answers if a[0]==409)[1]['code']=='chain_stock'
        winner=paper if answers[0][0]==200 else online
        assert sales()==[(-1,0,winner['id'])]
        return dict(locale=locale, necklaceQAR=item['total'],offlineApprovals=1,productionJobs=1,
                    offlineEmailCount=0, competingApprovals=1, depletedStock=0, duplicateStockMovements=0)

    def lost_negative(self):
        item=self.sample('en')
        key='quote/'+item['id']
        self.inbox.outcome=lambda k,n:'reject_receipt_lost' if k==key and n==1 else 'ok'
        assert self.mail(item)[1]['code']=='uncertain'
        assert self.mail(item,'retry',1)[0]==409 and self.inbox.delivered_keys[key]==0
        with closing(sqlite3.connect(self.db,timeout=10)) as db,db:
            db.execute("UPDATE quote_deliveries SET status='sending',attempted_at=created_at-3600000 WHERE quote_id=?",(item['id'],))
        assert self.mail(item,'check',1)[1]['code']=='failed'
        assert self.mail(item,'retry',1)[1]['code']=='accepted'
        assert self.inbox.attempts[key]==2 and self.inbox.delivered_keys[key]==1
        self.inbox.outcome=None

    def legacy_reopening(self,lang,records):
        closed=records[lang,'staff-closed']
        def stored(item):
            with closing(sqlite3.connect(self.db)) as db:
                return db.execute('SELECT q.status,d.status,d.response_source FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id WHERE q.id=?',
                    (item['id'],)).fetchone()
        def inaccessible(item):
            for t in (item['token'],item['reminder']):
                assert self.decide(t,'view')==(410,dict(code='withdrawn',language=lang))
                assert self.decide(t,'approve')[0]==410
        # Real version-21 rows survived the DDL exactly as they were. Even before a write their links are closed.
        assert stored(closed)==('issued','sent',None)
        assert self.data(closed)[1]['delivery_status']=='withdrawn'
        inaccessible(closed)
        if lang=='en':
            assert self.api('/api/admin',dict(action='update',id=closed['enquiry'],status='reviewing',notes='Reopened'),admin=True)[0]==200
            assert stored(closed)==('withdrawn','withdrawn','enquiry')
            inaccessible(closed)
        fresh=self.draft(closed)
        assert stored(closed)==('withdrawn','withdrawn','enquiry')
        assert self.mail(fresh)[0]==200 and self.decide(self.token(fresh),'approve')[0]==200
        inaccessible(closed)

        still_live=records[lang,'live']
        assert self.decide(still_live['token'],'view')[1]['quote']['status']=='sent'
        assert self.decide(still_live['reminder'],'approve')[1]['quote']['status']=='accepted'
        declined=records[lang,'customer-declined']
        assert self.decide(declined['token'],'view')[1]['quote']['status']=='declined'
        child=self.draft(declined)
        assert self.mail(child)[0]==200 and self.decide(self.token(child),'approve')[0]==200
        assert stored(declined)==('declined','declined',None)
        inactive=records[lang,'uncertain-closed']
        assert self.decide(inactive['token'],'approve')[0]==410
        pending=dict(inactive,id=inactive['child'])
        assert self.mail(pending)[0]==200
        assert stored(inactive)==('withdrawn','withdrawn','enquiry')
        assert self.decide(self.token(pending),'approve')[0]==200
        return dict(locale=lang,loadedSchemaVersion=21,schemaOnlyUpgrade=True,legacyClosedLinks=2,
                    olderValidOfferApproved=True,customerDeclinePreserved=True,legacyPendingOfferCanBeReplaced=True)

    def late_withdrawal(self):
        item=self.sample('ar')
        key='quote/'+item['id']
        started,release=Event(),Event()
        def delayed(k,_):
            if key==k:
                started.set()
                assert release.wait(6)
            return 'ok'
        self.inbox.outcome=delayed
        with ThreadPoolExecutor(1) as worker:
            in_flight=worker.submit(self.mail,item)
            try:
                assert started.wait(6)
                assert self.manual(item,'withdrawn')[0]==200
            finally:
                release.set()
            assert in_flight.result(timeout=15)[0]==409
        self.inbox.outcome=None
        assert self.data(item)[1]['delivery_status']=='withdrawn'
        assert self.inbox.delivered_keys[key]==1 and self.decide(self.token(item),'approve')[0]==410
        assert self.mail(item,'retry',1)[0]==409

    def customer_declines_sibling(self,lang):
        original=self.sample(lang,'open')
        sibling=self.draft(original,parent=False)
        assert self.mail(sibling)[0]==200
        assert self.decide(self.token(original),'decline')[0]==200
        assert self.data(sibling)[1]['delivery_status']=='withdrawn'
        assert self.decide(self.token(sibling),'approve')[0]==410
        fresh=self.draft(original)
        assert self.mail(fresh)[0]==200
        assert self.decide(self.token(sibling),'view')[0]==410
        assert self.decide(self.token(fresh),'approve')[0]==200
        return dict(locale=lang,customerDeclined=True,oldSiblingClosedAfterFreshOffer=True)


def run(report=None):
    records={}
    checks=[]
    with FLOW['mailbox'](0) as (port,inbox),FLOW['local_worker'](port,include_state=True,before_upgrade=(22,lambda state:seed_legacy_offers(state,records))) as (base,state),sync_playwright() as pw:
        assert base.startswith('http://127.0.0.1:')
        browser=pw.chromium.launch(channel='chrome',headless=True)
        owner=browser.new_context(extra_http_headers=FLOW['HEADERS'],reduced_motion='reduce')
        customer=browser.new_context(reduced_motion='reduce')
        for ctx in (owner,customer):
            ctx.set_default_timeout(15000)
            ctx.route(re.compile(r'^https?://(?!127\.0\.0\.1:)'),lambda route:route.abort())
        suite=Quotes(base,fixture_database(state),inbox,owner,customer)
        for lang in ('en','ar'):
            legacy=suite.legacy_reopening(lang,records)
            checks.append(legacy)
            print(json.dumps(legacy),flush=True)
            for check in (suite.recover,suite.withdrawal,suite.stock,suite.customer_declines_sibling):
                result=check(lang)
                checks.append(result)
                print(json.dumps(result,ensure_ascii=True),flush=True)
        suite.lost_negative()
        suite.late_withdrawal()
        print('Confirmed non-delivery recovered after an abandoned send with one email.',flush=True)
        print('A late gateway receipt could not reopen a withdrawn offer. Legacy and active receipts remained correct after the schema upgrade and reopening.',flush=True)
        owner.close();customer.close();browser.close()
    if report:
        report.parent.mkdir(parents=True,exist_ok=True)
        report.write_text(json.dumps(dict(languages=['en','ar'],currency='QAR',checks=checks,
            abandonedSendRecovered=True,lateReceiptCouldNotReopen=True,legacyMigrationVerified=True),
            ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report',type=Path,help='Save the local verification results as JSON.')
    run(parser.parse_args().report)
