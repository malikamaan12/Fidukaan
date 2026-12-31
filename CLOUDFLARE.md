# Fidukaan on GitHub and Cloudflare

The Cloudflare target runs the complete storefront and API on Workers, with D1
for the catalogue and enquiries and R2 for uploads. The existing ChatGPT Sites
deployment remains available and continues to use `npm run build`.

Repository: https://github.com/malikamaan12/Fidukaan

## Live deployment

The production site is [fidukaan.com](https://fidukaan.com). The Cloudflare
zone routes `fidukaan.com/*` and `www.fidukaan.com/*` to the existing Worker.
Open the [team dashboard](https://fidukaan.com/dashboard). The dashboard,
[order approvals](https://fidukaan.com/dashboard/orders) and other team sections
use the main domain and a dedicated username and password. For initial setup
or recovery, click **First time or forgot your password?** and enter the
registered email. Use the emailed private link within 30 minutes. The owner is
the address configured as `ADMIN_EMAIL`. Do not change it to onboard staff.

The owner can add, disable and edit roles under **Team access**. Share the
dashboard login page with the new member. Saving an account does not send mail.
Only registered, active addresses can receive setup links. Each member chooses
a unique username and a password of at least 15 characters.

| Role | Permissions |
| --- | --- |
| Owner | All shop tools and team access management |
| Admin | All shop tools, including orders and inventory |
| Orders | Approval customers, orders, designs, payments, quotations, links and customer PINs |
| Inventory | Chain stock, restocking and inventory reports |

Use **Edit** to change a role or turn off **Allow dashboard access**. Role changes and disabling access revoke existing sessions. Password resets revoke all sessions for that account. Sessions expire after 12 hours. To replace an email address, disable
the old account before adding its replacement. Customer approval PINs remain
separate from staff login codes.

The [Cloudflare backend](https://dash.cloudflare.com/43d5654b45206f34ada4d59918f300f2/workers/services/view/fidukaan/production)
contains the `fidukaan` Worker, the `fidukaan-db` D1 database, and the private
`fidukaan-uploads` R2 bucket. The storefront is public. Staff access uses a server-side session and current role checks. Partners sign in at `/partners` with separate username and password credentials. Staff can create or reset these in `/dashboard/partners`. Cloudflare Access remains available for applications and first-time email onboarding.

## Studio email

Hostinger receives mail for **info@fidukaan.com**. Keep its MX records and
authentication records when updating DNS. Resend handles website sending.
Keep the domain-restricted sending key in the production Worker secret
`RESEND_API_KEY`. Rotate it in Resend and replace the encrypted value in
Cloudflare. Keep the key out of Git, previews and build variables.

On the two public domains a newly saved enquiry sends the studio its reference
and an admin link. Replaying a receipt skips the email. The Worker limits
alerts to five a minute per client at each edge location. If an alert fails
or hits that limit, the enquiry remains available in the admin workspace.
Check Resend's Emails log for delivery and Worker logs for failures.
Customer quote mail retains its own enablement controls. Partner payout events use
the existing Resend sender on both production hosts when `PAYOUT_DELIVERY_ENABLED`
is `true`. Setting it to `false` keeps in-app notices and disables payout email.
The local mail check uses synthetic recipients and intercepts all outgoing requests.

## Account setup

1. Sign in to the Cloudflare account that will own the shop. Create a D1 database
   named `fidukaan-db` and an R2 bucket named `fidukaan-uploads`.
2. Register the `fidukaan` Worker and its public hostname. Use the same name in
   `wrangler.cloudflare.json`. Do not enable authentication for the entire shop.
3. In Cloudflare Zero Trust, create a **self-hosted Access application** for the
   exact `<shop-hostname>/signin-with-chatgpt` path. This compatibility URL is
   retained for partner accounts. The public entry point is `/partners`.
   Keep the original Workers hostname's Access application active while it
   handles partner email onboarding for fidukaan.com. Staff sessions remain separate.
4. Enable the **One-time PIN** login method. Set an **Allow** policy including
   that login method so customers can verify their email to apply as partners.
   This does not grant dashboard privileges. Do not create a Bypass policy for the login path.
5. Set Access cookies to **HttpOnly**, **SameSite Lax**, with **Cookie Path
   Attribute disabled**, so the verified session also reaches `/api/*`.
   The production application uses a six-hour session duration.
6. Copy the Access team URL and application's AUD tag into the build variables
   below. The production administrator is `fidukaan@gmail.com`; ownership was
   verified using the Access email login on 12 December 2026.

The standalone Worker verifies Access signatures, issuer, audience, expiration
and identity claims. Caller-supplied Sites identity headers are always removed.
No shared admin password or API token is included in the repository.

## Connect GitHub for automatic deployment

In **Workers & Pages → fidukaan → Settings → Builds**, connect
`malikamaan12/Fidukaan` and use:

The Cloudflare Workers and Pages GitHub App must include `Fidukaan` under its
selected repositories. This permission was verified during launch; cloning the
public repository alone does not establish the automatic build connection.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Root directory | `/` |
| Node version | `22` or newer supported LTS |
| Build command | `npm run test:cloudflare && npm run build:cloudflare` |
| Deploy command | `npm run deploy:cloudflare` |
| Preview deployments | Disabled until a separate staging database and Access application are configured |

Add these **build variables** in Cloudflare. They are deployment identifiers,
not API credentials. The build copies the three authentication settings into
the Worker's runtime variables.

| Variable | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Account that owns the Worker, D1 database and bucket |
| `CLOUDFLARE_D1_DATABASE_ID` | UUID of `fidukaan-db` |
| `CF_ACCESS_TEAM_DOMAIN` | `https://<your-team>.cloudflareaccess.com` |
| `CF_ACCESS_AUD` | 64-character audience tag of the login application |
| `ADMIN_EMAIL` | `fidukaan@gmail.com` for this production deployment |
| `CLOUDFLARE_R2_BUCKET` | Optional; defaults to `fidukaan-uploads` |

Use Cloudflare's generated build token, with permission to deploy Workers and
apply D1 migrations and use the R2 binding. If using your own token, store it as
a build **secret**, never in a committed file. The deploy command refuses
placeholder bindings or missing authentication configuration, applies pending
D1 migrations, then deploys the built Worker.

## Local verification or CLI deployment

```sh
npm run install:ci
npm run test:cloudflare
npm run build:cloudflare
node scripts/cloudflare.mjs dry-run
node scripts/cloudflare.mjs migrate-local
npm run preview:cloudflare
```

Local preview uses a separate `.wrangler/cloudflare-state` database on
`http://127.0.0.1:8787`. It deliberately has no fake admin identity. A build
without Access settings serves the public catalogue but fails closed for login.

For a real deployment, authenticate Wrangler in your account, provide the build
variables above, rebuild, and run:

```sh
npm run check:cloudflare
npm run deploy:cloudflare
```

## Data and launch verification

On 12 December 2026, all 39 migrations applied successfully to production D1.
The complete public catalogue matched the existing site's 226 products and
taxonomy exactly. A fresh source-data check found no enquiries, quotes, partner
accounts or uploaded catalogue assets to transfer. Seven historical activity
records and one reminder-run record were copied to the new database; the copy
preserved any newer activity counts. The SQL backup remains in ignored
`outputs/cloudflare-operational-backup-2026-12-12.sql`, outside GitHub.

Production checks passed for the public homepage, English and Arabic shop pages,
catalogue parity, combined category/price filters and clearing filters. The
quote bag passed adding an item, changing quantity with one setup charge, and
removing the test item. Owner
sign-in opened the admin workspace with `fidukaan@gmail.com`. Anonymous admin
API requests, including requests with spoofed identity headers, returned 403;
anonymous partner API requests returned 401. The public shop remained reachable
without login. The build passed all seven Cloudflare authentication tests.

After future changes, also check the quote bag, a clearly labelled test enquiry
and artwork upload as appropriate. Use
`/signin-with-chatgpt?return_to=%2Fsite%2F%23%2Fadmin` for admin sign-in and
`/signout-with-chatgpt` to end the Access session. Keep runtime and build
`ADMIN_EMAIL` values aligned when transferring shop administration.

Customer quote email delivery was not configured on the original site. Its
gateway and mail credentials must be configured separately before enabling
delivery. Keep any mail gateway key or reminder-run key in Worker secrets.

References: [Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/),
[Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/),
[Access cookie settings](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/).
