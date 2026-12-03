import assert from 'node:assert/strict';
const base=process.env.TEST_BASE||'http://127.0.0.1:5173';
const runId=crypto.randomUUID().slice(0,6);
async function req(c,body,path='/api/game',status=200) {
  const response=await fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie:c.cookie||'',origin:base},body:body?JSON.stringify(body):undefined});
  const cookie=response.headers.get('set-cookie');if(cookie)c.cookie=cookie.split(';')[0];
  const result=await response.json();if(status!==null)assert.equal(response.status,status,JSON.stringify(result));return {status:response.status,...result};
}
const a={},b={},c={};
const canonical='N'+runId;
const [guest, availability, detached] = await Promise.all([
  req(a),
  req(a,null,'/api/game?nickname='+encodeURIComponent(canonical)),
  req(a,null,'/api/game?room=123456',401),
]);
assert.equal(guest.profile,null);
assert.equal(availability.available,true);
assert.equal(detached.status,401);
assert.equal(a.cookie,undefined,'anonymous lookup requests must not set or overwrite a guest cookie');
await req(a,{action:'profile',nickname:'x',team:'LG'},'/api/game',400);
assert.equal(a.cookie,undefined,'invalid registration must not set a guest cookie');
const results=await Promise.all([req(a,{action:'profile',nickname:canonical,team:'LG'},'/api/game',null),req(b,{action:'profile',nickname:'Ｎ '+runId,team:'LG'},'/api/game',null)]);
assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
const winner=results[0].status===200?a:b,loser=winner===a?b:a;
const winnerProfile=(await req(winner)).profile;assert.equal(winnerProfile.nicknameValid,true);
await req(winner,{action:'profile',nickname:winnerProfile.nickname,team:'LG'});
const loserName='대타'+runId;
await req(loser,{action:'profile',nickname:loserName,team:'LG'});
await req(loser,{action:'profile',nickname:canonical.toLowerCase(),team:'LG'},'/api/game',409);
assert.equal((await req(loser)).profile.nickname,loserName,'failed rename must preserve original name');
assert.equal((await req(c,null,'/api/game?nickname='+encodeURIComponent(loserName))).available,false);
assert.equal((await req(winner,null,'/api/game?nickname='+encodeURIComponent(canonical))).available,true);
assert.equal((await req(c,null,'/api/game?nickname='+encodeURIComponent('투수\u200b'+runId))).available,false);
const room=(await req(winner,{action:'create',mode:'friend'})).room;
await req(winner,{action:'profile',nickname:'변경'+runId,team:'LG'},'/api/game',409);
await req(winner,{action:'profile',nickname:winnerProfile.nickname,team:'LG'});
await req(winner,{action:'leave',code:room.code});
await req(winner,{action:'profile',nickname:'변경'+runId,team:'LG'});
const renamed = (await req(winner)).profile;
assert.equal(renamed.id,winnerProfile.id,'rename and reload preserve the original browser profile');
assert.equal(renamed.nickname,'변경'+runId);
assert.equal(renamed.nicknameValid,true);
assert.equal((await req(c,null,'/api/game?nickname='+encodeURIComponent(canonical))).available,true,'successful rename releases previous reservation');
await req(c,{action:'profile',nickname:canonical,team:'LG'});
console.log(JSON.stringify({ok:true,checks:['anonymous reads and invalid saves set no cookie','canonical concurrent registration','same-name re-save','failed rename preserves reservation','availability check','zero-width rejection','active-room rename blocked','rename preserves guest profile','successful rename releases old name']}));
