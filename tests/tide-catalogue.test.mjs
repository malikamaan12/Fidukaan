import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogueBrief,catalogueItemLabels,catalogueQuoteTemplate,isTideReference,qatarDate,savedTideBrief} from '../lib/tide-catalogue.js';

const reference={kind:'portfolio',serviceCode:'websites',referenceCode:'tide-objects'};
const brief={productCount:12,catalogueLanguages:'both',targetLaunchDate:'2032-02-29'};

test('Tide intake accepts Arabic and Persian digits and validates dates in Qatar',()=>{
  assert.equal(qatarDate(new Date('2032-02-28T21:05:00Z')),'2032-02-29');
  for (const productCount of ['12','١٢','۱۲']) assert.deepEqual(catalogueBrief({...brief,productCount},'2032-02-29'),{brief});
  for (const productCount of [0,1.5,100001,-2,null,[],true,'2e2','12.0',''])
    assert.equal(catalogueBrief({...brief,productCount}).error,'productCount');
  for (const targetLaunchDate of ['','2031-02-29','2032-02-28','2032-02-30'])
    assert.equal(catalogueBrief({...brief,targetLaunchDate},'2032-02-29').error,'targetLaunchDate');
  assert.equal(catalogueBrief({...brief,catalogueLanguages:'fr'}).error,'catalogueLanguages');
});

test('saved Tide briefs retain earlier targets and leave other projects and legacy enquiries alone',()=>{
  assert.equal(isTideReference('seo',reference),false);
  assert.equal(savedTideBrief('websites',JSON.stringify(reference)),null);
  assert.equal(savedTideBrief('websites','malformed'),null);
  assert.equal(savedTideBrief('websites',JSON.stringify({...reference,...brief,referenceCode:'courtyard-house'})),null);
  const past={...brief,targetLaunchDate:'2010-04-01'};
  assert.deepEqual(savedTideBrief('websites',JSON.stringify({...reference,...past,price:1})),past);
});

test('sample QAR pricing charges once for setup and per product for entry and a second language',()=>{
  assert.equal(catalogueQuoteTemplate(null),null);
  for (const [catalogueLanguages,expected] of [['en',1800],['ar',1800],['both',1980]]) {
    const {items}=catalogueQuoteTemplate({...brief,catalogueLanguages});
    assert.equal(items.reduce((sum,item)=>sum+item.price*item.quantity,0),expected);
    assert.equal(items.length,catalogueLanguages==='both'?3:2);
    assert.ok(items.every(item=>item.labels.en && item.labels.ar));
  }
  assert.equal(catalogueItemLabels('An owner-written description'),null);
  const {items}=catalogueQuoteTemplate(brief);
  assert.deepEqual(catalogueItemLabels(items[1].labels.ar),items[1].labels);
});
