const minute = 60_000;
const grace = 7 * 24 * 60 * minute;
const releaseKey = 'maintenance:nickname-release-20261123';
const retentionKey = 'maintenance:guest-retention-started';

export const canonicalNickname = (value: string) => value.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
export const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

export async function hashToken(token: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}

type Guest = { id: string; nickname: string; team: string; lastSeen: number };
const expiresAt = (now: number) => now - grace - minute;
const expires = `retained=0 AND recovery_code_hash IS NULL AND COALESCE(NULLIF(last_seen_at,0),
  (SELECT updated_at FROM game_data WHERE key='${retentionKey}'), 9223372036854775807)<=?`;

export async function findGuest(db: D1Database, tokenHash: string, now = Date.now()): Promise<Guest | null> {
  const profile = await db.prepare(`SELECT id,nickname,team,last_seen_at AS lastSeen FROM profiles
    WHERE id = COALESCE((SELECT profile_id FROM guest_sessions WHERE token_hash=?),
      (SELECT id FROM profiles WHERE token_hash=?)) AND NOT (${expires})`)
    .bind(tokenHash, tokenHash, expiresAt(now)).first<Guest>();
  if (!profile || profile.lastSeen > now - minute) return profile;
  const touch = await db.prepare(`UPDATE profiles SET last_seen_at=MAX(last_seen_at,?) WHERE id=? AND NOT (${expires})`)
    .bind(now, profile.id, expiresAt(now)).run();
  return touch.meta.changes ? profile : null;
}

export async function issueRecoveryCode(db: D1Database, profileId: string) {
  const key = hex(crypto.getRandomValues(new Uint8Array(16)));
  const result = await db.prepare('UPDATE profiles SET recovery_code_hash=?,last_seen_at=? WHERE id=?')
    .bind(await hashToken(key), Date.now(), profileId).run();
  return result.meta.changes ? key.match(/.{4}/g)!.join('-') : null;
}

export async function recoverGuest(db: D1Database, code: string, tokenHash: string, currentId?: string) {
  const key = code.toLowerCase().replace(/[\s-]/g, '');
  if (!/^[a-f0-9]{32}$/.test(key)) return false;
  const result = await db.prepare(`INSERT INTO guest_sessions(token_hash,profile_id)
    SELECT ?,id FROM profiles WHERE recovery_code_hash=? AND (? IS NULL OR id=?)`)
    .bind(tokenHash, await hashToken(key), currentId ?? null, currentId ?? null).run();
  return result.meta.changes === 1;
}

export async function expireGuestName(db: D1Database, name: string) {
  await db.prepare(`DELETE FROM profiles WHERE ${expires}
    AND id=(SELECT owner_id FROM nickname_claims WHERE canonical=?)`)
    .bind(expiresAt(Date.now()), canonicalNickname(name)).run();
}

export function activeNicknameClaim(db: D1Database, name: string) {
  return db.prepare(`SELECT p.id AS ownerId FROM nickname_claims c JOIN profiles p ON p.id=c.owner_id
    WHERE c.canonical=? AND NOT (${expires})`).bind(canonicalNickname(name), expiresAt(Date.now()))
    .first<{ ownerId: string }>();
}

export async function expireGuests(db: D1Database, now = Date.now()) {
  // Legacy guests have no visit timestamp. Give them a full grace period.
  await db.prepare('INSERT OR IGNORE INTO game_data(key,value,updated_at) VALUES(?,?,?)')
    .bind(retentionKey, 'active', now).run();
  const result = await db.prepare(`DELETE FROM profiles WHERE id IN (
    SELECT id FROM profiles WHERE ${expires} ORDER BY last_seen_at LIMIT 100
  ) RETURNING 1`).bind(expiresAt(now)).all();
  return result.results.length;
}

export async function releaseOtherNames(db: D1Database, keepNickname: string) {
  const run = crypto.randomUUID();
  const marker = 'SELECT value FROM game_data WHERE key=?';
  const retainedId = `json_extract((${marker}),'$.profileId')`;
  const currentRun = `json_extract((${marker}),'$.run')=?`;
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO game_data(key,value,updated_at)
      SELECT ?, json_object('run',?,'profileId',p.id,'released',(
        SELECT COUNT(*) FROM nickname_claims WHERE owner_id<>p.id
      )), ? FROM profiles p JOIN nickname_claims c ON p.id=c.owner_id
      WHERE c.canonical=? AND p.nickname=?`)
      .bind(releaseKey, run, Date.now(), canonicalNickname(keepNickname), keepNickname),
    db.prepare(`UPDATE profiles SET retained=1 WHERE id=${retainedId} AND ${currentRun}`)
      .bind(releaseKey, releaseKey, run),
    db.prepare(`UPDATE profiles SET nickname='' WHERE nickname<>'' AND id<>${retainedId} AND ${currentRun}`)
      .bind(releaseKey, releaseKey, run),
    db.prepare(`DELETE FROM nickname_claims WHERE owner_id<>${retainedId} AND ${currentRun}`)
      .bind(releaseKey, releaseKey, run),
  ]);
  const row = await db.prepare(marker).bind(releaseKey).first<{value: string}>();
  return row ? (JSON.parse(row.value) as {released: number}).released : null;
}
