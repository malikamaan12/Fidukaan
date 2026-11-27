CREATE TABLE `partner_payout_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`request_key` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`status` text NOT NULL,
	`payout_method` text NOT NULL,
	`payout_contact` text NOT NULL,
	`requested_at` integer NOT NULL,
	`approved_at` integer,
	`declined_at` integer,
	`decline_reason` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_request_retry` ON `partner_payout_requests` (`partner_id`,`request_key`);--> statement-breakpoint
CREATE INDEX `partner_requests_account_date` ON `partner_payout_requests` (`partner_id`,`requested_at`);--> statement-breakpoint
CREATE INDEX `partner_requests_status_date` ON `partner_payout_requests` (`status`,`requested_at`);--> statement-breakpoint
ALTER TABLE `partner_entries` ADD `payout_request_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `partner_entry_payout_request` ON `partner_entries` (`payout_request_id`);