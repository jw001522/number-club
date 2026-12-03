import { integer, sqliteTable, text, uniqueIndex, index, primaryKey } from 'drizzle-orm/sqlite-core';
export const profiles = sqliteTable('profiles', {
  id: text('id').primaryKey(), tokenHash: text('token_hash').notNull().unique(),
  nickname: text('nickname').notNull(), team: text('team').notNull(), createdAt: integer('created_at').notNull(),
  lastSeenAt: integer('last_seen_at').notNull().default(0),
  recoveryCodeHash: text('recovery_code_hash').unique(),
  retained: integer('retained').notNull().default(0),
}, t => [index('profiles_last_seen').on(t.lastSeenAt)]);
export const guestSessions = sqliteTable('guest_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
}, t => [index('guest_sessions_profile').on(t.profileId)]);
export const nicknameClaims = sqliteTable('nickname_claims', {
  canonical: text('canonical').primaryKey(), ownerId: text('owner_id').notNull().unique(),
  createdAt: integer('created_at').notNull(),
});
export const rooms = sqliteTable('rooms', {
  id: text('id').primaryKey(), code: text('code').notNull().unique(), mode: text('mode').notNull(),
  phase: text('phase').notNull(), state: text('state').notNull(), rev: integer('rev').notNull().default(0),
  updatedAt: integer('updated_at').notNull(),
}, t => [index('rooms_matchmaking').on(t.mode, t.phase)]);
export const roomMembers = sqliteTable('room_members', {
  roomId: text('room_id').notNull(), playerId: text('player_id').notNull(), joinedAt: integer('joined_at').notNull(),
}, t => [primaryKey({ columns: [t.roomId, t.playerId] }), index('membership_player').on(t.playerId)]);
export const records = sqliteTable('records', {
  id: text('id').primaryKey(), roomId: text('room_id').notNull(), playerId: text('player_id').notNull(),
  mode: text('mode').notNull(), rank: integer('rank').notNull(), reward: integer('reward').notNull(),
  finishedAt: integer('finished_at').notNull(), players: text('players').notNull(),
}, t => [uniqueIndex('record_once').on(t.roomId, t.playerId), index('record_player').on(t.playerId)]);
export const gameData = sqliteTable('game_data', {
  key: text('key').primaryKey(), value: text('value').notNull(), updatedAt: integer('updated_at').notNull(),
});
