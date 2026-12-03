CREATE TABLE `nickname_claims` (
	`canonical` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `nickname_claims_owner_id_unique` ON `nickname_claims` (`owner_id`);