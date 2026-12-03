import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import {
  activeNicknameClaim, expireGuests, findGuest, issueRecoveryCode, recoverGuest, releaseOtherNames,
} from '../lib/guest-account.ts';

const day = 86_400_000;
const now = Date.now();
const migrations = new URL('../drizzle/', import.meta.url);

function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const file of readdirSync(migrations).filter(file => file.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(file, migrations), 'utf8'));
  }
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          const statement = sqlite.prepare(sql);
          return {
            first: async () => statement.get(...args) ?? null,
            run: async () => ({ meta: statement.run(...args) }),
            all: async () => ({ results: statement.all(...args) }),
          };
        },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        for (const statement of statements) await statement.run();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  function profile(id, nickname, lastSeen) {
    sqlite.prepare('INSERT INTO profiles(id,token_hash,nickname,team,created_at,last_seen_at) VALUES(?,?,?,\'LG\',?,?)')
      .run(id, `token-${id}`, nickname, now - 90 * day, lastSeen);
    sqlite.prepare('INSERT INTO nickname_claims(canonical,owner_id,created_at) VALUES(?,?,?)').run(nickname,id,lastSeen);
    sqlite.prepare('INSERT INTO game_data(key,value,updated_at) VALUES(?,?,?)').run(`wardrobe:${id}`,'{}',lastSeen);
  }
  function matches(ids) {
    const players = JSON.stringify(ids.map(id => ({id,nickname:sqlite.prepare('SELECT nickname FROM profiles WHERE id=?').get(id).nickname})));
    sqlite.prepare("INSERT INTO rooms VALUES('room','123456','friend','finished',?,0,?)").run(`{"players":${players}}`, now);
    for (const id of ids) {
      sqlite.prepare("INSERT INTO room_members VALUES('room',?,?)").run(id, now);
      sqlite.prepare("INSERT INTO records VALUES(?,'room',?,'friend',1,100,?,?)").run(id,id,now,players);
    }
  }
  return {db,sqlite,profile,matches};
}

test('the one-time release is guarded by the exact reserved name and preserves profiles and rewards', async t => {
  const {db,sqlite,profile,matches} = fixture(t);
  profile('keeper','보존팬', now - 8 * day);
  profile('other','해제팬', now);
  matches(['keeper','other']);
  assert.equal(await releaseOtherNames(db, '없는팬'), null);
  assert.equal(await releaseOtherNames(db, '보존팬'), 1);
  assert.equal(await releaseOtherNames(db, '보존팬'), 1);
  assert.deepEqual(sqlite.prepare('SELECT nickname FROM profiles ORDER BY id').all().map(row=>row.nickname), ['보존팬','']);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM records').get().n,2);
  assert.ok(sqlite.prepare("SELECT 1 FROM game_data WHERE key='wardrobe:other'").get());
  assert.equal((await activeNicknameClaim(db,'보존팬'))?.ownerId,'keeper');
  assert.equal(await activeNicknameClaim(db,'해제팬'),null);
  assert.equal(await expireGuests(db,now),0);
});

test('expiry removes only unprotected inactive guests and anonymizes shared results', async t => {
  const {db,sqlite,profile,matches} = fixture(t);
  profile('old','기간만료', now - 8 * day);
  profile('active','최근접속', now - 6 * day);
  profile('backed','복구발급', now - 8 * day);
  profile('boundary','경계계정', now - 7 * day + 1);
  matches(['old','active']);
  const code = await issueRecoveryCode(db,'backed');
  sqlite.prepare("UPDATE profiles SET last_seen_at=? WHERE id='backed'").run(now - 8 * day);
  assert.equal(await findGuest(db,'token-old',now),null);
  assert.equal(await activeNicknameClaim(db,'기간만료'),null);
  assert.equal(await expireGuests(db,now),1);
  assert.equal(await expireGuests(db,now),0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM game_data WHERE key='wardrobe:old'").get().n,0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM records WHERE player_id='old'").get().n,0);
  assert.deepEqual(JSON.parse(sqlite.prepare("SELECT players FROM records WHERE player_id='active'").get().players)[0],
    { id:null, nickname:'탈퇴한 게스트' });
  assert.ok(await recoverGuest(db,code,'token-recovery'));
  assert.equal((await findGuest(db,'token-recovery',now))?.id,'backed');
  assert.equal(await recoverGuest(db,code,'token-wrong','active'),false);
  const newCode = await issueRecoveryCode(db,'backed');
  assert.equal(await recoverGuest(db,code,'token-obsolete'),false);
  assert.ok(await recoverGuest(db,newCode,'token-new'));
});
