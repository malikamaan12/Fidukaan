CREATE TABLE `mail_history` (
	`id` integer PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`status` text NOT NULL,
	`source` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `mail_consent` ON `mail_history` (`member`,`at`);--> statement-breakpoint
CREATE TABLE `mail_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`state` text NOT NULL,
	`content` text NOT NULL,
	`updated` integer NOT NULL,
	`due` integer,
	`started` integer
);
--> statement-breakpoint
CREATE INDEX `mail_due` ON `mail_projects` (`state`,`due`);--> statement-breakpoint
CREATE TABLE `mail_queue` (
	`project` text NOT NULL,
	`member` text NOT NULL,
	`state` text NOT NULL,
	`updated` integer NOT NULL,
	`receipt` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`project`, `member`)
);
--> statement-breakpoint
CREATE INDEX `mail_pending` ON `mail_queue` (`project`,`state`,`updated`);--> statement-breakpoint
CREATE TABLE `visit_events` (
	`id` integer PRIMARY KEY NOT NULL,
	`visitor` text NOT NULL,
	`visit` text NOT NULL,
	`at` integer NOT NULL,
	`day` text NOT NULL,
	`stage` text NOT NULL,
	`page` text NOT NULL,
	`language` text NOT NULL,
	`source` text NOT NULL,
	`device` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `visits_at` ON `visit_events` (`at`);--> statement-breakpoint
CREATE INDEX `visits_user` ON `visit_events` (`visitor`,`day`);--> statement-breakpoint
CREATE INDEX `visits_session` ON `visit_events` (`visit`,`at`);--> statement-breakpoint
ALTER TABLE `shop_members` ADD `display_name` text;--> statement-breakpoint
ALTER TABLE `shop_members` ADD `address` text;--> statement-breakpoint
ALTER TABLE `shop_members` ADD `locale` text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_members` ADD `marketing` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_members` ADD `preference_at` integer;--> statement-breakpoint
ALTER TABLE `shop_members` ADD `stop_key` text;--> statement-breakpoint
CREATE UNIQUE INDEX `members_stop` ON `shop_members` (`stop_key`);--> statement-breakpoint
CREATE INDEX `members_consent` ON `shop_members` (`marketing`,`locale`);--> statement-breakpoint
ALTER TABLE `shop_signins` ADD `display_name` text;--> statement-breakpoint
ALTER TABLE `shop_signins` ADD `link_hash` text;--> statement-breakpoint
ALTER TABLE `shop_signins` ADD `locale` text;--> statement-breakpoint
ALTER TABLE `shop_signins` ADD `invitation` text;--> statement-breakpoint
ALTER TABLE `shop_signins` ADD `newsletter` integer DEFAULT 0 NOT NULL;