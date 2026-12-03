import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readWardrobe, changeWardrobe, WardrobeError } from './wardrobe.js';

function fixture(earned = 400) {
  const sql = new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE game_data(key TEXT PRIMARY KEY,value TEXT,updated_at INTEGER);CREATE TABLE records(player_id TEXT,reward INTEGER);');
  sql.prepare('INSERT INTO records VALUES(?,?)').run('a', earned);
  const db = {
    prepare(query) {
      return {
        bind(...args) {
          return {
            async run() { return { meta: { changes: sql.prepare(query).run(...args).changes } }; },
            async first() { return sql.prepare(query).get(...args); },
          };
        },
      };
    },
  };
  return { sql, db };
}

test('home and away are purchased and equipped separately', async () => {
  const { db } = fixture();
  await changeWardrobe(db, 'a', 'purchase', 'LT-home-uniform');
  const home = await readWardrobe(db, 'a');
  assert.equal(home.balls, 300);
  assert.deepEqual(home.owned, ['LT-home-uniform']);
  assert.equal(home.equipped, 'basic');
  await assert.rejects(changeWardrobe(db, 'a', 'equip', 'LT-away-uniform'), WardrobeError);
  await changeWardrobe(db, 'a', 'purchase', 'LT-away-uniform');
  await changeWardrobe(db, 'a', 'equip', 'LT-away-uniform');
  const away = await readWardrobe(db, 'a');
  assert.equal(away.equipped, 'LT-away-uniform');
  assert.equal(away.equippedVariant, 'alternate');
  assert.equal(away.balls, 200);
  await changeWardrobe(db, 'a', 'equip', 'LT-home-uniform');
  assert.equal((await readWardrobe(db, 'a')).equippedVariant, 'home');
});

test('concurrent repeat jacket purchase charges once and can be equipped', async () => {
  const { db } = fixture();
  await Promise.all(Array.from({ length: 5 }, () => changeWardrobe(db, 'a', 'purchase', 'LT-jacket')));
  await changeWardrobe(db, 'a', 'equip', 'LT-jacket');
  const state = await readWardrobe(db, 'a');
  assert.equal(state.balls, 200);
  assert.deepEqual(state.owned, ['LT-jacket']);
  assert.equal(state.equipped, 'LT-jacket');
});

test('concurrent purchases of separate products cannot overspend', async () => {
  const { db } = fixture(150);
  const purchases = await Promise.allSettled(['LT-home-uniform', 'LT-away-uniform', 'HT-jacket']
    .map(id => changeWardrobe(db, 'a', 'purchase', id)));
  assert.equal(purchases.filter(result => result.status === 'fulfilled').length, 1);
  const state = await readWardrobe(db, 'a');
  assert.equal(state.balls, 50);
  assert.equal(state.owned.length, 1);
});

test('old bundle cannot be repurchased and unowned clothing cannot be equipped', async () => {
  const { db } = fixture(80);
  await assert.rejects(changeWardrobe(db, 'a', 'purchase', 'LT-uniform'), WardrobeError);
  await assert.rejects(changeWardrobe(db, 'a', 'purchase', 'LT-home-uniform'), WardrobeError);
  await assert.rejects(changeWardrobe(db, 'b', 'equip', 'LT-away-uniform'), WardrobeError);
  assert.equal((await readWardrobe(db, 'a')).balls, 80);
});

test('legacy purchases retain both designs, current wear and the original single charge', async () => {
  const { db, sql } = fixture(500);
  sql.prepare('INSERT INTO game_data VALUES(?,?,?)').run('wardrobe:a', JSON.stringify({
    owned: ['LT-uniform', 'LT-home-uniform'], equipped: 'LT-uniform', equippedVariant: 'alternate', spent: 200,
  }), 0);
  const migrated = await Promise.all(Array.from({ length: 5 }, () => readWardrobe(db, 'a')));
  for (const state of migrated) {
    assert.deepEqual(state.owned, ['LT-home-uniform', 'LT-away-uniform']);
    assert.equal(state.equipped, 'LT-away-uniform');
    assert.equal(state.equippedVariant, 'alternate');
    assert.equal(state.balls, 300);
  }
  await changeWardrobe(db, 'a', 'equip', 'LT-uniform', 'home');
  assert.equal((await readWardrobe(db, 'a')).equipped, 'LT-home-uniform');
});

test('removed training outfits are refunded once even when an old bundle must migrate', async () => {
  const { db, sql } = fixture(500);
  sql.prepare('INSERT INTO game_data VALUES(?,?,?)').run('wardrobe:a', JSON.stringify({
    owned: ['HT-training', 'LG-training', 'LG-uniform'], equipped: 'HT-training', spent: 440,
  }), 0);
  const results = await Promise.all(Array.from({ length: 5 }, () => readWardrobe(db, 'a')));
  for (const state of results) {
    assert.deepEqual(state.owned, ['LG-home-uniform', 'LG-away-uniform']);
    assert.equal(state.equipped, 'basic');
    assert.equal(state.equippedVariant, 'home');
    assert.equal(state.balls, 300);
  }
  await assert.rejects(changeWardrobe(db, 'a', 'purchase', 'HT-training'), WardrobeError);
});
