# The Studio — server-backed website

The public-facing site is in `public/site`; the Next API routes provide persistent enquiry and quote storage through Sites D1 and R2. The team dashboard is at `#/admin` and server-side authorization requires the signed-in email to match the `ADMIN_EMAIL` runtime secret. Keep the Site owner-private until a public customer access and abuse-prevention plan is approved and tested.

The gift builder and 3D viewer are illustrative. The gift product options are placeholders; no prices or manufacturing checks are inferred. STL, OBJ and self-contained GLB files are previewed in the browser using pinned Three.js modules from esm.sh; files up to 10 MB may be attached to an enquiry. Quotes are saved as QAR drafts and can be printed; no automatic sending, payments or customer acceptance is implemented.

Run `npm run db:generate` after schema edits; apply the generated migrations through the Sites deployment workflow. Keep ADMIN_EMAIL in runtime secrets, not source control. `npm run build` builds the site. Do not collect real customer information before validating hosted storage, access controls, retention, and launch configuration.
