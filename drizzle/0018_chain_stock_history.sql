CREATE TABLE `shop_chain_movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sku_key` text NOT NULL,
	`combination_key` text NOT NULL,
	`kind` text NOT NULL,
	`source` text NOT NULL,
	`change` integer,
	`balance` integer,
	`created_at` integer NOT NULL,
	`quote_id` text,
	`catalogue_revision` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chain_movement_source` ON `shop_chain_movements` (`sku_key`,`combination_key`,`source`);--> statement-breakpoint
CREATE INDEX `chain_movement_history` ON `shop_chain_movements` (`sku_key`,`combination_key`,`id`);--> statement-breakpoint
CREATE INDEX `chain_movement_closed` ON `shop_chain_movements` (`sku_key`,`combination_key`) WHERE "shop_chain_movements"."kind"='tracking_ended';--> statement-breakpoint
CREATE INDEX `chain_alert_tuple_date` ON `shop_chain_alerts` (`sku_key`,`combination_key`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `chain_restock_tuple_date` ON `shop_chain_restocks` (`sku_key`,`combination_key`,`created_at`,`request_id`);