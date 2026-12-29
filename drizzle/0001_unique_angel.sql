CREATE TABLE `accounts` (
	`uid` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`salt` text NOT NULL,
	`verifier` text NOT NULL,
	`role` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_username_unique` ON `accounts` (`username`);--> statement-breakpoint
CREATE TABLE `signins` (
	`digest` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`uid`) REFERENCES `accounts`(`uid`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `signin_uid` ON `signins` (`uid`);--> statement-breakpoint
CREATE INDEX `signin_expiry` ON `signins` (`expires`);