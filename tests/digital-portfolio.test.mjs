import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as ServiceQuotes from '../lib/service-quotes.js';
import { readFileSync } from 'node:fs';

const source = ['digital-projects','courtyard-stay','digital-portfolio']
  .map(name => readFileSync(new URL('../archive/digital-services/site/'+name+'.js',import.meta.url),'utf8')).join('\n');
const context = vm.createContext({ServiceQuotes,studioText: (en,ar) => context.lang==='ar' ? ar : en, lang:'en'});
vm.runInContext(source,context);
const {courtyardToday,courtyardStayCheck,courtyardRoomChoice,newCourtyardStay,digitalProjectFor,portfolioState,digitalReferenceSummary} = context;

test('the stay uses the day in Qatar and counts nights across month and leap boundaries',()=>{
  assert.equal(courtyardToday(new Date('2028-02-28T21:01:00Z')),'2028-02-29');
  const stay = {...newCourtyardStay(),arrival:'2028-02-29',departure:'2028-03-02'};
  const checked = courtyardStayCheck(stay,'2028-02-29');
  assert.equal(checked.nights,2);
  assert.deepEqual(Object.keys(checked.errors),[]);
});

test('impossible dates, a past arrival, zero nights and invalid occupancy cannot be reviewed',()=>{
  const today='2028-02-29';
  const stay={...newCourtyardStay(),arrival:today,departure:'2028-03-02'};
  for (const arrival of ['', '2027-02-29','2028-02-28','2028-02-30'])
    assert.ok(courtyardStayCheck({...stay,arrival},today).errors.arrival);
  for (const departure of ['', '2028-02-28',today,'2028-02-31'])
    assert.ok(courtyardStayCheck({...stay,departure},today).errors.departure);
  for (const guests of [0,3,1.5,NaN])
    assert.ok(courtyardStayCheck({...stay,guests},today).errors.guests);
});

test('choosing a smaller room preserves dates, adjusts occupancy and reopens the preview',()=>{
  const stay={...newCourtyardStay(),room:'palm',guests:4,reviewed:true,arrival:'2030-12-31',departure:'2031-01-02'};
  courtyardRoomChoice(stay,'garden');
  assert.equal(stay.guests,2);
  assert.equal(stay.reviewed,false);
  assert.equal(courtyardStayCheck(stay,'2030-12-01').nights,2);
});

test('every example has a unique canonical route, an isolated sample and its own bilingual enquiry link',()=>{
  const inventory = vm.runInContext('Object.entries(digitalProjects)',context);
  const routes = new Set(), states = new Set();
  for (const [service,projects] of inventory) {
    assert.equal(projects.length,2);
    for (const project of projects) {
      const resolved = digitalProjectFor(service,project.slug);
      assert.equal(resolved,project);
      assert.equal(digitalProjectFor('missing',project.slug),null);
      const sample = portfolioState(service,project);
      assert.equal(portfolioState(service,project),sample);
      states.add(sample);
      const route = '#/portfolio/'+service+'/'+project.slug;
      routes.add(route);
      for (const [i,language] of ['en','ar'].entries()) {
        context.lang=language;
        const summary = digitalReferenceSummary(service,resolved);
        assert.ok(summary.includes(project.name[i]));
        assert.ok(summary.includes('href="'+route+'"'));
      }
    }
  }
  assert.equal(routes.size,12);
  assert.equal(states.size,12);
  assert.equal(digitalProjectFor('seo','tide-objects'),null);
});
