CREATE TABLE `guest_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`profile_id` text NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `guest_sessions_profile` ON `guest_sessions` (`profile_id`);--> statement-breakpoint
ALTER TABLE `profiles` ADD `last_seen_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `profiles` ADD `recovery_code_hash` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `retained` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_recovery_code_hash_unique` ON `profiles` (`recovery_code_hash`);--> statement-breakpoint
CREATE INDEX `profiles_last_seen` ON `profiles` (`last_seen_at`);
--> statement-breakpoint
CREATE TRIGGER initialize_guest_activity AFTER INSERT ON profiles
WHEN NEW.last_seen_at = 0 BEGIN
  UPDATE profiles SET last_seen_at = NEW.created_at WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER purge_guest_account AFTER DELETE ON profiles BEGIN
  DELETE FROM nickname_claims WHERE owner_id = OLD.id;
  DELETE FROM game_data WHERE key = 'wardrobe:' || OLD.id;
  DELETE FROM records WHERE player_id = OLD.id;
  UPDATE records SET players = (
    SELECT json_group_array(json(CASE WHEN json_extract(player.value,'$.id') = OLD.id
      THEN json_set(player.value,'$.nickname','탈퇴한 게스트','$.id',NULL)
      ELSE player.value END))
    FROM json_each(records.players) AS player
  ) WHERE room_id IN (SELECT room_id FROM room_members WHERE player_id = OLD.id);
  UPDATE rooms SET rev = rev + 1, state = json_set(state, '$.players', json((
    SELECT json_group_array(json(CASE WHEN json_extract(player.value,'$.id') = OLD.id
      THEN json_set(player.value,'$.nickname','탈퇴한 게스트')
      ELSE player.value END))
    FROM json_each(rooms.state,'$.players') AS player
  ))) WHERE id IN (SELECT room_id FROM room_members WHERE player_id = OLD.id);
  DELETE FROM room_members WHERE player_id = OLD.id;
END;
