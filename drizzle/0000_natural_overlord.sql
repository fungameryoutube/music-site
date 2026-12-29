CREATE TABLE `albums` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`artist` text NOT NULL,
	`year` integer NOT NULL,
	`cover` text NOT NULL,
	`background` text NOT NULL,
	`created` integer NOT NULL,
	`demo` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`track` text NOT NULL,
	`uid` text,
	`body` text NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`track`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`uid`) REFERENCES `profiles`(`uid`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `by_track` ON `comments` (`track`,`created`);--> statement-breakpoint
CREATE TABLE `likes` (
	`uid` text NOT NULL,
	`item` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`uid`, `item`)
);
--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`kind` text NOT NULL,
	`created` integer NOT NULL,
	`used` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`uid` text PRIMARY KEY NOT NULL,
	`nickname` text NOT NULL,
	`handle` text NOT NULL,
	`avatar` text NOT NULL,
	`background` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_handle_unique` ON `profiles` (`handle`);--> statement-breakpoint
CREATE TABLE `settings` (
	`name` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `throttle` (
	`id` text PRIMARY KEY NOT NULL,
	`until` integer NOT NULL,
	`hits` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`album` text NOT NULL,
	`title` text NOT NULL,
	`artist` text NOT NULL,
	`duration` real NOT NULL,
	`audio` text NOT NULL,
	`cover` text NOT NULL,
	`background` text NOT NULL,
	`lyrics` text NOT NULL,
	`created` integer NOT NULL,
	`demo` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`album`) REFERENCES `albums`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `track_album` ON `tracks` (`album`);