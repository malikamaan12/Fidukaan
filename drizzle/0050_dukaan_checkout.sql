CREATE TABLE dukaan_checkout (
  purchase TEXT PRIMARY KEY NOT NULL, attempt TEXT UNIQUE NOT NULL, total INTEGER NOT NULL,
  merchant TEXT NOT NULL, charge TEXT UNIQUE, method TEXT NOT NULL DEFAULT 'tap',
  submitted_ref TEXT, checked_by TEXT, started_at INTEGER NOT NULL, captured_at INTEGER
);
--> statement-breakpoint
ALTER TABLE vendor_products ADD COLUMN brand_reviewed INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE vendor_products SET state='pending', revision=revision+1 WHERE state='approved';
