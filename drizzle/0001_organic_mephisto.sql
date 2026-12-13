CREATE TABLE `categories` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`parent_id` text,
	`color` text,
	`icon` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`legacy_domain` text DEFAULT 'other' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE INDEX `categories_user_parent_order_idx` ON `categories` (`user_id`,`parent_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `custom_field_definitions` (
	`user_id` text NOT NULL,
	`key` text NOT NULL,
	`display_name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`field_type` text NOT NULL,
	`record_type` text NOT NULL,
	`required` integer DEFAULT false NOT NULL,
	`default_value_json` text,
	`validation_json` text DEFAULT '{}' NOT NULL,
	`choices_json` text DEFAULT '[]' NOT NULL,
	`reference_record_type` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `key`)
);
--> statement-breakpoint
CREATE INDEX `custom_fields_user_record_active_order_idx` ON `custom_field_definitions` (`user_id`,`record_type`,`active`,`sort_order`);--> statement-breakpoint
CREATE TABLE `custom_field_values` (
	`user_id` text NOT NULL,
	`record_type` text NOT NULL,
	`record_id` text NOT NULL,
	`field_key` text NOT NULL,
	`value_json` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `record_type`, `record_id`, `field_key`)
);
--> statement-breakpoint
CREATE INDEX `custom_field_values_user_record_idx` ON `custom_field_values` (`user_id`,`record_type`,`record_id`);--> statement-breakpoint
CREATE INDEX `custom_field_values_user_key_idx` ON `custom_field_values` (`user_id`,`field_key`);--> statement-breakpoint
ALTER TABLE `planned_sessions` ADD `category_id` text;--> statement-breakpoint
ALTER TABLE `time_entries` ADD `category_id` text;