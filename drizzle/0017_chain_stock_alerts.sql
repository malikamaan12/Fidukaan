CREATE TABLE `shop_chain_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`sku_key` text NOT NULL,
	`combination_key` text NOT NULL,
	`kind` text NOT NULL,
	`quantity` integer NOT NULL,
	`low_threshold` integer,
	`catalogue_revision` integer NOT NULL,
	`created_at` integer NOT NULL,
	`read_at` integer,
	`mail_state` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`attempted_at` integer,
	`next_attempt_at` integer DEFAULT 0 NOT NULL,
	`sent_at` integer,
	`provider_id` text,
	`gateway_scope` text,
	`mail_payload` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chain_alert_crossing` ON `shop_chain_alerts` (`source`,`sku_key`,`combination_key`);--> statement-breakpoint
CREATE INDEX `chain_alert_history` ON `shop_chain_alerts` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `chain_alert_unread` ON `shop_chain_alerts` (`read_at`);--> statement-breakpoint
CREATE INDEX `chain_alert_mail_due` ON `shop_chain_alerts` (`mail_state`,`next_attempt_at`,`created_at`);--> statement-breakpoint
CREATE TABLE `shop_chain_restocks` (
	`request_id` text PRIMARY KEY NOT NULL,
	`sku_key` text NOT NULL,
	`combination_key` text NOT NULL,
	`added` integer NOT NULL,
	`result_quantity` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `shop_chain_stock` ADD `low_threshold` integer;