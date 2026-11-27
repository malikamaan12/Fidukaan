import { env } from 'cloudflare:workers';
import { quoteMailSettings, type QuoteMailEnvironment } from '../../../lib/quote-mail';
import { processPayoutMail } from '../../../lib/payout-notice-delivery';
import { lastReminderRun, processQuoteReminders, recordReminderRun } from '../../../lib/quote-reminders';

const json = (data: unknown, status = 200) => Response.json(data, {status, headers: {'Cache-Control':'no-store'}});
const settings = env as QuoteMailEnvironment & {QUOTE_REMINDER_RUN_KEY?: string};

function authorized(request: Request) {
  const expected = settings.QUOTE_REMINDER_RUN_KEY;
  const presented = request.headers.get('X-Dukaan-Reminder-Key') || '';
  if (!expected || !/^[a-f0-9]{64}$/.test(expected) || presented.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ presented.charCodeAt(i);
  return diff === 0;
}

export async function GET(request: Request) {
  if (!authorized(request)) return json({error:'Not authorized'},403);
  if (!env.DB) return json({error:'Storage unavailable'},503);
  return json({lastRun: await lastReminderRun(env.DB)});
}

export async function POST(request: Request) {
  if (!authorized(request)) return json({error:'Not authorized'},403);
  if (!env.DB) return json({error:'Storage unavailable'},503);
  const checked = Date.now(), config = quoteMailSettings(request, settings);
  const status = config ? 'checked' : 'delivery_disabled';
  const result = config ? await processQuoteReminders(env.DB, config, checked, settings.QUOTE_REMINDER_RUN_KEY!) :
    {sent:0, failed:0, uncertain:0, skipped:0, more:false};
  await recordReminderRun(env.DB, checked, status, result);
  const payoutNotifications=await processPayoutMail(env.DB,request);
  return json({status, checkedAt: checked, ...result,payoutNotifications,more:result.more||payoutNotifications.more});
}
