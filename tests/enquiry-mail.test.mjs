import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

const bundle = await build({
  stdin: {
    contents: "export * from './lib/enquiry-mail'; export * from './lib/quote-mail';",
    resolveDir: process.cwd()
  },
  bundle: true, platform: 'node', format: 'esm', write: false
});
const mail = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const id = '42c7228e-c456-4486-9ac4-b3db92f65d31';
const url = 'https://fidukaan.com/api/enquiries';
const settings = {RESEND_API_KEY:'fixture', QUOTE_CUSTOMER_BASE_URL:'https://fidukaan.com', QUOTE_FROM_EMAIL:'info@fidukaan.com'};

// A Node fetch mock alone misses differences in the Workers Request API.
test('workerd can send the notification through its native fetch implementation', async t => {
  const calls = [];
  const runtime = new Miniflare({
    compatibilityDate: '2026-05-15',
    modules: true,
    script: bundle.outputFiles[0].text + `
      export default {async fetch(request, env) {
        const receipt = Response.json({id:'${id}'}, {status:201});
        const jobs = [];
        notifyStudio(request, receipt, env, {waitUntil: job => jobs.push(job)});
        await Promise.all(jobs);
        return receipt;
      }};
    `,
    bindings: {RESEND_API_KEY: 'fixture'},
    outboundService: async request => {
      calls.push([request.url, request.headers.get('Idempotency-Key'), (await request.json()).to]);
      return Response.json({id:'provider-123'});
    }
  });
  t.after(() => runtime.dispose());
  const response = await runtime.dispatchFetch(url, {method:'POST'});
  assert.equal(response.status, 201);
  assert.deepEqual(calls, [['https://api.resend.com/emails', 'enquiry/' + id, ['info@fidukaan.com']]]);
});

function submit({target = url, status = 201, method = 'POST', env = settings, reference = id} = {}) {
  const request = new Request(target, {method, headers:{'CF-Connecting-IP':'192.0.2.1'}});
  const response = Response.json({id:reference, email:'outsider@example.invalid', details:'private text'}, {status});
  const jobs = [];
  mail.notifyStudio(request, response, env, {waitUntil(job) {jobs.push(job);}});
  return {response, jobs};
}

test('only a new shop receipt sends a fixed-address notification, with no form fields', async t => {
  const outbound = t.mock.method(globalThis, 'fetch', async () => Response.json({id:'provider-123'}));
  const {jobs, response} = submit();
  assert.equal(jobs.length, 1);
  assert.equal((await response.json()).id, id);
  await Promise.all(jobs);
  assert.equal(outbound.mock.callCount(), 1);
  const [endpoint, options] = outbound.mock.calls[0].arguments;
  assert.equal(endpoint, 'https://api.resend.com/emails');
  assert.equal(options.headers['Idempotency-Key'], 'enquiry/' + id);
  assert.equal(options.headers.Authorization, 'Bearer fixture');
  assert.equal(options.redirect, 'manual');
  const payload = JSON.parse(options.body);
  assert.deepEqual(payload.to, ['info@fidukaan.com']);
  assert.equal(payload.from, 'Dukaan <info@fidukaan.com>');
  assert.ok(payload.text.includes(id));
  assert.doesNotMatch(options.body, /private text|outsider|idempotency_key/);
  await Promise.all(submit({target:'https://www.fidukaan.com/api/enquiries'}).jobs);
  assert.equal(outbound.mock.callCount(), 2);
  for (const config of [{status:200}, {status:400}, {status:500}, {reference:'invalid'}, {env:{}},
    {target:url + '/other'}, {method:'GET'}, {target:'https://fidukaan.com.example.invalid/api/enquiries'}]) {
    await Promise.all(submit(config).jobs);
  }
  assert.equal(outbound.mock.callCount(), 2);
});

test('rate limiting and provider failures preserve successful receipts without leaking the error', async t => {
  const outbound = t.mock.method(globalThis, 'fetch', async () => {throw Error('private transport diagnostic');});
  const error = t.mock.method(console, 'error', () => {});
  const warn = t.mock.method(console, 'warn', () => {});
  const limited = submit({env:{...settings, ENQUIRY_MAIL_LIMIT:{limit:async () => ({success:false})}}});
  await Promise.all(limited.jobs);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(outbound.mock.callCount(), 0);
  const failed = submit();
  await Promise.all(failed.jobs);
  assert.equal(outbound.mock.callCount(), 1);
  assert.equal(error.mock.callCount(), 1);
  assert.doesNotMatch(JSON.stringify(error.mock.calls[0].arguments), /private transport|fixture/);
  for (const {response} of [limited, failed]) {
    assert.equal(response.status, 201);
    assert.equal((await response.json()).id, id);
  }
});

test('Resend stays behind existing customer mail gates and cannot leak to a custom gateway', async t => {
  const request = new Request(url);
  assert.equal(mail.studioMailSettings(request, settings), null);
  const enabled = {...settings, QUOTE_DELIVERY_ENABLED:'true'};
  assert.equal(mail.quoteMailSettings(request, enabled), null);
  assert.equal(mail.studioMailSettings(request, {...enabled, QUOTE_EMAIL_GATEWAY_URL:'https://other.example/send'}), null);
  const config = mail.quoteMailSettings(request, {...enabled, QUOTE_CUSTOMER_ACCESS_READY:'true'});
  assert.equal(config.gateway, 'https://api.resend.com/emails');
  const example = {to:'test@example.invalid', subject:'Test', text:'Example'};
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({id:'accepted-123'}));
  assert.equal(await mail.deliverQuoteMail(config, id, example), 'accepted-123');
  assert.deepEqual(await mail.lookupQuoteMail(config, id), {status:'unknown'});
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(async () => Response.json({error:'rejected'}, {status:422}));
  await assert.rejects(mail.deliverQuoteMail(config, id, example), mail.MailNotAccepted);
  mock.mock.mockImplementation(async () => Response.json({}, {status:503}));
  await assert.rejects(mail.deliverQuoteMail(config, id, example), /unconfirmed/);
  mock.mock.mockImplementation(async () => Response.redirect('https://other.example/send', 307));
  await assert.rejects(mail.deliverQuoteMail(config, id, example), /unconfirmed/);
});
