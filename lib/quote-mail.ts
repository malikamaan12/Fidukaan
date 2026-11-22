export type QuoteMailEnvironment = {
  QUOTE_DELIVERY_ENABLED?: string;
  QUOTE_CUSTOMER_ACCESS_READY?: string;
  QUOTE_EMAIL_GATEWAY_URL?: string;
  QUOTE_EMAIL_GATEWAY_KEY?: string;
  QUOTE_FROM_EMAIL?: string;
  QUOTE_CUSTOMER_BASE_URL?: string;
  QUOTE_BUSINESS_NAME?: string;
  QUOTE_DELIVERY_TEST_MODE?: string;
};
export type QuoteMailSettings = {gateway: string; base: string; key: string; from: string; name: string};
type Mail = {to: string; subject: string; text: string};

export function quoteMailSettings(request: Request, c: QuoteMailEnvironment): QuoteMailSettings | null {
  if (c.QUOTE_DELIVERY_ENABLED !== 'true' || c.QUOTE_CUSTOMER_ACCESS_READY !== 'true' ||
      !c.QUOTE_EMAIL_GATEWAY_KEY || !/^\S+@\S+\.\S+$/.test(c.QUOTE_FROM_EMAIL || '')) return null;
  try {
    const gateway = new URL(c.QUOTE_EMAIL_GATEWAY_URL || '');
    const base = new URL(c.QUOTE_CUSTOMER_BASE_URL || '');
    const origin = new URL(request.url);
    const loopback = (host: string) => ['localhost', '127.0.0.1'].includes(host);
    const localTest = c.QUOTE_DELIVERY_TEST_MODE === 'true' && loopback(origin.hostname) &&
      loopback(gateway.hostname) && gateway.protocol === 'http:' && base.protocol === 'http:';
    const privateHost = /^(localhost|.*\.localhost|.*\.local|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(gateway.hostname);
    if (base.origin !== origin.origin || gateway.username || gateway.password ||
        (!localTest && (gateway.protocol !== 'https:' || privateHost || base.protocol !== 'https:'))) return null;
    return {gateway: gateway.href, base: base.origin, key: c.QUOTE_EMAIL_GATEWAY_KEY,
      from: c.QUOTE_FROM_EMAIL!, name: (c.QUOTE_BUSINESS_NAME || 'Dukaan').slice(0, 100)};
  } catch {
    return null;
  }
}

const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
export const tokenHash = async (token: string) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
export const newQuoteToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));

export async function deliverQuoteMail(config: QuoteMailSettings, idempotencyKey: string, mail: Mail) {
  const result = await fetch(config.gateway, {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + config.key, 'Idempotency-Key': idempotencyKey},
    body: JSON.stringify({from: config.from, ...mail, idempotency_key: idempotencyKey})
  });
  const receipt = await result.json() as {status?: string; message_id?: string} | null;
  if (!result.ok || receipt?.status !== 'accepted' || typeof receipt.message_id !== 'string' || !receipt.message_id) {
    throw new Error('Mail gateway acceptance unconfirmed');
  }
  return receipt.message_id.slice(0, 200);
}
