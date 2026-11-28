CREATE TABLE `shop_catalogue_move_items` (
	`move_id` text NOT NULL,
	`sku_key` text NOT NULL,
	`sku` text NOT NULL,
	`name_en` text NOT NULL,
	`name_ar` text NOT NULL,
	`from_path` text NOT NULL,
	`moved_revision` integer NOT NULL,
	`undone_revision` integer,
	PRIMARY KEY(`move_id`, `sku_key`),
	FOREIGN KEY (`move_id`) REFERENCES `shop_catalogue_moves`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `catalogue_item_move_revision` ON `shop_catalogue_move_items` (`sku_key`,`moved_revision`);--> statement-breakpoint
CREATE INDEX `catalogue_item_undo_revision` ON `shop_catalogue_move_items` (`sku_key`,`undone_revision`);--> statement-breakpoint
CREATE TABLE `shop_catalogue_moves` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`destination` text NOT NULL,
	`moved_count` integer NOT NULL,
	`unchanged_count` integer NOT NULL,
	`undone_at` integer
);
--> statement-breakpoint
CREATE INDEX `catalogue_moves_date` ON `shop_catalogue_moves` (`created_at`,`id`);