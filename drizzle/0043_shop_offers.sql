CREATE TABLE `shop_members` (
	`email_key` text PRIMARY KEY NOT NULL,
	`invite` text NOT NULL,
	`invited_by` text,
	`joined_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shop_members_invite` ON `shop_members` (`invite`);--> statement-breakpoint
CREATE INDEX `shop_members_from` ON `shop_members` (`invited_by`);--> statement-breakpoint
CREATE TABLE `shop_offers` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`state` text NOT NULL,
	`settings` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `shop_signins` (
	`id` text PRIMARY KEY NOT NULL,
	`email_key` text NOT NULL,
	`email` text NOT NULL,
	`proof` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`client` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`session` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shop_signins_session` ON `shop_signins` (`session`);--> statement-breakpoint
CREATE INDEX `shop_signins_address` ON `shop_signins` (`email_key`,`created_at`);--> statement-breakpoint
CREATE INDEX `shop_signins_client` ON `shop_signins` (`client`,`created_at`);--> statement-breakpoint
CREATE INDEX `shop_signins_expiry` ON `shop_signins` (`expires_at`);--> statement-breakpoint
ALTER TABLE `enquiries` ADD `offer_id` text;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `offer_saving` integer;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `member_key` text;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `first_reward` integer;--> statement-breakpoint
CREATE INDEX `enquiries_offer` ON `enquiries` (`offer_id`,`member_key`);--> statement-breakpoint
CREATE INDEX `enquiries_member` ON `enquiries` (`member_key`,`status`);