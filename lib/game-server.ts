import { env } from 'cloudflare:workers';
import bundledRoster from './roster.json';
import { GameError, BOT_NAMES, validateBotCount, populateBots, act, addPlayer, advance, begin, newRoom, participant, roomView } from './game';
import type { Mode, Room, Roster } from './game';
import { sanitizeRoster } from './roster-policy.js';
import {readWardrobe,changeWardrobe,WardrobeError} from './wardrobe.js';
import { activeNicknameClaim, canonicalNickname, expireGuestName, findGuest, hashToken, hex, issueRecoveryCode, recoverGuest } from './guest-account';

type Profile = { id: string; nickname: string; team: string };
type StoredRoom = { id: string; code: string; state: string; rev: number };
const COOKIE = 'number_club_guest';
const modes: Mode[] = ['practice', 'bot', 'friend', 'online'];
const NICKNAME_BACKFILL = 'nickname-claims-v1-ready';
function nicknameValidation(nickname: string) {
  if (BOT_NAMES.map(canonicalNickname).includes(canonicalNickname(nickname))) return '봇 전용 닉네임입니다. 다른 이름을 선택해 주세요.';
  return nickname.length < 2 || nickname.length > 12 || !canonicalNickname(nickname) || /[\p{Cc}\p{Cf}<>]/u.test(nickname.normalize('NFKC'))
    ? '닉네임은 특수 꺾쇠 없이 2~12자로 입력해 주세요.' : null;
}
export function database(): D1Database {
  if (!env.DB) throw new GameError('경기 서버를 준비 중입니다. 잠시 후 다시 접속해 주세요.', 503);
  return env.DB;
}
export async function readRoster(): Promise<Roster> {
  const saved = await database().prepare("SELECT value FROM game_data WHERE key = 'roster'").first<{ value: string }>();
  if (saved) {
    try {
      const parsed = JSON.parse(saved.value) as Roster;
      if (Array.isArray(parsed.teams) && parsed.teams.length === 10 && parsed.teams.every(t => t.complete === true && t.players?.length)) {
        const filtered = sanitizeRoster(parsed) as Roster;
        if (filtered.teams.every(t => t.players.some(p => p.retired !== true))) return filtered;
      }
    } catch { /* Keep the last bundled verified snapshot if a cache is corrupt. */ }
  }
  const fallback = sanitizeRoster(bundledRoster) as Roster;
  if (fallback.teams.length !== 10 || fallback.teams.some(t => !t.players.some(p => p.retired !== true))) throw new GameError('선수 데이터를 준비 중입니다.', 503);
  return fallback;
}
function json(value: unknown, cookie?: string, status = 200) {
  const headers: Record<string, string> = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (cookie) headers['Set-Cookie'] = cookie;
  return Response.json(value, { status, headers });
}
export function errorResponse(error: unknown, cookie?: string) {
  if (error instanceof WardrobeError) return json({error:error.message},cookie,400);
  if (error instanceof GameError) return json({ error: error.message }, cookie, error.status);
  console.error('Game request failed', error instanceof Error ? error.message : 'unknown');
  return json({ error: '경기 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, cookie, 503);
}
async function session(request: Request): Promise<Profile | null> {
  const raw = request.headers.get('cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return raw && /^[a-f0-9]{64}$/.test(raw)
    ? findGuest(database(), await hashToken(raw))
    : null;
}
function sessionCookie(request: Request, token: string) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`;
}
async function registerProfile(request: Request, nickname: string, team: string) {
  await ensureNicknameClaims();
  await expireGuestName(database(), nickname);
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const profile = { id: crypto.randomUUID(), nickname, team };
  const now = Date.now();
  await writeNickname([
    database().prepare('INSERT INTO profiles(id,token_hash,nickname,team,created_at,last_seen_at) VALUES(?,?,?,?,?,?)')
      .bind(profile.id, await hashToken(token), nickname, team, now, now),
    database().prepare('INSERT INTO nickname_claims(canonical,owner_id,created_at) VALUES(?,?,?)')
      .bind(canonicalNickname(nickname), profile.id, now),
  ]);
  return { profile, cookie: sessionCookie(request, token) };
}
function checkProfile(profile: Profile, roster: Roster) {
  if (!profile.nickname || !roster.teams.some(t => t.id === profile.team && t.complete)) throw new GameError('닉네임과 응원 구단을 먼저 선택해 주세요.');
}
// Backfill before accepting any new name. Ordering preserves the oldest existing
// registration (id is the stable tie breaker); duplicate guests keep all records.
// The marker condition prevents an expired/slow backfill from restoring released
// names after another worker has completed initialization and users have renamed.
async function ensureNicknameClaims() {
  const ready = () => database().prepare('SELECT key FROM game_data WHERE key=?').bind(NICKNAME_BACKFILL).first();
  if (await ready()) return;
  await withLease('lock:nickname-backfill', async () => {
    if (await ready()) return;
    let timestamp = -1; let id = '';
    for (;;) {
      const rows = await database().prepare(`SELECT id,nickname,created_at AS createdAt FROM profiles
        WHERE nickname!='' AND (created_at>? OR (created_at=? AND id>?))
        ORDER BY created_at,id LIMIT 100`).bind(timestamp, timestamp, id).all<{ id: string; nickname: string; createdAt: number }>();
      if (!rows.results.length) break;
      const statements = rows.results.filter(p => canonicalNickname(p.nickname)).map(p => database().prepare(`
        INSERT OR IGNORE INTO nickname_claims(canonical,owner_id,created_at)
        SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM game_data WHERE key=?)
      `).bind(canonicalNickname(p.nickname), p.id, p.createdAt, NICKNAME_BACKFILL));
      if (statements.length) await database().batch(statements);
      const last = rows.results[rows.results.length - 1]; timestamp = last.createdAt; id = last.id;
    }
    await database().prepare('INSERT OR IGNORE INTO game_data(key,value,updated_at) VALUES(?,?,?)').bind(NICKNAME_BACKFILL, 'complete', Date.now()).run();
  });
}
async function nicknameStatus(profile: Profile) {
  await ensureNicknameClaims();
  if (!profile.nickname) return { nicknameValid: false, nicknameIssue: '닉네임을 입력해 주세요.' };
  const invalid = nicknameValidation(profile.nickname);
  if (invalid) return { nicknameValid: false, nicknameIssue: invalid };
  const claim = await database().prepare('SELECT owner_id AS ownerId FROM nickname_claims WHERE canonical=?').bind(canonicalNickname(profile.nickname)).first<{ ownerId: string }>();
  const nicknameValid = claim?.ownerId === profile.id;
  return { nicknameValid, nicknameIssue: nicknameValid ? null : '이미 사용 중인 닉네임입니다. 다른 닉네임을 선택해 주세요.' };
}
async function requireUniqueNickname(profile: Profile) {
  const status = await nicknameStatus(profile);
  if (!status.nicknameValid) throw new GameError(status.nicknameIssue!, 409);
}
async function latestProfile(id: string) {
  const profile = await database().prepare('SELECT id,nickname,team FROM profiles WHERE id=?').bind(id).first<Profile>();
  if (!profile) throw new GameError('다시 접속해 주세요.', 401);
  return profile;
}
async function writeNickname(statements: D1PreparedStatement[]) {
  try {
    await database().batch(statements);
  } catch (error) {
    const text = error instanceof Error ? `${error.message} ${String(error.cause || '')}` : String(error);
    if (/UNIQUE constraint failed.*nickname_claims/i.test(text)) throw new GameError('이미 사용 중인 닉네임입니다. 다른 닉네임을 선택해 주세요.', 409);
    throw error;
  }
}
async function saveProfile(profile: Profile, nickname: string, team: string, roster: Roster) {
  await ensureNicknameClaims();
  return withLease(`lock:profile:${profile.id}`, async () => {
    const current = await latestProfile(profile.id);
    if ((current.nickname !== nickname || current.team !== team) && (await currentRooms(current, roster)).length) {
      throw new GameError('참여 중인 방에서 나간 후 닉네임과 구단을 변경해 주세요.', 409);
    }
    // Moving the single claim releases the previous name in the same transaction.
    await expireGuestName(database(), nickname);
    await writeNickname([
      database().prepare(`INSERT INTO nickname_claims(canonical,owner_id,created_at) VALUES(?,?,?)
        ON CONFLICT(owner_id) DO UPDATE SET canonical=excluded.canonical,created_at=excluded.created_at`)
        .bind(canonicalNickname(nickname), profile.id, Date.now()),
      database().prepare('UPDATE profiles SET nickname=?,team=? WHERE id=?').bind(nickname, team, profile.id),
    ]);
    return { ...profile, nickname, team };
  });
}
async function storeResults(room: Room) {
  if (room.phase !== 'finished' || room.finishedAt === null || !room.roster) return;
  const players = JSON.stringify(room.players.map(p => ({ id: p.id, nickname: p.nickname, team: p.team, bot: p.bot, rank: p.rank, correct: p.correct, outs: p.outs })));
  const writes = room.players.filter(p => !p.bot).map(p => database().prepare(
    'INSERT OR IGNORE INTO records(id,room_id,player_id,mode,rank,reward,finished_at,players) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM profiles WHERE id=?)'
  ).bind(`${room.id}:${p.id}`, room.id, p.id, room.mode, p.rank || 1, p.reward, room.finishedAt, players, p.id));
  if (writes.length) await database().batch(writes);
}
async function membership(room: Room, profile: Profile) {
  await database().prepare('INSERT OR IGNORE INTO room_members(room_id,player_id,joined_at) VALUES(?,?,?)').bind(room.id, profile.id, Date.now()).run();
}
// Every room mutation uses optimistic compare-and-swap. A losing request re-reads
// current state before validating or applying its action; no stale answer wins.
async function mutate(code: string, transform: (room: Room) => void, roster: Roster, memberId?: string) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const row = await database().prepare('SELECT id,code,state,rev FROM rooms WHERE code=?').bind(code).first<StoredRoom>();
    if (!row) throw new GameError('초대 코드를 찾을 수 없습니다.', 404);
    const room = JSON.parse(row.state) as Room;
    if (memberId && !room.players.some(p => p.id === memberId)) throw new GameError('이 방의 참가자가 아닙니다.', 403);
    if (memberId) {
      const member = room.players.find(p => p.id === memberId)!;
      if (Date.now() - member.lastSeen > 15000) member.lastSeen = Date.now();
    }
    advance(room, Date.now(), roster);
    transform(room);
    advance(room, Date.now(), roster);
    const state = JSON.stringify(room);
    if (state !== row.state) {
      const write = await database().prepare('UPDATE rooms SET state=?,phase=?,rev=rev+1,updated_at=? WHERE id=? AND rev=?')
        .bind(state, room.phase, Date.now(), room.id, row.rev).run();
      if (!write.meta.changes) continue;
    }
    await storeResults(room);
    return room;
  }
  throw new GameError('다른 참가자의 요청을 처리 중입니다. 다시 시도해 주세요.', 409);
}
function codeValue(raw: unknown) {
  const code = String(raw ?? '').trim();
  if (!/^\d{6}$/.test(code)) throw new GameError('초대 코드 숫자 6자리를 입력해 주세요.');
  return code;
}
async function currentRooms(profile: Profile, roster: Roster) {
  const rows = await database().prepare(`SELECT r.code FROM rooms r JOIN room_members m ON m.room_id=r.id
    LEFT JOIN records rec ON rec.room_id=r.id AND rec.player_id=m.player_id
    WHERE m.player_id=? AND (r.phase!='finished' OR (rec.id IS NULL AND json_extract(r.state,'$.roster') IS NOT NULL)) ORDER BY m.joined_at DESC LIMIT 100`).bind(profile.id).all<{ code: string }>();
  const active: Room[] = [];
  for (const row of rows.results) {
    const room = await mutate(row.code, () => {}, roster);
    const p = room.players.find(p => p.id === profile.id);
    if (p && !p.left && room.phase !== 'finished') active.push(room);
  }
  return active;
}
async function profileView(profile: Profile, roster: Roster) {
  const active = await currentRooms(profile, roster);
  const wardrobe = await readWardrobe(database(),profile.id);
  const rows = await database().prepare(`SELECT room_id AS roomId, mode,rank,reward,finished_at AS finishedAt,players
    FROM records WHERE player_id=? ORDER BY finished_at DESC LIMIT 30`).bind(profile.id).all<Record<string, unknown>>();
  const recovery = await database().prepare('SELECT recovery_code_hash IS NOT NULL AS issued FROM profiles WHERE id=?')
    .bind(profile.id).first<{issued: number}>();
  return { profile: { id:profile.id, nickname:profile.nickname, team:profile.team, hasRecoveryCode:!!recovery?.issued, balls: wardrobe.balls, owned:wardrobe.owned, equipped:wardrobe.equipped, equippedVariant:wardrobe.equippedVariant, ...(await nicknameStatus(profile)) }, history: rows.results.map(r => ({ ...r, players: JSON.parse(String(r.players)) })),
    currentRoom: active[0]?.code || null, serverNow: Date.now() };
}
// These short, owner-tagged leases serialize the empty-queue check plus insert.
// Room CAS still protects all game transitions; a lease is only a creation gate.
async function withLease<T>(key: string, work: () => Promise<T>): Promise<T> {
  const token = crypto.randomUUID();
  for (let attempt = 0; attempt < 20; attempt++) {
    const now = Date.now();
    const acquired = await database().prepare(`INSERT INTO game_data(key,value,updated_at) VALUES(?,?,?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at
      WHERE game_data.updated_at<=?`).bind(key, token, now + 15000, now).run();
    if (acquired.meta.changes) {
      try { return await work(); }
      finally { await database().prepare('DELETE FROM game_data WHERE key=? AND value=?').bind(key, token).run(); }
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new GameError('다른 요청을 처리 중입니다. 잠시 후 다시 시도해 주세요.', 409);
}
async function createRoom(profile: Profile, mode: Mode, roster: Roster, botCount: number) {
  return withLease(`lock:profile:${profile.id}`, async () => {
    const current = await latestProfile(profile.id); checkProfile(current, roster); await requireUniqueNickname(current);
    return mode === 'online'
      ? withLease('lock:matchmaking', () => createRoomUnlocked(current, mode, roster, botCount))
      : createRoomUnlocked(current, mode, roster, botCount);
  });
}
async function dressedParticipant(profile: Profile) {
 const p=participant(profile.id,profile.nickname,profile.team);
 const wardrobe=await readWardrobe(database(),profile.id);
 p.outfit=wardrobe.equipped;
 p.outfitVariant=wardrobe.equippedVariant;
 return p;
}
async function createRoomUnlocked(profile: Profile, mode: Mode, roster: Roster, botCount: number) {
  const owner=await dressedParticipant(profile);
  const active = await currentRooms(profile, roster);
  if (active.length) return active[0];
  if (mode === 'online') {
    const waiting = await database().prepare("SELECT code FROM rooms WHERE mode='online' AND phase='waiting' AND updated_at>? ORDER BY updated_at ASC LIMIT 20")
      .bind(Date.now() - 10 * 60000).all<{ code: string }>();
    for (const candidate of waiting.results) {
      try {
        const room = await mutate(candidate.code, r => {
          if (r.players.every(p => Date.now() - p.lastSeen > 30000)) throw new GameError('매칭 대기자가 접속을 종료했습니다.', 409);
          addPlayer(r, owner, Date.now());
        }, roster);
        await membership(room, profile); return room;
      } catch (error) { if (!(error instanceof GameError) || error.status !== 409) throw error; }
    }
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const room = newRoom(crypto.randomUUID(), code, mode, owner, Date.now());
    if (mode === 'bot') populateBots(room, roster, botCount);
    if (mode === 'practice') begin(room, roster, Date.now());
    const result = await database().prepare('INSERT OR IGNORE INTO rooms(id,code,mode,phase,state,rev,updated_at) VALUES(?,?,?,?,?,0,?)')
      .bind(room.id, room.code, mode, room.phase, JSON.stringify(room), Date.now()).run();
    if (!result.meta.changes) continue;
    await membership(room, profile); return room;
  }
  throw new GameError('방 생성 요청이 많습니다. 잠시 후 다시 시도해 주세요.', 503);
}
export async function gameGET(request: Request) {
  try {
    const profile = await session(request);
    const params = new URL(request.url).searchParams;
    const nickname = params.get('nickname');
    if (nickname !== null) {
      await ensureNicknameClaims();
      const value = nickname.trim(); const invalid = nicknameValidation(value);
      const claim = invalid ? null : await activeNicknameClaim(database(), value);
      const available = !invalid && (!claim || claim.ownerId === profile?.id);
      return json({ nickname: value, available, reason: invalid || (available ? null : '이미 사용 중인 닉네임입니다.'), serverNow: Date.now() });
    }
    const code = params.get('room');
    if (!profile) {
      if (code) throw new GameError('이 브라우저의 경기 참가 정보를 찾을 수 없습니다.', 401);
      return json({ profile: null, history: [], currentRoom: null, serverNow: Date.now() });
    }
    const roster = await readRoster();
    if (code) {
      const room = await mutate(codeValue(code), () => {}, roster, profile.id);
      return json({ room: roomView(room, profile.id), serverNow: Date.now() });
    }
    return json(await profileView(profile, roster));
  } catch (error) { return errorResponse(error); }
}
export async function gamePOST(request: Request) {
  let cookie: string | undefined;
  try {
    const origin = request.headers.get('origin');
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') throw new GameError('같은 사이트에서 요청해 주세요.', 403);
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new GameError('JSON 요청이 필요합니다.', 415);
    const raw = await request.text();
    if (raw.length > 4096) throw new GameError('입력 내용이 너무 깁니다.', 413);
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { throw new GameError('잘못된 요청입니다.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new GameError('잘못된 요청입니다.');
    const profile = await session(request);
    const roster = await readRoster();
    const action = String(body.action || '');
    if (action === 'recover') {
      const token = hex(crypto.getRandomValues(new Uint8Array(32)));
      const tokenHash = await hashToken(token);
      if (!await recoverGuest(database(), String(body.recoveryCode ?? ''), tokenHash, profile?.id)) {
        throw new GameError('복구 코드가 올바르지 않거나 이 브라우저에 다른 프로필이 연결되어 있습니다.', 400);
      }
      cookie = sessionCookie(request, token);
      const recovered = await findGuest(database(), tokenHash);
      if (!recovered) throw new GameError('복구할 프로필을 찾을 수 없습니다.', 404);
      return json(await profileView(recovered, roster), cookie);
    }
    if (action === 'profile') {
      const nickname = String(body.nickname ?? '').trim(); const team = String(body.team ?? '');
      const invalid = nicknameValidation(nickname);
      if (invalid) throw new GameError(invalid);
      if (!roster.teams.some(t => t.id === team && t.complete)) throw new GameError('응원 구단을 선택해 주세요.');
      if (profile) return json(await profileView(await saveProfile(profile, nickname, team, roster), roster));
      const registered = await registerProfile(request, nickname, team);
      cookie = registered.cookie;
      return json(await profileView(registered.profile, roster), cookie);
    }
    if (!profile) throw new GameError('이 브라우저의 프로필을 찾을 수 없습니다. 프로필을 확인해 주세요.', 401);
    if (action === 'issue-recovery') {
      const recoveryCode = await issueRecoveryCode(database(), profile.id);
      if (!recoveryCode) throw new GameError('복구 코드를 발급할 프로필을 찾을 수 없습니다.', 404);
      return json({ ...(await profileView(profile, roster)), recoveryCode });
    }
    if (action === 'purchase' || action === 'equip') {
      if(action==='equip'&&(await currentRooms(profile,roster)).length)throw new GameError('방에서 나온 후 의상을 갈아입어 주세요.',409);
      const variant = body.variant;
      if (variant !== undefined && variant !== 'home' && variant !== 'alternate') {
        throw new GameError('올바른 유니폼 디자인을 선택해 주세요.');
      }
      const result=await changeWardrobe(database(),profile.id,action,body.itemId,variant);
      return json({...result,...(await profileView(profile,roster))});
    }
    if (action === 'create') {
      const mode = String(body.mode) as Mode;
      if (!modes.includes(mode)) throw new GameError('게임 모드를 선택해 주세요.');
      const botCount = mode === 'bot' ? validateBotCount(body.botCount) : 2;
      const room = await createRoom(profile, mode, roster, botCount);
      return json({ room: roomView(room, profile.id), serverNow: Date.now() });
    }
    const code = codeValue(body.code);
    if (action === 'join') {
      const room = await withLease(`lock:profile:${profile.id}`, async () => {
        const current = await latestProfile(profile.id); checkProfile(current, roster); await requireUniqueNickname(current);
        const active = await currentRooms(current, roster);
        if (active.some(r => r.code !== code)) throw new GameError('참여 중인 방에서 먼저 나가 주세요.', 409);
        const owner=await dressedParticipant(current);
        const joined = await mutate(code, r => {
          if (r.mode !== 'friend') throw new GameError('친구 초대방 코드가 아닙니다.', 403);
          addPlayer(r, owner, Date.now());
        }, roster);
        await membership(joined, current);
        return joined;
      });
      return json({ room: roomView(room, profile.id), serverNow: Date.now() });
    }
    const room = await mutate(code, r => act(r, profile.id, action, body, Date.now(), roster), roster, profile.id);
    if (action === 'leave') return json({ room: null, ...(await profileView(profile, roster)) });
    return json({ room: roomView(room, profile.id), serverNow: Date.now() });
  } catch (error) { return errorResponse(error, cookie); }
}
