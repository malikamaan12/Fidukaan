ALTER TABLE `shop_product_versions` ADD `sale_price_minor` integer;--> statement-breakpoint
ALTER TABLE `shop_product_versions` ADD `clearance` integer DEFAULT 0 NOT NULL;