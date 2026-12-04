import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryState, isFreshOffer, quoteExpiry } from '../lib/quote-validity.js';

test('a fresh link lasts up to 30 days, with a selected date valid through the last millisecond in Doha',()=>{
  const sent=Date.parse('2028-02-26T11:24:13.762Z');
  const cutoff=Date.parse('2028-02-29T21:00:00.000Z');
  assert.equal(quoteExpiry('2028-02-29',sent),cutoff);
  assert.equal(quoteExpiry('',sent),sent+30*86400000);
  assert.equal(quoteExpiry('2028-05-01',sent),sent+30*86400000);
  assert.equal(deliveryState('sent',cutoff,cutoff-1),'sent');
  assert.equal(deliveryState('sent',cutoff,cutoff),'expired');
  assert.ok(quoteExpiry('2028-02-25',sent)<=sent);
});

test('recorded decisions survive link expiry and closed offers can be replaced',()=>{
  for (const status of ['accepted','declined','withdrawn','changes_requested','superseded','uncertain']) {
    assert.equal(deliveryState(status,100,200),status);
  }
  assert.ok(isFreshOffer('issued','sent',100,100));
  assert.ok(isFreshOffer('expired','expired',100,200));
  assert.ok(isFreshOffer('declined','declined',200,100));
  assert.ok(isFreshOffer('declined',null,null,100));
  assert.ok(isFreshOffer('withdrawn','withdrawn',200,100));
  assert.ok(isFreshOffer('withdrawn',null,null,100));
  assert.equal(isFreshOffer('issued','sent',200,100),false);
  assert.equal(isFreshOffer('changes_requested','changes_requested',100,200),false);
  assert.equal(isFreshOffer(null,null,null,200),false);
});
