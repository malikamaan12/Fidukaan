CREATE TABLE `quote_reminder_runs` (
	`id` integer PRIMARY KEY NOT NULL,
	`checked_at` integer NOT NULL,
	`status` text NOT NULL,
	`sent` integer NOT NULL,
	`uncertain` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `quote_reminders` (
	`quote_id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`status` text NOT NULL,
	`attempted_at` integer NOT NULL,
	`sent_at` integer,
	`provider_id` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quote_reminders_token_hash_unique` ON `quote_reminders` (`token_hash`);--> statement-breakpoint
CREATE INDEX `quote_deliveries_status_expiry` ON `quote_deliveries` (`status`,`expires_at`);