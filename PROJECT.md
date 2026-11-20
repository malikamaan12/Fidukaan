# Dukaan — server-backed website

The public-facing site is in `public/site`; the Next API routes provide persistent enquiry and quote storage through Sites D1 and R2. The team dashboard is at `#/admin` and server-side authorization requires the signed-in email to match the `ADMIN_EMAIL` runtime secret. Keep the Site owner-private until a public customer access and abuse-prevention plan is approved and tested.

The gift builder uses placeholder products. Print previews are illustrative and the team reviews manufacturing details. STL, OBJ and self-contained GLB files open in the browser using the site's bundled Three.js loaders. Files up to 10 MB may be attached to an enquiry. The team can save and print QAR quotes. Email delivery and customer approval require a configured delivery gateway and a customer-accessible approval URL.

Run `npm run db:generate` after schema edits; apply the generated migrations through the Sites deployment workflow. Keep ADMIN_EMAIL in runtime secrets, not source control. `npm run build` builds the site. Do not collect real customer information before validating hosted storage, access controls, retention, and launch configuration.
