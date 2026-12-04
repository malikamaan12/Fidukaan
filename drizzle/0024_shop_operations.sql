CREATE TABLE `enquiry_artwork_erasures` (
	`enquiry_id` text PRIMARY KEY NOT NULL,
	`storage_key` text,
	`bundle` integer NOT NULL,
	`actor_id` text NOT NULL,
	`requested_at` integer NOT NULL,
	`erased_at` integer
);
--> statement-breakpoint
ALTER TABLE `partner_entries` ADD `adjusts_entry_id` text;--> statement-breakpoint
ALTER TABLE `partner_entries` ADD `adjustment_after_minor` integer;--> statement-breakpoint
ALTER TABLE `partner_entries` ADD `adjustment_reason` text;--> statement-breakpoint
ALTER TABLE `partner_entries` ADD `actor_id` text;--> statement-breakpoint
CREATE INDEX `partner_entry_adjustments` ON `partner_entries` (`adjusts_entry_id`);--> statement-breakpoint
CREATE INDEX `enquiries_created_id` ON `enquiries` (`created_at`,`id`);