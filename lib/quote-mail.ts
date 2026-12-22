export type QuoteMailEnvironment = {
  RESEND_API_KEY?: string;
  QUOTE_DELIVERY_ENABLED?: string;
  QUOTE_CUSTOMER_ACCESS_READY?: string;
  QUOTE_EMAIL_GATEWAY_URL?: string;
  QUOTE_EMAIL_GATEWAY_KEY?: string;
  QUOTE_FROM_EMAIL?: string;
  QUOTE_CUSTOMER_BASE_URL?: string;
  QUOTE_BUSINESS_NAME?: string;
  QUOTE_DELIVERY_TEST_MODE?: string;
  QUOTE_REMINDER_RUN_KEY?: string;
};
export type QuoteMailSettings = {gateway: string; base: string; key: string; from: string; name: string};
export type Mail = {to: string; subject: string; text: string; html?:string; headers?:Record<string,string>};
const resendEndpoint = 'https://api.resend.com/emails';

export function studioMailSettings(request: Request, c: QuoteMailEnvironment): QuoteMailSettings | null {
  if (c.QUOTE_DELIVERY_ENABLED !== 'true' || !/^\S+@\S+\.\S+$/.test(c.QUOTE_FROM_EMAIL || '')) return null;
  try {
    const gateway = new URL(c.QUOTE_EMAIL_GATEWAY_URL || resendEndpoint);
    // Never forward the domain's sending credential to a configurable gateway.
    const key = gateway.href === resendEndpoint ? c.RESEND_API_KEY : c.QUOTE_EMAIL_GATEWAY_KEY;
    if (!key) return null;
    const base = new URL(c.QUOTE_CUSTOMER_BASE_URL || '');
    const origin = new URL(request.url);
    const loopback = (host: string) => ['localhost', '127.0.0.1'].includes(host);
    const localTest = c.QUOTE_DELIVERY_TEST_MODE === 'true' && loopback(origin.hostname) &&
      loopback(gateway.hostname) && gateway.protocol === 'http:' && base.protocol === 'http:';
    const privateHost = /^(localhost|.*\.localhost|.*\.local|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(gateway.hostname);
    if (base.origin !== origin.origin || gateway.username || gateway.password ||
        (!localTest && (gateway.protocol !== 'https:' || privateHost || base.protocol !== 'https:'))) return null;
    return {gateway: gateway.href, base: base.origin, key,
      from: c.QUOTE_FROM_EMAIL!, name: (c.QUOTE_BUSINESS_NAME || 'Dukaan').slice(0, 100)};
  } catch {
    return null;
  }
}

export function quoteMailSettings(request: Request, c: QuoteMailEnvironment): QuoteMailSettings | null {
  return c.QUOTE_CUSTOMER_ACCESS_READY === 'true' ? studioMailSettings(request,c) : null;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
export const tokenHash = async (token: string) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
export const newQuoteToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));

export class MailNotAccepted extends Error {}

type GatewayReceipt = {status?: string; idempotency_key?: string; message_id?: string};
function acceptedId(receipt: GatewayReceipt | null) {
  return receipt?.status === 'accepted' && typeof receipt.message_id === 'string' && receipt.message_id
    ? receipt.message_id.slice(0, 200) : null;
}

export async function lookupQuoteMail(config: QuoteMailSettings, key: string) {
  // Resend retrieves mail by provider ID. No receipt means no automatic retry.
  if (config.gateway === resendEndpoint) return {status:'unknown'} as const;
  const url = new URL(config.gateway);
  url.searchParams.set('idempotency_key', key);
  try {
    const response = await fetch(url,{method:'GET', redirect:'manual', cache:'no-store', signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer ' + config.key, 'Idempotency-Key':key}});
    if (!response.ok) return {status:'unknown'} as const;
    const receipt = await response.json() as GatewayReceipt | null;
    if (receipt?.idempotency_key !== key) return {status:'unknown'} as const;
    const id = acceptedId(receipt);
    if (id) return {status:'accepted', id} as const;
    if (receipt.status === 'not_accepted') return {status:'not_accepted'} as const;
  } catch { /* The absence of an authoritative receipt does not prove non-delivery. */ }
  return {status:'unknown'} as const;
}

export async function sendViaResend(key: string, from: string, idempotencyKey: string, mail: Mail) {
  const result = await fetch(resendEndpoint, {
    // Workers supports manual redirects. Treat any 3xx as unconfirmed and
    // never follow a redirect with the sending credential.
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + key, 'Idempotency-Key': idempotencyKey},
    body: JSON.stringify({from, to: [mail.to], subject: mail.subject, text: mail.text,html:mail.html,headers:mail.headers})
  });
  if ([400, 401, 403, 422, 429].includes(result.status)) throw new MailNotAccepted('Resend rejected the message');
  if (result.ok) {
    const receipt = await result.json() as {id?: unknown} | null;
    if (typeof receipt?.id === 'string' && receipt.id.trim()) return receipt.id.slice(0, 200);
  }
  throw new Error('Resend acceptance unconfirmed');
}

export async function deliverQuoteMail(config: QuoteMailSettings, idempotencyKey: string, mail: Mail) {
  if (config.gateway === resendEndpoint) return sendViaResend(config.key, config.from, idempotencyKey, mail);
  const result = await fetch(config.gateway, {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + config.key, 'Idempotency-Key': idempotencyKey},
    body: JSON.stringify({from: config.from, ...mail, idempotency_key: idempotencyKey})
  });
  const receipt = await result.json() as GatewayReceipt | null;
  const id = acceptedId(receipt);
  if (result.ok && id && (receipt?.idempotency_key === undefined || receipt.idempotency_key === idempotencyKey)) return id;
  if ((result.ok || result.status === 422 || result.status === 429) && receipt?.status === 'not_accepted' &&
      receipt.idempotency_key === idempotencyKey) throw new MailNotAccepted('Gateway confirmed non-delivery');
  throw new Error('Mail gateway acceptance unconfirmed');
}
