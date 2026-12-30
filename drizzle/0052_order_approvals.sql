CREATE TABLE approval_customers (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE approval_orders (
 id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE COLLATE NOCASE,
 customer TEXT NOT NULL REFERENCES approval_customers(id),
 token TEXT UNIQUE, expires INTEGER NOT NULL, version INTEGER NOT NULL,
 body TEXT NOT NULL, updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX approval_orders_customer ON approval_orders(customer,updated);
