import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { isQuizPlayer, sanitizeTeam, sanitizeRoster, hasCompleteTeamCounts } from '../lib/roster-policy.js';
import { newRoom, participant, begin, act, advance, validNumbers } from '../lib/game.ts';

const entries = [
  { id:'1',number:'77',name:'감독이름',position:'감독' },
  { id:'2',number:'80',name:'코치이름',position:'수석코치' },
  { id:'3',number:'99',name:'현역동명이인',position:'투수',profileUrl:'/Record/Player/PitcherDetail/Basic.aspx?playerId=3' },
  { id:'4',number:'99',name:'코치이름',position:'투수 코치' },
  { id:'5',number:'140',name:'잘못분류된코치',position:'투수',profileUrl:'/Record/Player/CoachDetail.aspx?playerId=5' },
  { id:'6',number:'130',name:'미확인',position:'' },
  { id:'7',number:'36',name:'영구선수',position:'감독',profileUrl:'/Record/Coach/Detail.aspx',retired:true },
];
const dirtyTeam = { id:'LG',complete:true,expectedCount:6,players:entries };
const dirty = { updatedAt:'2026-11-05',teams:[dirtyTeam] };
const url = file => new URL('../lib/'+file,import.meta.url).href;
async function moduleFrom(source) {
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
  return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
}

test('only confirmed player positions count; retired-number honorees override staff status',()=>{
  assert.deepEqual(entries.map(isQuizPlayer),[false,false,true,false,false,false,true]);
  for(const position of ['투수','포수','내야수','외야수','투수(우투우타)']) assert.equal(isQuizPlayer({position}),true);
  assert.equal(isQuizPlayer({name:'코치이름',position:'내야수'}),true,'names are never blacklisted');
  assert.equal(isQuizPlayer({position:'투수',profileUrl:'/Record/ManagerDetail/Basic.aspx'}),false);
  assert.equal(isQuizPlayer({name:'legacy with no role'}),false);
});

test('sanitizing cached rows is immutable and preserves original page-count evidence',()=>{
  const clean=sanitizeTeam(dirtyTeam);
  assert.deepEqual(clean.players.map(p=>p.id),['3','7']);
  assert.equal(clean.expectedCount,6);assert.equal(clean.sourceCount,6);
  assert.equal(clean.playerCount,1);assert.equal(clean.excludedCount,5);
  assert.equal(dirtyTeam.players.length,7);assert.equal(hasCompleteTeamCounts(clean),true);
  assert.deepEqual(sanitizeTeam(clean),clean,'read filtering must be idempotent');
  assert.equal(hasCompleteTeamCounts({...clean,expectedCount:7}),false);
  assert.equal(hasCompleteTeamCounts(sanitizeTeam({...dirtyTeam,players:entries.filter(p=>p.id!=='3'),expectedCount:5})),false,'all staff cannot publish an empty player roster');
});

test('pre-deployment room snapshots accept 없음 for coach-only numbers and keep true players/retired answers',()=>{
  function judge(number,answer){
    const r=newRoom('test','123456','practice',participant('u','테스트','LG'),1000);
    begin(r,dirty,1000);r.roster=structuredClone(dirty);r.number=number;
    act(r,'u','answer',{round:r.round,answer},1001);advance(r,1001);
    return {correct:r.results.u.correct,expected:r.results.u.expected,roster:r.roster};
  }
  assert.equal(judge('77','없음').correct,true);assert.equal(judge('77','감독이름').correct,false);
  assert.equal(judge('80','없음').correct,true);assert.equal(judge('80','코치이름').correct,false);
  assert.equal(judge('99','현역동명이인').correct,true);assert.equal(judge('99','코치이름').correct,false);
  assert.equal(judge('36','영구선수').correct,true);assert.equal(judge('36','없음').correct,false);
  const old={roster:dirty};assert.equal(validNumbers(old).includes('140'),false);assert.equal(validNumbers(old).includes('130'),false);
  assert.equal(judge('77','없음').roster.teams[0].players.some(p=>p.name==='감독이름'),false);
});

test('importer checks every raw page row before filtering staff and preserves separate counts',async t=>{
  let source=await readFile(new URL('../lib/kbo-import.ts',import.meta.url),'utf8');
  source=source.replace('import retired from "./retired.json";','const retired={players:[]};').replace("'./roster-policy.js'",JSON.stringify(url('roster-policy.js')));
  const {collectTeam}=await moduleFrom(source);
  const rows=Array.from({length:30},(_,i)=>`<tr><td>${i}</td><td><a href='/Record/Player/HitterDetail/Basic.aspx?playerId=${i}'>이름${i}</a></td><td>LG</td><td>${i<2?'감독':'투수'}</td></tr>`).join('');
  const page=`<input type="hidden" name="__VIEWSTATE" value="state" />검색결과 : <span>30</span><tbody>${rows}</tbody>`;
  t.mock.method(globalThis,'fetch',async()=>new Response(page));
  const collected=await collectTeam('LG',page);
  assert.equal(collected.sourceCount,30);assert.equal(collected.expectedCount,30);
  assert.equal(collected.playerCount,28);assert.equal(collected.excludedCount,2);assert.equal(hasCompleteTeamCounts(collected),true);
  globalThis.fetch=async()=>new Response(page.replace('<span>30</span>','<span>31</span>'));
  await assert.rejects(()=>collectTeam('LG',page),/incomplete or duplicate/);
});

test('database read filters live cached coaches immediately and falls back if no real player remains',async t=>{
  const bundled=JSON.parse(await readFile(new URL('../lib/roster.json',import.meta.url),'utf8'));
  let cached={...dirty,teams:bundled.teams.map(t=>({...dirtyTeam,id:t.id}))};
  globalThis.__rosterPolicyTestDB={prepare:()=>({first:async()=>({value:JSON.stringify(cached)})})};
  t.after(()=>delete globalThis.__rosterPolicyTestDB);
  let source=await readFile(new URL('../lib/game-server.ts',import.meta.url),'utf8');
  source=source.replace("import { env } from 'cloudflare:workers';",'const env={DB:globalThis.__rosterPolicyTestDB};')
    .replace("import bundledRoster from './roster.json';",'const bundledRoster='+JSON.stringify(bundled)+';')
    .replaceAll("'./game'",JSON.stringify(url('game.ts')))
    .replace("'./roster-policy.js'",JSON.stringify(url('roster-policy.js')))
    .replace("'./wardrobe.js'",JSON.stringify(url('wardrobe.js')))
    .replace("'./guest-account'",JSON.stringify(url('guest-account.ts')));
  const {readRoster}=await moduleFrom(source);
  const clean=await readRoster();assert.equal(clean.teams.length,10);assert.equal(clean.teams[0].players.length,2);
  assert.equal(clean.teams[0].players.some(p=>p.name==='감독이름'),false);
  cached={...cached,teams:cached.teams.map(t=>({...t,players:t.players.filter(p=>p.retired)}))};
  const fallback=await readRoster();assert.equal(fallback.teams[0].playerCount,bundled.teams[0].playerCount);
});

test('bundled snapshot has valid source totals and no unverified answer entries',async()=>{
  const roster=JSON.parse(await readFile(new URL('../lib/roster.json',import.meta.url),'utf8'));
  assert.equal(roster.teams.length,10);assert.equal(roster.teams.every(hasCompleteTeamCounts),true);
  assert.equal(roster.teams.reduce((n,t)=>n+t.sourceCount,0),1043);
  assert.equal(roster.teams.reduce((n,t)=>n+t.playerCount,0),1042);
  assert.equal(roster.teams.flatMap(t=>t.players).filter(p=>p.retired).length,18);
  assert.deepEqual(sanitizeRoster(roster),roster);
});
