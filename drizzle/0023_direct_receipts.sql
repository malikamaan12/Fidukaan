ALTER TABLE `enquiries` ADD `direct_request_key` text;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `direct_request_hash` text;--> statement-breakpoint
CREATE UNIQUE INDEX `enquiries_direct_request` ON `enquiries` (`direct_request_key`);