# Quote delivery setup

The site remains owner-private and quote sending stays disabled until a real delivery provider is chosen and customer access is explicitly configured. Never mark the customer-access flag ready while recipients cannot open the quote page. Do not use production customer details for local tests.

The provider-neutral HTTPS gateway contract accepts POST JSON `{from,to,subject,text,idempotency_key}` with an Authorization bearer token and Idempotency-Key header. A successful response must be JSON `{ "status": "accepted", "message_id": "..." }`. Provider acceptance is not proof of inbox delivery. The gateway must implement idempotency. A timeout or ambiguous response is recorded as uncertain and is not automatically retried; check the provider before taking any further action.

Configure these runtime variables via the Sites environment controls only after selecting and validating the provider and customer access:

- `QUOTE_EMAIL_GATEWAY_URL`: HTTPS gateway endpoint.
- `QUOTE_EMAIL_GATEWAY_KEY`: gateway bearer token, stored as a secret.
- `QUOTE_FROM_EMAIL`: verified sender address.
- `QUOTE_BUSINESS_NAME`: real business name to appear in messages (optional while testing).
- `QUOTE_CUSTOMER_BASE_URL`: same origin as the site address used by the owner and customer.
- `QUOTE_CUSTOMER_ACCESS_READY`: `true` only when recipients can open approval links.
- `QUOTE_DELIVERY_ENABLED`: `true` only after the above are verified.

The site must be accessible to intended customers for approval links to work. This may require a separately authorized change to its current private audience. The owner-only admin API remains independently authorized.

Each quote can be sent once. The link contains a 256-bit token in the URL fragment; only a hash is stored, and it expires after 30 days or the quote validity date, whichever is sooner. Only the link holder can view and respond. An approval or decline is recorded once, updating the quote and enquiry. The business name, terms and email template must be reviewed before real use.

`QUOTE_DELIVERY_TEST_MODE` is restricted in code to localhost requests and a localhost mock gateway. Never set it in production.
