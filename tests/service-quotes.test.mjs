import test from 'node:test';
import assert from 'node:assert/strict';
import { hasService, intakeDesign, savedBrief, suggestedQuote, summaryRows, validateScope } from '../lib/service-quotes.js';

function template(service,fields) {
  const result=intakeDesign(service,{kind:'service',serviceCode:service,quoteScope:fields},'en','2028-01-01');
  assert.ok(result.design,JSON.stringify(result));
  return suggestedQuote(savedBrief(service,JSON.stringify(result.design)));
}

test('each service has independently priced items with descriptions in both languages',()=>{
  const scenarios=[
    ['seo',{seoFocus:'content',pageCount:'۱۲',contentLanguages:'both'},[[1,750],[12,90],[12,35]]],
    ['social',{platforms:['linkedin','instagram','instagram'],campaignMonths:2,postsPerMonth:3,contentLanguages:'both'},[[4,300],[6,110],[6,25]]],
    ['software',{appType:'internal',workflowCount:'٤',integrationCount:0},[[1,2600],[4,650]]],
    ['ai',{useCase:'automation',sourceCount:'٠',toolCount:'۲',workingLanguages:'ar'},[[1,2100],[2,550]]],
    ['video',{productionStyle:'motion',durationSeconds:30,formats:['square','landscape','portrait'],captionLanguages:'none'},[[1,1400],[30,20],[2,180]]]
  ];
  for (const [service,fields,expected] of scenarios) {
    const {items,brief}=template(service,fields);
    assert.deepEqual(items.map(({quantity,price})=>[quantity,price]),expected);
    assert.ok(items.every(row=>row.labels.en && /[\u0600-\u06FF]/.test(row.labels.ar)));
    assert.equal(summaryRows(brief,'ar').length,summaryRows(brief,'en').length);
    assert.notDeepEqual(summaryRows(brief,'ar'),summaryRows(brief,'en'));
  }
});

test('invalid or oversized scopes are rejected and zero is valid for optional quantities',()=>{
  assert.deepEqual(validateScope('social',{platforms:['bad'],campaignMonths:1001,postsPerMonth:100,contentLanguages:'fr'}).errors,
    {platforms:'multi',contentLanguages:'select',campaignMonths:'volume'});
  assert.equal(validateScope('social',{platforms:['instagram','linkedin'],campaignMonths:60000,postsPerMonth:1,contentLanguages:'ar'}).errors.campaignMonths,'volume');
  for (const count of ['',0,-1,0.1,'1e2',100001,false,{}]) assert.equal(validateScope('seo',{pageCount:count}).errors.pageCount,'count');
  for (const key of ['sourceCount','toolCount']) assert.equal(validateScope('ai',{[key]:'۰'}).errors[key],undefined);
  for (const url of ['ftp://example.com','http://name:pass@example.com','bad address']) assert.equal(validateScope('seo',{websiteUrl:url}).errors.websiteUrl,'url');
  assert.equal(validateScope('seo',{websiteUrl:'studio.example'}).scope.websiteUrl,'https://studio.example/');
  for (const date of ['2027-02-29','2028-02-01']) assert.equal(validateScope('video',{targetDate:date},'2028-02-02').errors.targetDate,'date');
  assert.equal(validateScope('video',{targetDate:'2028-02-29'},'2028-02-02').errors.targetDate,undefined);
});

test('website quotes count each page once and price only the chosen language and booking work',()=>{
  const scope={pageCount:'٠٨',siteLanguages:'both',bookingNeeds:'calendar',launchDate:'2028-02-29'};
  const selection={kind:'portfolio',serviceCode:'websites',referenceCode:'courtyard-house',reference:'Different',
    quoteScope:{...scope,arrival:'2028-02-01',price:1,productCount:90}};
  const result=intakeDesign('websites',selection,'ar','2028-02-29');
  assert.equal(result.design.reference,'بيت الفناء');
  const brief=savedBrief('websites',JSON.stringify(result.design));
  assert.deepEqual(brief,{service:'websites',project:'courtyard-house',scope:{...scope,pageCount:8}});
  assert.deepEqual(suggestedQuote(brief).items.map(({quantity,price})=>[quantity,price]),[[1,1200],[8,300],[8,100],[1,1200]]);
  assert.deepEqual(summaryRows(brief,'ar').slice(0,3),[['المشروع المرجعي','بيت الفناء'],['عدد الصفحات','٨'],['لغات الموقع','العربية والإنجليزية']]);
  assert.equal(summaryRows(brief,'en').at(-1)[1],'29 February 2028');
  for (const siteLanguages of ['en','ar']) {
    for (const bookingNeeds of ['none','request']) {
      const lines=template('websites',{...scope,siteLanguages,bookingNeeds}).items;
      assert.deepEqual(lines.map(({quantity,price})=>[quantity,price]),[[1,1200],[8,300],...(bookingNeeds==='request'?[[1,450]]:[])]);
      assert.ok(lines.every(row=>row.labels.en && row.labels.ar));
    }
  }
  assert.ok(intakeDesign('websites',{...selection,referenceCode:'tide-objects'},'en','').error);
  assert.equal(savedBrief('websites',JSON.stringify({...selection,quoteScope:undefined})),null);
  for (const key of Object.keys(scope)) {
    assert.ok(validateScope('websites',{...scope,[key]:''}).errors[key]);
  }
  for (const [key,value] of [['pageCount',0],['pageCount','2.5'],['siteLanguages','fr'],['bookingNeeds','unknown'],['launchDate','2028-02-30'],['launchDate','2028-02-27']]) {
    assert.ok(validateScope('websites',{...scope,[key]:value},'2028-02-28').errors[key]);
  }
});

test('incoming references are bound to their service and custom quote prices cannot be supplied by the customer',()=>{
  const fields={appType:'portal',workflowCount:1,integrationCount:0,targetDate:'2028-06-15',items:[{price:1}],price:3};
  const selection={kind:'portfolio',serviceCode:'software',referenceCode:'print-room',reference:'Different name',quoteScope:fields};
  const {design}=intakeDesign('software',selection,'ar','2028-05-01');
  assert.equal(design.reference,'غرفة الطباعة');
  assert.equal(design.quoteScope.items,undefined);
  assert.equal(design.quoteScope.price,undefined);
  const brief=savedBrief('software',JSON.stringify(design));
  assert.equal(brief.scope.targetDate,'2028-06-15');
  assert.deepEqual(summaryRows(brief,'en')[0],['Portfolio reference','The Print Room']);
  assert.equal(suggestedQuote(brief).items[0].price,3000);
  assert.ok(intakeDesign('software',{...selection,referenceCode:'first-light'},'en','').error);
  assert.ok(intakeDesign('video',selection,'en','').error);
  assert.equal(savedBrief('software',JSON.stringify({...design,referenceCode:'first-light'})),null);
  assert.equal(hasService('__proto__'),false);
  assert.equal(savedBrief('ai',JSON.stringify(design)),null);
  assert.equal(suggestedQuote(savedBrief('software','{"kind":"service","goals":"Existing enquiry"}')),null);
  assert.equal(suggestedQuote(savedBrief('software','invalid')),null);
});
