ALTER TABLE `quotes` ADD `print_stage` text DEFAULT 'queued' NOT NULL;--> statement-breakpoint
ALTER TABLE `quotes` ADD `print_ready_date` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `quotes` ADD `print_updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `quotes` ADD `print_revision` integer DEFAULT 0 NOT NULL;