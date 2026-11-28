CREATE TABLE `shop_chain_stock` (
	`sku_key` text NOT NULL,
	`combination_key` text NOT NULL,
	`quantity` integer,
	`state` integer NOT NULL,
	PRIMARY KEY(`sku_key`, `combination_key`),
	CONSTRAINT "chain_stock_count_range" CHECK("shop_chain_stock"."quantity" IS NULL OR (typeof("shop_chain_stock"."quantity")='integer' AND "shop_chain_stock"."quantity" BETWEEN 0 AND 1000000)),
	CONSTRAINT "chain_stock_state" CHECK("shop_chain_stock"."state" IN (-1,0,1))
);
--> statement-breakpoint
ALTER TABLE `quotes` ADD `chain_requirements` text;