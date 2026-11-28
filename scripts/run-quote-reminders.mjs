import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const deriveRunnerKey = token => createHmac('sha256', token).update('dukaan:quote-reminders:v1').digest('hex');

export async function readSiteContext() {
  const input = process.stdin;
  input.setEncoding('utf8');
  let data = '';
  if (input.isTTY) {
    input.setRawMode(true);
    process.stderr.write('Ready for private Site context on stdin (input is hidden).\n');
  }
  try {
    for await (const chunk of input) {
      data += chunk;
      if (data.includes('\u0003')) throw new Error('Cancelled');
      if (/[\r\n]/.test(data)) break;
    }
  } finally {
    if (input.isTTY) input.setRawMode(false);
  }
  const site = JSON.parse(data.trim());
  const hosting = JSON.parse(readFileSync(new URL('../.openai/hosting.json', import.meta.url),'utf8'));
  const base = new URL(site.current_live_url);
  if (site.id !== hosting.project_id || !site.siwc_bypass_bearer_token || base.protocol !== 'https:' ||
      !base.hostname.endsWith('.chatgpt.site') || base.username || base.password) throw new Error('Invalid Site context');
  return {origin: base.origin, token: site.siwc_bypass_bearer_token};
}

async function run() {
  const {origin, token} = await readSiteContext();
  const url = origin + '/api/quote-reminders';
  const headers = {'OAI-Sites-Authorization':'Bearer ' + token, 'X-Dukaan-Reminder-Key':deriveRunnerKey(token)};
  async function request(method) {
    const response = await fetch(url,{method,headers,redirect:'error',signal:AbortSignal.timeout(120000)});
    if (!response.ok) throw new Error('Reminder endpoint returned HTTP ' + response.status);
    return response.json();
  }
  let batch, sent = 0, failed = 0, uncertain = 0, skipped = 0;
  const payoutNotifications = {sent:0, failed:0, uncertain:0};
  const chainAlerts = {sent:0, failed:0, uncertain:0};
  do {
    batch = await request('POST');
    if (!['checked','delivery_disabled'].includes(batch.status)) throw new Error('Unexpected reminder result');
    sent += batch.sent; failed += batch.failed || 0; uncertain += batch.uncertain; skipped += batch.skipped;
    for (const key of Object.keys(payoutNotifications)) {
      payoutNotifications[key] += batch.payoutNotifications?.[key] || 0;
      chainAlerts[key] += batch.chainAlerts?.[key] || 0;
    }
  } while (batch.more);
  const {lastRun} = await request('GET');
  if (!lastRun || lastRun.checked_at < batch.checkedAt) throw new Error('Could not verify the saved check');
  process.stdout.write(JSON.stringify({status:batch.status,sent,failed,uncertain,skipped,payoutNotifications,chainAlerts,verifiedAt:lastRun.checked_at})+'\n');
  if (failed || uncertain || payoutNotifications.failed || payoutNotifications.uncertain || chainAlerts.failed || chainAlerts.uncertain) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => {process.stderr.write(String(error.message)+'\n'); process.exitCode=1;});
}
