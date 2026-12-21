import { sendViaResend } from './quote-mail';

const inbox = 'info@fidukaan.com';
const admin = 'https://fidukaan.fidukaan.workers.dev/site/#/admin';
const reference = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// Both the shop and the contact form return 201 for a new D1 record and 200
// when replaying an existing receipt. Only the receipt ID leaves the Worker.
export function notifyStudio(request: Request, response: Response, env: Cloudflare.Env, ctx: Pick<ExecutionContext, 'waitUntil'>) {
  const key = env.RESEND_API_KEY;
  if (!key || request.method !== 'POST' || response.status !== 201) return;
  const url = new URL(request.url);
  if (url.pathname !== '/api/enquiries' || !['https://fidukaan.com', 'https://www.fidukaan.com'].includes(url.origin)) return;
  const receipt = response.clone();
  ctx.waitUntil((async () => {
    const { id } = await receipt.json() as {id?: string};
    if (typeof id !== 'string' || !reference.test(id)) return;
    const client = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (env.ENQUIRY_MAIL_LIMIT && !(await env.ENQUIRY_MAIL_LIMIT.limit({key: client})).success) {
      console.warn('Dukaan enquiry saved. Studio email rate limited.');
      return;
    }
    await sendViaResend(key, 'Dukaan <' + inbox + '>', 'enquiry/' + id, {
      to: inbox,
      subject: 'New Dukaan enquiry · ' + id.slice(0, 8).toUpperCase(),
      text: [
        'A new enquiry is ready to review on fidukaan.com.',
        'Reference ' + id,
        '',
        'استلم دكان استفسارًا جديدًا. افتح لوحة الإدارة لمراجعة التفاصيل.',
        '', admin
      ].join('\n')
    });
  })().catch(() => {
    // A provider outage must never turn a saved enquiry into a failed checkout.
    console.error('Dukaan enquiry saved. Studio email could not be confirmed.');
  }));
}
