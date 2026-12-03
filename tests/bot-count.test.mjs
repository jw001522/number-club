import test from 'node:test';
import assert from 'node:assert/strict';
import {newRoom,participant,populateBots,validateBotCount,begin,advance,act,roomView} from '../lib/game.ts';
const roster={updatedAt:'2026-11-06',teams:[{id:'LG',complete:true,players:[{name:'선수',number:'1',position:'투수'}]}]};
test('1–4 bots produce 2–5 participants with unique identities and playable cards',()=>{
 for(let n=1;n<=4;n++){
  const room=newRoom('room'+n,'123456','bot',participant('owner','팬','LG'),1000);
  populateBots(room,roster,n);
  assert.equal(room.players.length,n+1);
  assert.equal(room.players.filter(p=>p.bot).length,n);
  assert.equal(new Set(room.players.map(p=>p.nickname)).size,n+1);
  assert.equal(new Set(room.players.map(p=>p.id)).size,n+1);
  begin(room,roster,1000);
  assert.equal(roomView(room,'owner').cards.length,n+1);
  act(room,'owner','card',{index:0},1100);
  advance(room,2000);
  assert.equal(new Set(room.players.map(p=>p.cardIndex)).size,n+1);
  assert.ok(room.players.every(p=>p.cardIndex!==null));
 }
});
test('invalid bot counts fail without adding participants; older clients default to two',()=>{
 assert.equal(validateBotCount(),2);
 for(const count of [0,5,-1,1.5,'4',null,NaN,Infinity]){
  const room=newRoom('test','123456','bot',participant('owner','팬','LG'),1000);
  assert.throws(()=>populateBots(room,roster,count));assert.equal(room.players.length,1);
 }
});
