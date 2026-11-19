CREATE TABLE `quote_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`quote_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`sent_at` integer,
	`responded_at` integer,
	`provider_id` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quote_deliveries_quote_id_unique` ON `quote_deliveries` (`quote_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `quote_deliveries_token_hash_unique` ON `quote_deliveries` (`token_hash`);