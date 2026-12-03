import test from 'node:test';
import assert from 'node:assert/strict';
import { newRoom, participant, addPlayer, begin, act, advance, roomView, validNumbers } from '../lib/game.ts';

const roster = { updatedAt:'2026-11-05',teams:[
  {id:'A',complete:true,players:[{number:'0',name:'영번'},{number:'00',name:'공공번'},{number:'10',name:'현역'},{number:'10',name:'영구',retired:true},{number:'110',name:'공동가'},{number:'110',name:'공동나'}]},
  {id:'B',complete:true,players:[{number:'0',name:'다른팀'},{number:'03',name:'세번'}]},
]};
// Cached answer entries now require an explicitly verified player position.
roster.teams.forEach(t => t.players.forEach(p => { p.position = p.retired ? '영구결번' : '투수'; }));
const now = 100000;
function room(count=2,mode='friend') {
  const r=newRoom('id','000123',mode,participant('a','첫째','A'),now);
  for(let i=1;i<count;i++) addPlayer(r,participant(String.fromCharCode(97+i),'참가자'+i,i===1?'B':'A'),now);
  begin(r,roster,now);
  if(mode!=='practice') {
    r.players.forEach((p,i)=>act(r,p.id,'card',{index:i},now,roster));
    advance(r,now,roster);
  }
  return r;
}
function number(r,n,time=now) {act(r,r.turnId,'number',{number:n,round:r.round},time,roster);}
function answer(r,id,value,time=now) {act(r,id,'answer',{answer:value,round:r.round},time,roster);}

test('same team, six digit leading zero code, maximum five players',()=>{
  const r=newRoom('id','000123','friend',participant('a','첫째','A'),now);
  for(let i=0;i<4;i++)addPlayer(r,participant('p'+i,'닉네임','A'),now);
  assert.equal(r.players.length,5);assert.equal(r.code,'000123');
  assert.throws(()=>addPlayer(r,participant('six','여섯째','A'),now),/가득/);
});
test('only host can start and incomplete rosters never mean empty number',()=>{
  const r=newRoom('id','123456','friend',participant('a','첫째','A'),now);
  addPlayer(r,participant('b','둘째','B'),now);
  assert.throws(()=>act(r,'b','start',{},now,roster),/방장/);
  assert.throws(()=>begin(r,{...roster,teams:roster.teams.map(t=>({...t,complete:false}))},now),/준비/);
});
test('cards are unique and reveal order only after everyone picks',()=>{
  const r=newRoom('id','123456','friend',participant('a','첫째','A'),now);
  addPlayer(r,participant('b','둘째','B'),now);begin(r,roster,now);
  act(r,'a','card',{index:0},now,roster);
  assert.equal(roomView(r,'a').me.order,null);
  assert.throws(()=>act(r,'b','card',{index:0},now,roster),/다른 사람/);
  act(r,'b','card',{index:1},now,roster);advance(r,now,roster);
  assert.equal(r.phase,'choosing');assert.deepEqual(r.players.map(p=>p.order).sort(),[1,2]);
});
test('everyone answers according to their own team and hidden answers stay private',()=>{
  const r=room();number(r,'0');answer(r,'a',' 영 번 ');
  const view=roomView(r,'b');
  assert.equal(view.result,null);assert.equal('roster' in view,false);
  assert.equal(JSON.stringify(view).includes('영 번'),false);
  assert.equal(JSON.stringify(view).includes('botAnswer'),false);
  answer(r,'b','다른팀');advance(r,now,roster);
  assert.equal(r.phase,'reveal');assert.deepEqual(r.players.map(p=>p.outs),[0,0]);
  assert.equal(roomView(r,'a').result.card.name,'영번');
});
test('retired players override active list and missing number accepts 없음',()=>{
  const r=room();number(r,'10');answer(r,'a','영구');answer(r,'b','없음');advance(r,now,roster);
  assert.deepEqual(r.players.map(p=>p.outs),[0,0]);
  assert.equal(roomView(r,'a').result.card.retired,true);
});
test('00 and 0 stay different; duplicate jersey numbers accept each valid player',()=>{
  const r=room();assert.ok(validNumbers(r).includes('00'));assert.ok(validNumbers(r).includes('03'));
  number(r,'110');answer(r,'a','공동나');answer(r,'b','없음');advance(r,now,roster);
  assert.equal(roomView(r,'a').result.card.name,'공동나');
  const p=room(1,'practice');p.number='00';answer(p,'a','영번');advance(p,now,roster);
  assert.equal(p.players[0].outs,1);
});
test('10-second boundary rejects late answer and adds one out',()=>{
  const r=room();number(r,'0');
  assert.throws(()=>answer(r,'a','영번',now+10000),/끝났/);
  advance(r,now+10000,roster);assert.deepEqual(r.players.map(p=>p.outs),[1,1]);
});
test('duplicate answer, stale turn, stranger and wrong caller are rejected',()=>{
  const r=room();const other=r.players.find(p=>p.id!==r.turnId);
  assert.throws(()=>act(r,other.id,'number',{number:'0',round:r.round},now,roster),/차례/);
  number(r,'0');assert.throws(()=>act(r,'a','answer',{answer:'영번',round:r.round-1},now,roster),/다음 턴/);
  answer(r,'a','영번');assert.throws(()=>answer(r,'a','영번'),/이미 제출/);
  assert.throws(()=>roomView(r,'stranger'),/참가자/);
});
test('third out eliminates player, spectators cannot answer, last survivor wins',()=>{
  const r=room(3);r.players[0].outs=2;r.players[1].outs=2;number(r,'0');
  answer(r,'c','영번');advance(r,now+10000,roster);
  assert.equal(r.phase,'finished');assert.equal(r.players[2].rank,1);assert.equal(r.players[2].reward,100);
  assert.deepEqual(r.players.slice(0,2).map(p=>p.rank),[2,2]);
  assert.equal(roomView(r,'a').me.spectating,true);
  assert.throws(()=>answer(r,'a','영번',now+10001),/탈락/);
});
test('simultaneous last outs give joint first without extra lives',()=>{
  const r=room();r.players.forEach(p=>p.outs=2);number(r,'0');advance(r,now+10000,roster);
  assert.equal(r.phase,'finished');assert.deepEqual(r.players.map(p=>p.rank),[1,1]);assert.deepEqual(r.players.map(p=>p.outs),[3,3]);
});
test('leaving early is three outs; departed participant stays in final records',()=>{
  const r=room(3);act(r,'a','leave',{},now,roster);
  assert.equal(r.players[0].outs,3);assert.equal(r.players[0].rank,3);assert.equal(r.players[0].left,true);
  act(r,'b','leave',{},now,roster);assert.equal(r.phase,'finished');
  assert.equal(r.players.length,3);assert.equal(r.players[0].reward,40);
});
test('roster is frozen at start and absence catches up to a finished match',()=>{
  const r=room();const external=structuredClone(roster);const x=room(1,'practice');
  assert.notEqual(x.roster,roster);external.teams[0].players[0].name='변경';assert.equal(x.roster.teams[0].players[0].name,'영번');
  advance(r,now+1000000,roster);assert.equal(r.phase,'finished');assert.equal(r.players.every(p=>p.outs===3),true);
});
test('practice has three outs, no currency rewards and no second player',()=>{
  const r=room(1,'practice');advance(r,now+1000000,roster);
  assert.equal(r.phase,'finished');assert.equal(r.players[0].outs,3);assert.equal(r.players[0].reward,0);
});
test('online waits five seconds before card selection',()=>{
  const r=newRoom('id','123456','online',participant('a','첫째','A'),now);
  addPlayer(r,participant('b','둘째','B'),now);advance(r,now+4999,roster);assert.equal(r.phase,'waiting');
  advance(r,now+5000,roster);assert.equal(r.phase,'cards');
});
test('only spectators receive live submissions, with judgments withheld until reveal',()=>{
  const r=room(3);r.players[0].outs=2;number(r,'0');answer(r,'a','틀림');answer(r,'b','다른팀');answer(r,'c','영번');advance(r,now,roster);
  assert.equal(r.players[0].outs,3);assert.equal(roomView(r,'a').spectator.history.length,1);
  const next=r.deadline;advance(r,next,roster);number(r,'0',next);answer(r,'b','다른팀',next);
  const spec=roomView(r,'a').spectator;assert.equal(spec.current.number,'0');
  const submitted=spec.current.players.find(p=>p.id==='b');assert.equal(submitted.answer,'다른팀');
  assert.equal(submitted.expected,null);assert.equal(submitted.correct,null);
  const live=roomView(r,'c');assert.equal(live.spectator,null);assert.equal(JSON.stringify(live).includes('다른팀'),false);
  answer(r,'c','영번',next);advance(r,next,roster);
  const judged=roomView(r,'a').spectator;assert.equal(judged.current.players.find(p=>p.id==='b').expected,'다른팀');
  assert.equal(judged.current.players.find(p=>p.id==='b').correct,true);assert.equal(judged.history.length,2);
  assert.equal(roomView(r,'c').spectator,null);
});
test('spectator history keeps the last 20 immutable rounds and tolerates old rooms',()=>{
  const r=room(3);delete r.roundHistory;delete r.roundPlayerIds;r.players[0].outs=2;
  number(r,'0');answer(r,'a','틀림');answer(r,'b','다른팀');answer(r,'c','영번');advance(r,now,roster);
  const first=r.roundHistory[0];assert.equal(first.players.find(p=>p.id==='a').outs,3);
  for(let i=0;i<25;i++) {
    const time=r.deadline;advance(r,time,roster);number(r,'0',time);answer(r,'b','다른팀',time);answer(r,'c','영번',time);advance(r,time,roster);
  }
  assert.equal(r.roundHistory.length,20);assert.equal(r.roundHistory[0].round,7);assert.equal(r.roundHistory.at(-1).round,26);
  assert.equal(first.round,1);assert.equal(first.players.find(p=>p.id==='b').answer,'다른팀');
  assert.equal(roomView(r,'a').spectator.history.length,20);assert.equal(roomView(r,'b').spectator,null);
});
