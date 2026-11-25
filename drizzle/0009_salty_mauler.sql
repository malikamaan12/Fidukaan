CREATE TABLE `partner_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`email` text NOT NULL,
	`email_key` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`company` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`website` text DEFAULT '' NOT NULL,
	`locale` text DEFAULT 'en' NOT NULL,
	`payout_method` text DEFAULT 'contact' NOT NULL,
	`payout_contact` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`code` text NOT NULL,
	`default_bps` integer DEFAULT 0 NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_accounts_user_id_unique` ON `partner_accounts` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `partner_accounts_email_key_unique` ON `partner_accounts` (`email_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `partner_accounts_code_unique` ON `partner_accounts` (`code`);--> statement-breakpoint
CREATE INDEX `partner_account_status` ON `partner_accounts` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `partner_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`partner_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`enquiry_id` text,
	`quote_id` text,
	`reference` text NOT NULL,
	`reference_key` text,
	`request_key` text,
	`lines` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_entries_enquiry_id_unique` ON `partner_entries` (`enquiry_id`);--> statement-breakpoint
CREATE INDEX `partner_entry_account_date` ON `partner_entries` (`partner_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `partner_payout_reference` ON `partner_entries` (`partner_id`,`reference_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `partner_payout_request` ON `partner_entries` (`partner_id`,`request_key`);--> statement-breakpoint
CREATE TABLE `partner_rates` (
	`partner_id` text NOT NULL,
	`sku_key` text NOT NULL,
	`kind` text NOT NULL,
	`value` integer NOT NULL,
	PRIMARY KEY(`partner_id`, `sku_key`)
);
--> statement-breakpoint
ALTER TABLE `enquiries` ADD `partner_id` text;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `partner_code` text;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `partner_terms` text;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `partner_estimate_minor` integer;--> statement-breakpoint
CREATE INDEX `enquiries_partner_date` ON `enquiries` (`partner_id`,`created_at`);