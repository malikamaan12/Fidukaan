# Fidukaan on GitHub and Cloudflare

The Cloudflare target runs the complete storefront and API on Workers, with D1
for the catalogue and enquiries and R2 for uploads. The existing ChatGPT Sites
deployment remains available and continues to use `npm run build`.

Repository: https://github.com/malikamaan12/Fidukaan

## Account setup

1. Sign in to the Cloudflare account that will own the shop. Create a D1 database
   named `fidukaan-db` and an R2 bucket named `fidukaan-uploads`.
2. Register the `fidukaan` Worker and its public hostname. Use the same name in
   `wrangler.cloudflare.json`. Do not enable authentication for the entire shop.
3. In Cloudflare Zero Trust, create a **self-hosted Access application** for the
   exact `<shop-hostname>/signin-with-chatgpt` path. This compatibility URL is
   retained so existing admin and partner links continue to work.
4. Enable the **One-time PIN** login method. Set an **Allow** policy including
   that login method so customers can verify their email to apply as partners.
   This only permits sign-in; the application separately restricts admin
   privileges to `ADMIN_EMAIL`. Do not create a Bypass policy for the login path.
5. Set Access cookies to **HttpOnly**, **SameSite Lax**, with **Cookie Path
   Attribute disabled**, so the verified session also reaches `/api/*`.
   Use a short application session duration, such as 8 hours.
6. Copy the Access team URL and application's AUD tag into the build variables
   below. The proposed admin email is `e3qatar@gmail.com`; verify ownership using
   the Access email login when the deployment is ready.

The standalone Worker verifies Access signatures, issuer, audience, expiration
and identity claims. Caller-supplied Sites identity headers are always removed.
No shared admin password or API token is included in the repository.

## Connect GitHub for automatic deployment

In **Workers & Pages → fidukaan → Settings → Builds**, connect
`malikamaan12/Fidukaan` and use:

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
| `ADMIN_EMAIL` | Verified shop administrator's email |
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

At preparation time the published site had no enquiries, quotes, partner
accounts or uploaded catalogue assets. All 39 migrations applied successfully
to a fresh local D1 database, and its complete public catalogue matched the
published site's 226 products and taxonomy exactly. Recheck for new submissions
before switching traffic. Historical activity counters and the reminder-run
record need a separate copy if they should carry over; migrations do not copy
operational data from Sites. A local migration snapshot of those eight records
is saved in ignored `outputs/cloudflare-operational-backup.sql`; refresh it
before launch and import it into the new database only. It is not published to
GitHub.

After deployment verify English and Arabic catalogue pages, product filters,
the quote bag, a test enquiry, an upload, and owner sign-in. `/api/admin` must
return 403 for anonymous requests. The public hostname must remain reachable
without login. Use `/signin-with-chatgpt?return_to=%2Fsite%2F%23%2Fadmin` for
the admin sign-in and `/signout-with-chatgpt` to end the Access session.

Customer quote email delivery was not configured on the original site. Its
gateway and mail credentials must be configured separately before enabling
delivery. Keep any mail gateway key or reminder-run key in Worker secrets.

References: [Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/),
[Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/),
[Access cookie settings](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/).
