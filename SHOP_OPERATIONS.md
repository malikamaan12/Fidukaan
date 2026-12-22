# Shop records and original artwork

## Offers and discounts

Open [Team workspace → Offers & discounts](https://fidukaan.fidukaan.workers.dev/site/#/admin/offers). Choose an example or **New offer**, add English and Arabic titles and check the price simulator. Examples are inactive until published. The simulator tests one eligible product against the current rule in isolation. The shop compares all qualifying rules.

* Choose percentage, fixed QAR, spend tiers, per-product quantity tiers, buy X/get Y, or first order free. Spend thresholds include eligible merchandise at current catalogue prices and optionally setup. QAR 100 at 10% and QAR 200 at 25% use the highest reached tier. Quantity breaks combine designs of the same SKU. Multi-buy discounts apply to the lowest priced pieces in a qualifying set. Both quantity methods exclude setup.
* For a delivery-only first order, enter a positive delivery fee. The promotion covers all priced items, setup and gift packing. Set a maximum eligible bag value to control exposure. An empty or zero maximum allows a bag of any value. A bag above the maximum loses the entire offer. Check the total request limit before publishing.
* Target products, collections or the whole priced shop. Bespoke services, quote-only prints and coming-soon items do not qualify. The largest eligible saving applies once per bag. Discounts do not stack. Use a private code to hide a deal until a customer enters it. General limits and one-per-email limits count saved requests, including pending and declined quotes. Retrying the same request returns the original receipt.
* Registration uses a single-use email link or backup code sent by Resend. Customers have ten minutes and five attempts. The session cookie lasts 30 days. For first orders the shop checks the verified address against earlier approvals and outstanding first-order discounts. Gmail aliases count as one address. Email checks cannot prevent the use of unrelated accounts.
* Members can share their personal link from **View offers**. A new member must join through the link before their first approved order. Choose a number of distinct referred friends and either verified registrations or approved orders. Order rewards count friends who request a quote while signed in and approve it. These totals use lifetime qualifying referrals. A separate invited-member campaign can reward the friend. Sharing alone earns no credit.
* For affiliate campaigns, use **Partner accounts** to manage partners and their rates. Active partners can copy their shop and product links. A shopper's partner code is checked again at submission. The commission estimate reflects the discounted value.
* Set an optional date range, weekdays and hours in Doha time. The start is inclusive and the end exclusive. Overnight hours belong to the starting weekday. Choose ticker, popup, both or bag only. Popups appear once per browser tab for that published revision on the home or catalogue page.
* **Save as draft** keeps a rule offline. **Publish** follows its schedule. **Freeze** stops new uses, **Resume** retains the schedule and usage, and **Duplicate** starts a separate offer. Deletion removes the rule. Existing requests retain their discount. An open shopping tab refreshes within a minute and at schedule boundaries. The server checks eligibility again when the request arrives and asks for review if the discount has changed.
* The quote includes a separate saved credit. The delivery-only offer locks the fee and requires all other costs to match the credit. The shop continues to collect quote requests for studio approval.

## Member records and email campaigns

Registration asks for a name and email. One private link or its eight-digit backup code verifies the same request. Both expire after ten minutes, five attempts or one successful use. The separate news and offers checkbox is optional. Members can change their preference in the offer panel or unsubscribe from a marketing email. An order or sign-in email still works after opting out.

In **Email marketing**, filter the member directory by name, email or status. Export downloads the current page of up to 40 records. Treat that file as confidential. **Block marketing** permanently suppresses a member and cancels pending messages for that address. Registration alone excludes a member from campaigns until they opt in.

Choose a starter design or create a reusable template. Use **Use a copy** to make a campaign from a saved template. Choose a language and audience, use `{{name}}` for personalisation, and link to a shop path such as `/p/falcon-wall-projection-lamp?lang=en`. Preview and save. The test action sends the saved version only to the studio mailbox. A campaign requires separate confirmation under **Review & schedule**. A blank time requests the next available run. Scheduled times use Doha local time.

The scheduled Worker processes up to eight recipients per minute. It selects eligible members at launch and checks their consent again before each send. Cancel a scheduled release to return it to drafts. Pause, resume or cancel a campaign in progress. A message already in flight may still go out. Acceptance by Resend does not confirm inbox delivery. Check unconfirmed sends in Resend before considering another campaign.

## Visitor activity

Use **Shop activity** for the date range, funnel and CSV. Aggregate counts include repeated actions. Visitor and session metrics cover consenting browsers for the past 90 days. A 30-minute idle period ends a session. A single page without a second event or ten seconds of engagement counts as a bounce. Seven-day retention requires seven full days of observation. A visitor who returns using a different device may count twice.

Quote conversion counts a successful quote request. Direct custom enquiries can bypass the bag. Use approvals separately to assess which enquiries progress. Neither measure confirms payment.

## Shop availability

Open **Team workspace → Product catalogue → Shop availability**. Each switch saves immediately. Use the collection switches to open or close ordering, then use **Individual item** to pause or restore a specific listing. These changes require no deployment.

The shop starts with only **3D prints** open. A visible product can be ordered if at least one of its collections is open and it is enabled for open collections. An item pause applies everywhere, including after a collection reopens. The product editor’s visibility setting still controls whether a listing appears at all.

Closed listings show **Coming soon** in English and **قريبًا** in Arabic. An old bag can be edited, but customers must remove closed items before requesting a quote. Existing enquiries and receipts stay intact. Gift boxes follow **Custom gifts**. The model builder follows **3D prints**.

## Finding an enquiry

Open the owner workspace and search by customer, email or full enquiry reference. Service and status filters apply to the entire archive. The result count shows all matches and the total size of the archive. Next and Previous use the same creation boundary and expiry time so new submissions do not shift an ongoing search. Clear the filters or reload to include new arrivals. Team access continues to use the configured studio owner.

## Refunded referral commissions

In the partner account, expand the original confirmed earning under **Payouts and earnings history**. Enter the revised total commission in QAR and a reason suitable for the partner to read. Zero fully reverses that commission. A later adjustment can reinstate it up to the original confirmed amount. Each correction records the original entry, signed difference, new commission, actor and time. The partner sees the reason and the amount. Original sales and paid transfers remain in the ledger.

Open payout reservations stay protected. Review or decline the relevant request through its normal workflow before entering a correction that would consume its reserve. If a completed payout exceeds the corrected entitlement, the dashboard shows the overpayment and zero available to withdraw. Later earnings offset the overpayment. Recording an adjustment performs no bank transfer.

## Removing originals from one enquiry

1. Locate the named enquiry. Review its quote and production history. If the customer withdrew, close the enquiry and any outstanding quotes. If a tracked job was fulfilled, mark it completed through its normal production stages. For an accepted service without a production tracker, staff must separately verify fulfilment.
2. Open **Original artwork and retention**. Check the full enquiry reference, the job and the request to remove the files. Leave the originals in place while staff review whether they are needed.
3. Type the exact reference and confirm permanent removal. This detaches the enquiry’s private storage key in D1, removes the direct upload or all original uploads under its dedicated shop-bag prefix in R2, and records the owner and time. An interrupted removal is shown as pending and can be retried for the same enquiry.
4. Reopen the panel to verify the recorded erasure time. For future work that needs files, ask the customer to open a new enquiry and supply new originals.

The scope is uploaded source files. Contact and enquiry details, saved design specifications and descriptive names, quote amounts, stock movements and partner transactions are retained. Downloaded copies, a customer’s device and platform backups are outside this operation. Set business retention periods and access to backups against the studio’s actual platform configuration.

## Restore review

Keep an access-controlled record of erasure references and dates that remains available when an older backup is restored.

Practise recovery using an isolated database and bucket with sample enquiries. Restore both from the same recovery point and keep outbound mail disabled during the rehearsal. Check a known receipt, an approved quote and its stock movement, a paid partner transfer, and a test artwork download. Reconcile the restored data against the most recent erasure ledger before making restored artwork available. A backup taken before an erasure can contain both the original and its old private key. Reapply confirmed erasures in the isolated copy, including its bucket, and verify the affected downloads are unavailable. Record the recovery point, checks and owner approval before directing traffic to a restored environment.

To rehearse the sample workflow after a build, run `python -B tests/shop-operations-regression.py --output outputs/release-81/ops/checks.json`. The suite uses Chrome, Python Playwright and Pillow. It starts two disposable loopback workers, verifies recovery against the second worker, and writes aggregate results. A Windows sandbox that restricts the system process-cleanup tool uses the Python `psutil` package to close the fixture’s own child processes.
