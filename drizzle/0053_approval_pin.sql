-- Generate a private key per installation, never in source or browser assets.
CREATE TABLE approval_secret (
  id INTEGER PRIMARY KEY CHECK(id=1),
  secret TEXT NOT NULL
);
--> statement-breakpoint
INSERT INTO approval_secret(id,secret) VALUES(1,hex(randomblob(32)));
--> statement-breakpoint
ALTER TABLE approval_orders ADD COLUMN link_nonce TEXT;
--> statement-breakpoint
ALTER TABLE approval_orders ADD COLUMN pin_nonce TEXT;
--> statement-breakpoint
ALTER TABLE approval_orders ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE approval_orders ADD COLUMN reset_at INTEGER NOT NULL DEFAULT 0;
