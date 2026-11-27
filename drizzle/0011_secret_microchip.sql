CREATE TABLE `payout_notifications` (
	`request_id` text NOT NULL,
	`event` text NOT NULL,
	`partner_id` text NOT NULL,
	`partner_name` text NOT NULL,
	`recipient` text NOT NULL,
	`locale` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`available_minor` integer NOT NULL,
	`reserved_minor` integer NOT NULL,
	`paid_minor` integer NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`reference` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`read_at` integer,
	`mail_state` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`attempted_at` integer,
	`next_attempt_at` integer DEFAULT 0 NOT NULL,
	`gateway_scope` text,
	`mail_payload` text,
	`provider_id` text,
	`sent_at` integer,
	PRIMARY KEY(`request_id`, `event`)
);
--> statement-breakpoint
CREATE INDEX `payout_notice_partner_feed` ON `payout_notifications` (`partner_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `payout_notice_event_date` ON `payout_notifications` (`event`,`created_at`);--> statement-breakpoint
CREATE INDEX `payout_notice_delivery` ON `payout_notifications` (`mail_state`,`next_attempt_at`);