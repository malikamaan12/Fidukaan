# Shop records and original artwork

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
