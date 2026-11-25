CREATE TABLE `shop_product_gallery` (
	`sku_key` text NOT NULL,
	`revision` integer NOT NULL,
	`position` integer NOT NULL,
	`image_key` text,
	PRIMARY KEY(`sku_key`, `revision`, `position`)
);
--> statement-breakpoint
CREATE INDEX `shop_gallery_photo` ON `shop_product_gallery` (`image_key`);--> statement-breakpoint
ALTER TABLE `shop_product_versions` ADD `featured` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product_versions` ADD `quote_revision` integer;