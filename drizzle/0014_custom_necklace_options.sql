CREATE TABLE `shop_necklace_fonts` (
	`font_key` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE `shop_product_versions` ADD `necklace_options` text;