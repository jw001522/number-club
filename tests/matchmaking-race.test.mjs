import assert from 'node:assert/strict';
const base=process.env.TEST_BASE||'http://127.0.0.1:5173';
const runId=crypto.randomUUID().slice(0,6);
async function req(client,body,path='/api/game') {
  const response=await fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie:client.cookie||'',origin:base},body:body?JSON.stringify(body):undefined});
  const cookie=response.headers.get('set-cookie');if(cookie)client.cookie=cookie.split(';')[0];
  const result=await response.json();assert.equal(response.status,200,JSON.stringify(result));return result;
}
async function client(index) {
  const c={};await req(c);const p=await req(c,{action:'profile',nickname:'레이스'+runId+index,team:'LG'});c.id=p.profile.id;return c;
}
const [a,b]=await Promise.all([client(1),client(2)]);
const pair=await Promise.all([req(a,{action:'create',mode:'online'}),req(b,{action:'create',mode:'online'})]);
assert.equal(pair[0].room.id,pair[1].room.id,'simultaneous empty-queue creates must share one room');
const joined=(await req(a,null,'/api/game?room='+pair[0].room.code)).room;
assert.equal(joined.players.filter(p=>p.id===a.id||p.id===b.id).length,2);
await req(a,{action:'leave',code:joined.code});await req(b,{action:'leave',code:joined.code});
const c=await client(3);
const duplicates=await Promise.all(Array.from({length:4},()=>req(c,{action:'create',mode:'friend'})));
assert.equal(new Set(duplicates.map(v=>v.room.id)).size,1,'concurrent creates by one profile must return one room');
await req(c,{action:'leave',code:duplicates[0].room.code});
console.log(JSON.stringify({ok:true,checks:['concurrent online creates coalesce','same-profile concurrent creates are idempotent'],onlineRoom:joined.code,duplicateRequests:4}));
