CREATE TABLE `shop_catalogue_taxonomy` (
	`id` integer PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`categories` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `shop_product_versions` ADD `category_path` text;