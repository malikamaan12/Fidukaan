import { deliverQuoteMail, newQuoteToken, tokenHash, type QuoteMailSettings } from './quote-mail';

export const reminderWindow = 48 * 60 * 60 * 1000;
const batchSize = 8;
type Candidate = {id: string; email: string; name: string; items: string; language: string; delivery_minor: number; expires_at: number};
type Totals = {sent: number; uncertain: number; skipped: number; more: boolean};
const sources = `FROM quote_deliveries d JOIN quotes q ON q.id=d.quote_id JOIN enquiries e ON e.id=q.enquiry_id`;
// Match offers the customer can act on, including the lock while a replacement is being issued.
const eligible = `d.status='sent' AND d.sent_at IS NOT NULL AND d.responded_at IS NULL
  AND q.status='issued' AND e.status IN ('new','reviewing','quoted')
  AND d.expires_at>? AND d.expires_at<=?
  AND NOT EXISTS (SELECT 1 FROM quotes other JOIN quote_deliveries sibling ON sibling.quote_id=other.id
    WHERE other.enquiry_id=e.id AND (sibling.status='accepted' OR
      (other.revision_of IS NOT NULL AND sibling.status IN ('sending','uncertain'))))
  AND NOT EXISTS (SELECT 1 FROM quote_reminders r WHERE r.quote_id=q.id)`;

function reminderMessage(quote: Candidate, config: QuoteMailSettings, token: string) {
  const ar = quote.language === 'ar', locale = ar ? 'ar-QA-u-nu-arab' : 'en-GB';
  const items = JSON.parse(quote.items) as {quantity: number; price: number}[];
  const minor = items.reduce((sum, item) => sum + Math.round(item.quantity * Math.round(item.price * 100)), quote.delivery_minor);
  const total = new Intl.NumberFormat(locale, {style:'currency', currency:'QAR', currencyDisplay:ar ? 'symbol' : 'code'}).format(minor / 100);
  const deadline = new Intl.DateTimeFormat(locale, {calendar:'gregory', timeZone:'Asia/Qatar', dateStyle:'full', timeStyle:'short'}).format(quote.expires_at);
  const link = config.base + '/site/quote.html#' + token;
  return {
    to: quote.email,
    subject: ar ? 'تذكير بقرب انتهاء عرض السعر من ' + config.name : 'Your quote from ' + config.name + ' expires soon',
    text: ar ? `مرحباً ${quote.name}،\n\nعرض السعر رقم ${quote.id} بإجمالي ${total} بانتظار ردّك.\nينتهي العرض في ${deadline} بتوقيت الدوحة.\n\nيمكنك مراجعة العرض والموافقة عليه أو طلب تعديل عبر الرابط التالي.\n${link}\n\n${config.name}` :
      `Hello ${quote.name},\n\nYour quote ${quote.id} for ${total} is awaiting your response.\nIt expires on ${deadline} (Doha time).\n\nUse this link to review the quote, approve it or request changes.\n${link}\n\n${config.name}`
  };
}

export async function processQuoteReminders(db: D1Database, config: QuoteMailSettings, now: number): Promise<Totals> {
  // A stopped worker may have handed mail to the gateway. Preserve the one-send guarantee.
  const stale = await db.prepare("UPDATE quote_reminders SET status='uncertain' WHERE status='sending' AND attempted_at<?")
    .bind(now - 15 * 60 * 1000).run();
  const totals = {sent: 0, uncertain: stale.meta.changes, skipped: 0, more: false};
  const candidates = await db.prepare(`SELECT q.id,e.email,e.name,q.items,q.language,q.delivery_minor,d.expires_at
    ${sources} WHERE ${eligible} ORDER BY d.expires_at,q.id LIMIT ?`)
    .bind(now, now + reminderWindow, batchSize + 1).all<Candidate>();
  totals.more = candidates.results.length > batchSize;
  for (const quote of candidates.results.slice(0, batchSize)) {
    const token = newQuoteToken(), hash = await tokenHash(token);
    const message = reminderMessage(quote, config, token);
    const check = Date.now();
    // Recheck immediately before dispatch. Only one concurrent run can claim this quote.
    const claim = await db.prepare(`INSERT INTO quote_reminders (quote_id,token_hash,status,attempted_at)
      SELECT q.id,?,'sending',? ${sources} WHERE q.id=? AND ${eligible} ON CONFLICT(quote_id) DO NOTHING`)
      .bind(hash, check, quote.id, check, check + reminderWindow).run();
    if (!claim.meta.changes) { totals.skipped++; continue; }
    if (Date.now() >= quote.expires_at) {
      await db.prepare("DELETE FROM quote_reminders WHERE quote_id=? AND status='sending' AND token_hash=?").bind(quote.id, hash).run();
      totals.skipped++;
      continue;
    }
    let providerId: string;
    try {
      providerId = await deliverQuoteMail(config, 'quote-reminder/' + quote.id, message);
    } catch {
      await db.prepare("UPDATE quote_reminders SET status='uncertain' WHERE quote_id=? AND status='sending'").bind(quote.id).run();
      totals.uncertain++;
      continue;
    }
    await db.prepare("UPDATE quote_reminders SET status='sent',sent_at=?,provider_id=? WHERE quote_id=? AND status='sending'")
      .bind(Date.now(), providerId, quote.id).run();
    totals.sent++;
  }
  return totals;
}

export async function recordReminderRun(db: D1Database, checked: number, status: string, result: Totals) {
  await db.prepare(`INSERT INTO quote_reminder_runs (id,checked_at,status,sent,uncertain) VALUES (1,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET checked_at=excluded.checked_at,status=excluded.status,sent=excluded.sent,uncertain=excluded.uncertain
    WHERE excluded.checked_at>=quote_reminder_runs.checked_at`).bind(checked,status,result.sent,result.uncertain).run();
}
export const lastReminderRun = (db: D1Database) => db.prepare('SELECT checked_at,status,sent,uncertain FROM quote_reminder_runs WHERE id=1').first();
