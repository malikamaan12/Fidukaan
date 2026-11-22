ALTER TABLE `quote_reminder_runs` ADD `failed` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `quote_reminders` ADD `attempts` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `quote_reminders` ADD `gateway_scope` text;--> statement-breakpoint
ALTER TABLE `quote_reminders` ADD `mail_template` text;