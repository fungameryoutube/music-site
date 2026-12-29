ALTER TABLE `albums` ADD `owner` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `albums` ADD `singles` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `profiles` ADD `anonymous` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `tracks` ADD `genre` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `tracks` ADD `video` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `tracks` ADD `position` integer DEFAULT 0 NOT NULL;