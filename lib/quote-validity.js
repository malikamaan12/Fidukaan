const day = 24 * 60 * 60 * 1000;

// A calendar validity date includes that entire day in Doha. Stored delivery deadlines are absolute.
export function quoteExpiry(validUntil, sentAt) {
  const linkLimit = sentAt + 30 * day;
  if (!validUntil) return linkLimit;
  const endOfDay = Date.parse(validUntil + 'T00:00:00+03:00') + day;
  return Math.min(linkLimit, endOfDay);
}

export function deliveryState(status, expiresAt, now) {
  return status === 'sent' && Number.isFinite(expiresAt) && expiresAt <= now ? 'expired' : status;
}

export function isFreshOffer(parentStatus, parentDelivery, parentExpiry, now) {
  const status = deliveryState(parentDelivery, parentExpiry, now) || parentStatus;
  return status === 'declined' || status === 'expired' || status === 'withdrawn';
}
