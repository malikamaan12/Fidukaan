CREATE TABLE vendor_terms (
  partner_id TEXT PRIMARY KEY NOT NULL, fee_bps INTEGER NOT NULL CHECK(fee_bps BETWEEN 0 AND 10000), revision INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE vendor_products (
  id TEXT PRIMARY KEY NOT NULL, partner_id TEXT NOT NULL, sku TEXT NOT NULL,
  name_en TEXT NOT NULL, name_ar TEXT NOT NULL, description_en TEXT NOT NULL, description_ar TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price>0), stock INTEGER NOT NULL CHECK(stock>=0),
  state TEXT NOT NULL, review TEXT NOT NULL, fee_bps INTEGER CHECK(fee_bps BETWEEN 0 AND 10000),
  revision INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX vendor_code ON vendor_products(partner_id,sku);
--> statement-breakpoint
CREATE INDEX vendor_review ON vendor_products(state,updated_at);
--> statement-breakpoint
CREATE TABLE vendor_contacts (
  id TEXT PRIMARY KEY NOT NULL, partner_id TEXT NOT NULL, name TEXT NOT NULL,
  email TEXT NOT NULL, email_key TEXT NOT NULL, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX vendor_contact_key ON vendor_contacts(partner_id,email_key);
--> statement-breakpoint
CREATE TABLE vendor_orders (
  id TEXT PRIMARY KEY NOT NULL, request_key TEXT NOT NULL, source TEXT NOT NULL, partner_id TEXT NOT NULL,
  product_id TEXT, sku TEXT NOT NULL, title TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0),
  unit INTEGER NOT NULL, setup INTEGER NOT NULL, rule TEXT NOT NULL, earning INTEGER NOT NULL,
  customer TEXT NOT NULL, email TEXT NOT NULL, email_key TEXT NOT NULL, instructions TEXT NOT NULL,
  state TEXT NOT NULL, payment_ref TEXT, revision INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX vendor_retry ON vendor_orders(request_key);
--> statement-breakpoint
CREATE UNIQUE INDEX vendor_payment ON vendor_orders(payment_ref);
--> statement-breakpoint
CREATE INDEX vendor_owner ON vendor_orders(partner_id,created_at);
--> statement-breakpoint
CREATE INDEX vendor_buyer ON vendor_orders(email_key,created_at);
--> statement-breakpoint
CREATE TABLE vendor_events (
  id TEXT PRIMARY KEY NOT NULL, subject TEXT NOT NULL, actor TEXT NOT NULL,
  action TEXT NOT NULL, detail TEXT NOT NULL, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX vendor_timeline ON vendor_events(subject,created_at);
