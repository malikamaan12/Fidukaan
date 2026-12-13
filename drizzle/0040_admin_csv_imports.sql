CREATE TABLE `admin_csv_imports` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`request_hash` text NOT NULL,
	`result` text NOT NULL,
	`created_at` integer NOT NULL,
	`guard` integer DEFAULT 1 NOT NULL,
	CONSTRAINT "admin_csv_import_guard" CHECK("admin_csv_imports"."guard" = 1)
);
