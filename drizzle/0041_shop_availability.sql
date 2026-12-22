CREATE TABLE `shop_availability` (
	`id` integer PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`enabled` text DEFAULT '["print"]' NOT NULL,
	`paused` text DEFAULT '[]' NOT NULL,
	CONSTRAINT "shop_availability_singleton" CHECK("shop_availability"."id" = 1)
);

--> statement-breakpoint
INSERT INTO shop_availability (id) VALUES (1);
