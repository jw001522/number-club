import { env } from 'cloudflare:workers';
import initialRoster from './roster.json';
import { fetchTeam, TEAMS } from './kbo-import';
import { sanitizeRoster, sanitizeTeam, hasCompleteTeamCounts } from './roster-policy.js';

const day = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
function db() { if (!env.DB) throw new Error('Database unavailable'); return env.DB; }
async function get(key: string): Promise<any> {
  const row = await db().prepare('SELECT value FROM game_data WHERE key = ?').bind(key).first<{value:string}>();
  return row ? JSON.parse(row.value) : null;
}
async function put(key: string, value: unknown) {
  await db().prepare('INSERT INTO game_data (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(key, JSON.stringify(value), Date.now()).run();
}
export async function refreshStatus() {
  const date = day();
  const current = sanitizeRoster(await get('roster') || initialRoster);
  const stages = await Promise.all(TEAMS.map(async ([id]: string[]) => {
    const staged = await get(`stage:${date}:${id}`);
    return {id, ready:!!staged && hasCompleteTeamCounts(sanitizeTeam(staged))};
  }));
  return {date, timezone:'Asia/Seoul', updatedAt:current.updatedAt, source:current.source, teams:stages, lastRun:await get('refresh:last'), retiredReview:current.retiredReview};
}
export async function refreshTeam(team: string) {
  if (!TEAMS.some(([id]: string[]) => id === team)) throw new Error('올바른 구단 코드가 필요합니다.');
  const date = day(), key = `stage:${date}:${team}`, lock = `lock:${team}`, now = Date.now();
  const staged = await get(key);
  if (staged && hasCompleteTeamCounts(sanitizeTeam(staged))) return {ok:true, cached:true, ...(await refreshStatus())};
  const acquired = await db().prepare('INSERT INTO game_data (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at WHERE game_data.updated_at < ?').bind(lock, JSON.stringify({date}), now, now-300000).run();
  if (!acquired.meta.changes) return {ok:false, pending:true, message:'이 구단의 명단을 이미 확인하고 있습니다. 잠시 후 상태를 조회하세요.'};
  let succeeded = false;
  try {
    const previous = sanitizeRoster(await get('roster') || initialRoster);
    const next = await fetchTeam(team, previous.teams.find((t:any) => t.id === team));
    if (!hasCompleteTeamCounts(next)) throw new Error('선수 수 검증에 실패했습니다.');
    await put(key, next);
    const teams = await Promise.all(TEAMS.map(async ([id]:string[]) => {
      const stage = await get(`stage:${date}:${id}`);
      return stage ? sanitizeTeam(stage) : null;
    }));
    let published = false;
    if (teams.every(hasCompleteTeamCounts)) {
      const roster = {...previous, updatedAt:new Date().toISOString(), teams, complete:true};
      await put('roster',roster);
      await put('refresh:last',{date,ok:true,updatedAt:roster.updatedAt,count:teams.reduce((n,t)=>n+t.expectedCount,0)});
      // Keep current staging only. This table contains cache metadata, not game records.
      await db().prepare("DELETE FROM game_data WHERE key LIKE 'stage:%' AND updated_at < ?").bind(now-3*86400000).run();
      published = true;
    }
    succeeded = true;
    return {ok:true,team,count:next.expectedCount,published,updatedAt:next.updatedAt};
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown refresh error';
    await put('refresh:last',{date,team,ok:false,message,updatedAt:new Date().toISOString()});
    throw e;
  } finally {
    if (succeeded) await db().prepare('DELETE FROM game_data WHERE key = ? AND updated_at = ?').bind(lock,now).run();
  }
}
