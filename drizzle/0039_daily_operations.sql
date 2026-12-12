CREATE TABLE `enquiry_workflow` (
	`enquiry_id` text PRIMARY KEY NOT NULL,
	`priority` text DEFAULT 'normal' NOT NULL,
	`follow_up_on` text DEFAULT '' NOT NULL,
	`assigned_to` text DEFAULT '' NOT NULL,
	`next_action` text DEFAULT '' NOT NULL,
	`is_test` integer DEFAULT 0 NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`enquiry_id`) REFERENCES `enquiries`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "enquiry_workflow_priority" CHECK("enquiry_workflow"."priority" IN ('normal','high','urgent')),
	CONSTRAINT "enquiry_workflow_is_test" CHECK("enquiry_workflow"."is_test" IN (0,1))
);
--> statement-breakpoint
CREATE INDEX `enquiry_workflow_follow_up` ON `enquiry_workflow` (`follow_up_on`,`priority`);