CREATE TABLE `shop_product_versions` (
	`sku_key` text NOT NULL,
	`revision` integer NOT NULL,
	`sku` text NOT NULL,
	`template` text NOT NULL,
	`name_en` text NOT NULL,
	`name_ar` text NOT NULL,
	`description_en` text NOT NULL,
	`description_ar` text NOT NULL,
	`unit_minor` integer NOT NULL,
	`setup_minor` integer NOT NULL,
	`active` integer NOT NULL,
	`image_key` text,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`sku_key`, `revision`)
);
--> statement-breakpoint
CREATE INDEX `shop_product_photo` ON `shop_product_versions` (`image_key`,`active`);