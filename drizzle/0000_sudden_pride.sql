CREATE TABLE `configuration` (
	`user_id` text NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `key`)
);
--> statement-breakpoint
CREATE TABLE `daily_completions` (
	`user_id` text NOT NULL,
	`local_date` text NOT NULL,
	`daily_id` text NOT NULL,
	`completed` integer NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `local_date`, `daily_id`)
);
--> statement-breakpoint
CREATE TABLE `daily_definitions` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`name` text NOT NULL,
	`importance` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE TABLE `deadlines` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`game` text NOT NULL,
	`title` text NOT NULL,
	`due_date` text NOT NULL,
	`date_quality` text NOT NULL,
	`priority` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`source_url` text DEFAULT '' NOT NULL,
	`checked_on` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE TABLE `games` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`name` text NOT NULL,
	`tier` text NOT NULL,
	`progress` text DEFAULT '' NOT NULL,
	`next_action` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE TABLE `planned_sessions` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`local_date` text NOT NULL,
	`domain` text NOT NULL,
	`subject` text NOT NULL,
	`planned_minutes` integer,
	`status` text DEFAULT 'planned' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE TABLE `time_entries` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`local_date` text NOT NULL,
	`minutes` integer,
	`domain` text NOT NULL,
	`subject` text NOT NULL,
	`intention` text NOT NULL,
	`planned_session_id` text,
	`displaced_activity` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
