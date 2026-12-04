CREATE TABLE `shop_activity` (
	`day` text NOT NULL,
	`language` text NOT NULL,
	`metric` text NOT NULL,
	`count` integer NOT NULL,
	PRIMARY KEY(`day`, `language`, `metric`)
);
