ALTER TABLE vendor_products ADD COLUMN photos TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE vendor_orders ADD COLUMN lines TEXT;
--> statement-breakpoint
ALTER TABLE vendor_orders ADD COLUMN shipping INTEGER NOT NULL DEFAULT 0 CHECK(shipping>=0);
--> statement-breakpoint
ALTER TABLE vendor_orders ADD COLUMN shipping_refunded INTEGER NOT NULL DEFAULT 0 CHECK(shipping_refunded BETWEEN 0 AND shipping);
--> statement-breakpoint
CREATE TABLE vendor_refunds (
  reference TEXT PRIMARY KEY NOT NULL, order_id TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0),
  reversed INTEGER NOT NULL CHECK(reversed>=0), shipping INTEGER NOT NULL, lines TEXT NOT NULL,
  reason TEXT NOT NULL, actor TEXT NOT NULL, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX vendor_refund_order ON vendor_refunds(order_id,created_at);
