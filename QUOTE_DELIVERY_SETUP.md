# Quote and payout email delivery

The storefront is public. Customer quote sending stays disabled until delivery and customer access are explicitly configured. Never mark the customer-access flag ready while recipients cannot open the quote page. Do not use production customer details for local tests.

For Resend, use the encrypted `RESEND_API_KEY` with sending access to
`fidukaan.com`, set `QUOTE_FROM_EMAIL` to `info@fidukaan.com` and leave
the custom gateway URL and key unset. The base URL and enablement flags below
still apply. A Resend response must contain a provider message ID. If acceptance
is uncertain, check the Resend log manually before any further action.
The API cannot look up a lost receipt by idempotency key. Studio enquiry
notifications are independent of these flags.

The provider-neutral HTTPS gateway contract accepts POST JSON `{from,to,subject,text,idempotency_key}` with an Authorization bearer token and Idempotency-Key header. A successful response must be JSON `{ "status": "accepted", "message_id": "..." }`. Provider acceptance is not proof of inbox delivery. The gateway must enforce idempotency for each quote and reminder key, including concurrent requests, until the approval link expires. A timeout or ambiguous response leaves the handoff unconfirmed.

Configure the verified sender and gateway in the Sites environment controls. Enable customer quote approvals when the intended recipients can open their links.

- `QUOTE_EMAIL_GATEWAY_URL`: HTTPS gateway endpoint.
- `QUOTE_EMAIL_GATEWAY_KEY`: gateway bearer token, stored as a secret.
- `QUOTE_FROM_EMAIL`: verified sender address.
- `QUOTE_BUSINESS_NAME`: real business name to appear in messages (optional while testing).
- `QUOTE_CUSTOMER_BASE_URL`: same origin as the site address used by the owner and customer.
- `QUOTE_CUSTOMER_ACCESS_READY`: `true` only when recipients can open approval links.
- Set `QUOTE_DELIVERY_ENABLED` to `true` to use the verified mail transport. Quote delivery additionally requires `QUOTE_CUSTOMER_ACCESS_READY`.

The site must be accessible to intended customers for approval links to work. This may require a separately authorized change to its current private audience. The owner-only admin API remains independently authorized.

Each quote can be sent once. The link contains a 256-bit token in the URL fragment; only a hash is stored, and it expires after 30 days or the quote validity date, whichever is sooner. Only the link holder can view and respond. An approval or decline is recorded once, updating the quote and enquiry. The business name, terms and email template must be reviewed before real use.

`QUOTE_DELIVERY_TEST_MODE` is restricted in code to localhost requests and a localhost mock gateway. Never set it in production.

## Expiry reminders

The linked Sites schedule checks hourly. Each issued quote is eligible once in its final 48 hours while the original delivery and enquiry are still open. The email uses the quote's language, QAR total and Doha deadline. Its link has the same permissions and deadline as the original. Only hashes of these links are stored. This also covers offers sent before reminders were introduced. The enquiry dashboard tracks scheduled reminders, sends in progress, confirmed sends, confirmed failures and outstanding receipts. It has service filters, paginated quote-level records and timestamps in Doha time.

The updater uses the same sender, gateway and customer-access settings as quote delivery. While email delivery is disabled it records a check and sends zero messages. A reminder has a stable gateway idempotency key per quote. A rejection is definitive only when the authenticated gateway replies with JSON `{"status":"not_accepted","idempotency_key":"<key>"}` on HTTP 2xx, 422 or 429. This confirms that the attempt did not and will not deliver a message. Generic errors, timeouts and interrupted attempts remain pending confirmation.

In Pending, **Check delivery** makes a read-only GET to the configured gateway with the original key in the `idempotency_key` query parameter and `Idempotency-Key` header. An HTTP 2xx reply must echo the same key. The accepted result includes `status: "accepted"` and the original `message_id`. A definitive `not_accepted` result from the original gateway moves the record to Failed. Missing, mismatched and unavailable receipts stay pending.

In Failed, **Retry reminder** rechecks quote eligibility and claims the displayed attempt number before contacting the gateway. It repeats the exact original message, recipient, approval link and idempotency key. The stored template omits the secret part of the link. The server reproduces it with the Site's reminder key and checks its hash. Confirmed sends discard the template. The original gateway credentials and sender are required for replay. Older unconfirmed attempts can be matched to an accepted receipt, while retries require a recorded replay template. The hourly schedule handles the first attempt only.

### Payout notifications

A payout request creates a notification for the studio administrator. Approval, decline and recorded payment create notifications for the partner’s verified account email. Both dashboards can display and mark their own notifications as read. New events capture the amount, available balance, held amount and total paid in QAR when the change commits.

Each event produces one email containing English and Arabic, using the existing verified sender and gateway. Payout messages link to the private partner dashboards. On the two production hosts, `PAYOUT_DELIVERY_ENABLED=true` uses DUKAAN’s existing Resend sender. Set it to `false` to pause payout emails. Installations without that flag continue to use `QUOTE_DELIVERY_ENABLED` and the configured gateway. With delivery disabled, the dashboard notification is available immediately and the email stays queued.

The gateway must deduplicate `payout/<request-id>/<event>` for the lifetime of the notification and support receipt lookups for that key. Payout actions attempt delivery immediately. The existing hourly maintenance run also processes queued notices, checks uncertain receipts and retries confirmed non-deliveries. Retries use the original key and message. The local `--payout-notices` test exercises the gateway and counts actual deliveries in the test inbox.

### Running the linked schedule

1. Retrieve the linked Site with Sites `get_site` and open its current source revision using the Sites source helper.
2. Run `node scripts/run-quote-reminders.mjs` from that checkout. Pass a single-line JSON object containing only `id`, `current_live_url` and `siwc_bypass_bearer_token` from that same Site using hidden stdin. Keep the credential in memory. The runner posts to the Site, drains due batches and reads the saved check. It prints counts only. A disabled-delivery result is expected until a sender and customer access are configured.
3. The runner authenticates to Sites with its service credential and separately to the job with a scoped HMAC. Runtime secret `QUOTE_REMINDER_RUN_KEY` holds the hex HMAC-SHA256 of the UTF-8 message `dukaan:quote-reminders:v1` with the current Site service token as key. Set it through Sites environment controls when first enabling the schedule or rotating that token. Never store either value in the repository or schedule prompt.

The integration test `python -B tests/tide-quote-flow.py --quote-reminders` uses a disposable local database and inbox with sample contacts only.
