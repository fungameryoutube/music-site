CREATE TABLE `activity` (
	`key` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`ref` text NOT NULL,
	`uid` text NOT NULL,
	`payload` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `activity_ref` ON `activity` (`kind`,`ref`);--> statement-breakpoint
CREATE INDEX `activity_user` ON `activity` (`uid`,`at`);--> statement-breakpoint
ALTER TABLE `albums` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `tracks` ADD `extra` text DEFAULT '{}' NOT NULL;