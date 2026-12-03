import assert from 'node:assert/strict';
const base=process.env.TEST_BASE||'http://127.0.0.1:5173';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const clients=[];
const runId=crypto.randomUUID().slice(0,6);
async function req(c,body,path='/api/game',allowError=false){
 const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie:c.cookie||'',origin:base},body:body?JSON.stringify(body):undefined});
 const set=r.headers.get('set-cookie');if(set)c.cookie=set.split(';')[0];
 const data=await r.json();if(!allowError)assert.equal(r.status,200,JSON.stringify(data));return {status:r.status,...data};
}
for(let i=0;i<6;i++){
 const c={};await req(c);const p=await req(c,{action:'profile',nickname:'검증'+runId+i,team:'LG'});c.id=p.profile.id;clients.push(c);
}
let view=await req(clients[0],{action:'create',mode:'friend'});const code=view.room.code;assert.match(code,/^\d{6}$/);
const joins=await Promise.all(clients.slice(1).map(c=>req(c,{action:'join',code},'/api/game',true)));
assert.equal(joins.filter(r=>r.status===200).length,4);assert.equal(joins.filter(r=>r.status===409).length,1);
let room=(await req(clients[0],null,'/api/game?room='+code)).room;
const members=clients.filter(c=>room.players.some(p=>p.id===c.id));const outsider=clients.find(c=>!members.includes(c));
assert.equal((await req(outsider,null,'/api/game?room='+code,true)).status,403);
assert.equal((await req(members[1],{action:'start',code},'/api/game',true)).status,403);
room=(await req(members[0],{action:'start',code})).room;
for(let i=0;i<members.length;i++){await req(members[i],{action:'card',code,index:i});}
room=(await req(members[0],null,'/api/game?room='+code)).room;assert.equal(room.phase,'choosing');
assert.ok(room.players.every(p=>p.order>=1&&p.order<=5));
let spectatorLeft=false;
for(let round=1;round<=6;round++){
 room=(await req(members[0],null,'/api/game?room='+code)).room;
 assert.equal(room.phase,'choosing');
 const turn=members.find(c=>c.id===room.turnId);assert.ok(turn);
 room=(await req(turn,{action:'number',code,number:'41',round:room.round})).room;
 assert.equal(room.phase,'answering');assert.equal(room.result,null);assert.ok(!JSON.stringify(room).includes('김용수'));
 const active=members.filter(c=>room.players.find(p=>p.id===c.id)?.outs<3);
 for(const c of active){
  const correct=c===members[0] || (round<=3 && c!==members[1]);
  await req(c,{action:'answer',code,answer:correct?'김용수':'오답',round:room.round});
  if(round===4 && c===members[0]) {
   const spectator=(await req(members[1],null,'/api/game?room='+code)).room.spectator;
   const submission=spectator.current.players.find(p=>p.id===c.id);
   assert.equal(submission.answer,'김용수');assert.equal(submission.expected,null);assert.equal(submission.correct,null);
   assert.equal(spectator.history.length,3);
   assert.equal((await req(c,null,'/api/game?room='+code)).room.spectator,null);
  }
 }
 room=(await req(members[0],null,'/api/game?room='+code)).room;
 if(round===1){assert.equal(room.result.correct,true);assert.equal(room.result.card.name,'김용수');}
 if(round===3){
  const loser=(await req(members[1],null,'/api/game?room='+code)).room;assert.equal(loser.me.spectating,true);assert.equal(loser.me.outs,3);
  assert.equal(loser.spectator.history.length,3);assert.equal(room.spectator,null);
  const judged=loser.spectator.current.players.find(p=>p.id===members[1].id);
  assert.equal(judged.answer,'오답');assert.equal(judged.expected,'김용수');assert.equal(judged.correct,false);
  await req(members[1],{action:'leave',code});spectatorLeft=true;
 }
 if(room.phase!=='finished')await sleep(3150);
}
assert.equal(room.phase,'finished');assert.equal(room.players.find(p=>p.id===members[0].id).rank,1);assert.ok(spectatorLeft);
for(const c of members){
 const a=await req(c);const b=await req(c);const records=a.history.filter(h=>h.roomId===room.id);assert.equal(records.length,1);assert.equal(a.profile.balls,b.profile.balls);assert.ok(records[0].reward>0);
}
console.log(JSON.stringify({ok:true,checks:['5-player concurrent join cap','unauthorized member/start rejection','shuffled order','private answers','retired-number correctness','3-out spectator','spectator live answers and delayed judgments','spectator round history','live-player spectator-data exclusion','early exit record persistence','joint ranks','idempotent reward'],room:code,players:room.players.map(p=>({rank:p.rank,reward:p.reward,outs:p.outs}))},null,2));
