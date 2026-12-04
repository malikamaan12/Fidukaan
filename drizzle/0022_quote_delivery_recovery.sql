ALTER TABLE `quote_deliveries` ADD `attempts` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `quote_deliveries` ADD `attempted_at` integer;--> statement-breakpoint
ALTER TABLE `quote_deliveries` ADD `gateway_scope` text;--> statement-breakpoint
ALTER TABLE `quote_deliveries` ADD `mail_template` text;--> statement-breakpoint
ALTER TABLE `quote_deliveries` ADD `response_source` text;
