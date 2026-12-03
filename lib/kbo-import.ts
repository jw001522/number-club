// @ts-nocheck
// KBO public HTML importer. No credentials; validates pagination before returning a team.
import retired from "./retired.json";
import { sanitizeTeam } from './roster-policy.js';
export const SOURCE='https://www.koreabaseball.com/Player/Search.aspx';
export const TEAMS=[['LG','LG 트윈스'],['HT','KIA 타이거즈'],['SS','삼성 라이온즈'],['OB','두산 베어스'],['KT','KT 위즈'],['SK','SSG 랜더스'],['LT','롯데 자이언츠'],['NC','NC 다이노스'],['HH','한화 이글스'],['WO','키움 히어로즈']];
const prefix='ctl00$ctl00$ctl00$cphContents$cphContents$cphContents$';
const decode=s=>s.replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').trim();
function attrs(tag){return Object.fromEntries([...tag.matchAll(/([\w$]+)=["']([^"']*)["']/g)].map(x=>[x[1],decode(x[2])]));}
function hidden(html){const form=new URLSearchParams();for(const tag of html.matchAll(/<input\b[^>]*>/g)){const a=attrs(tag[0]);if(a.name&&a.type==='hidden')form.set(a.name,a.value??'');}return form;}
async function request(body){const r=await fetch(SOURCE,body?{method:'POST',body,signal:AbortSignal.timeout(15000)}:{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error(`KBO HTTP ${r.status}`);const html=await r.text();if(!html.includes('__VIEWSTATE'))throw Error('KBO page structure changed');return html;}
function rows(html,team){const body=html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1]||'';return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m=>{const cells=[...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x=>x[1]);const href=cells[1]?.match(/href=['"]([^'"]+)/)?.[1];if(!href)return null;return {id:href.match(/playerId=(\d+)/)?.[1],team,number:decode(cells[0].replace(/<[^>]*>/g,'')),name:decode(cells[1].replace(/<[^>]*>/g,'')),position:decode(cells[3].replace(/<[^>]*>/g,'')),profileUrl:new URL(href,SOURCE).href};}).filter(Boolean);}
export async function collectTeam(team,base){let form=hidden(base);form.set('__EVENTTARGET',prefix+'ddlTeam');form.set(prefix+'ddlTeam',team);form.set(prefix+'ddlPosition','');form.set(prefix+'txtSearchPlayerName','');let html=await request(form);const expected=Number(html.match(/검색결과\s*:\s*<span[^>]*>(\d+)<\/span>/)?.[1]);if(!expected||expected<30||expected>200)throw Error(`${team}: unexpected count ${expected}`);let players=[];let page=1;while(true){players.push(...rows(html,team));if(players.length>=expected)break;page++;let target;const anchors=[...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)];for(const a of anchors){if(a[2].trim()===String(page))target=decode(a[1]).match(/__doPostBack\('([^']+)/)?.[1];}target??=prefix+'ucPager$btnNext';form=hidden(html);form.set('__EVENTTARGET',target);form.set(prefix+'ddlTeam',team);form.set(prefix+'ddlPosition','');form.set(prefix+'txtSearchPlayerName','');html=await request(form);if(page>12)throw Error(`${team}: pagination failed`);}
if(players.length!==expected||new Set(players.map(p=>p.id)).size!==expected)throw Error(`${team}: incomplete or duplicate pagination ${players.length}/${expected}`);
return sanitizeTeam({team,expectedCount:expected,sourceCount:players.length,complete:true,players});}
export async function collectRoster(){const base=await request();const results=[];for(const [team,name]of TEAMS){const data=await collectTeam(team,base);results.push({...data,name});}return {source:SOURCE,fetchedAt:new Date().toISOString(),scope:'KBO official player search, first team and Futures players',complete:results.length===10,teams:results};}

const TEAM_META={"LG":["LG","#C40037"],"HT":["KIA","#EA0029"],"SS":["삼성","#1257B8"],"OB":["두산","#1A2341"],"KT":["KT","#1B1B1B"],"SK":["SSG","#D9233A"],"LT":["롯데","#04A2CC"],"NC":["NC","#315288"],"HH":["한화","#F66C1E"],"WO":["키움","#820024"]};

/** Fetch a full team; refresh at most 10 photos, oldest check first, including failed attempts. */
export async function fetchTeam(team,previousTeam){
 if(!TEAMS.some(t=>t[0]===team))throw Error('Unknown KBO team');
 const data=await collectTeam(team,await request());
 const oldPlayers=previousTeam?.players??[];
 const now=new Date(),year=String(now.getUTCFullYear()),week=7*24*60*60*1000,candidates=[];
 for(const p of data.players){
  const old=oldPlayers.find(x=>x.id===p.id);
  const sameTeam=old&&(!old.team||old.team===team);
  const sameYear=old?.photoUrl?.includes('/'+year+'/');
  const lastCheck=Date.parse(old?.photoCheckedAt||old?.photoVerifiedAt||'')||0;
  if(sameTeam&&sameYear){p.photoUrl=old.photoUrl;p.photoVerifiedAt=old.photoVerifiedAt;}
  if(lastCheck)p.photoCheckedAt=new Date(lastCheck).toISOString();
  // A new season/team forces one early recheck; failed checks are then retried no more than weekly.
  const context=team+':'+year;
  const contextChanged=old?.photoCheckContext!==context;
  p.photoCheckContext=old?.photoCheckContext;
  if(!old||contextChanged||now.getTime()-lastCheck>=week)candidates.push({p,priority:contextChanged?0:lastCheck});
 }
 for(const {p} of candidates.sort((a,b)=>a.priority-b.priority).slice(0,10)){
  p.photoCheckedAt=now.toISOString();p.photoCheckContext=team+':'+year;
  try{
   const response=await fetch(p.profileUrl,{signal:AbortSignal.timeout(10000)});if(!response.ok)continue;
   const html=await response.text();const tag=html.match(/<img[^>]*id="[^"]*imgPro(?:gile|file)"[^>]*>/)?.[0];
   const src=tag?.match(/\ssrc="([^"]+)"/)?.[1];if(!src)continue;
   const url=new URL(src,p.profileUrl);if(url.protocol!=='https:'||!url.hostname.endsWith('.naverncp.com')||!url.pathname.includes('/person/')||url.pathname.includes('no-Image'))continue;
   const image=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(8000)});
   if(image.ok&&image.headers.get('content-type')?.startsWith('image/')){p.photoUrl=url.href;p.photoVerifiedAt=new Date().toISOString();}
  }catch{/* A missing photo never changes the answer data. */}
 }
 const oldCount=previousTeam?.sourceCount??previousTeam?.expectedCount??oldPlayers.filter(p=>!p.retired).length;
 if(oldCount&&Math.abs(data.sourceCount-oldCount)>Math.max(25,oldCount*.3))throw Error('Large roster count change requires review');
 return sanitizeTeam({id:team,name:TEAMS.find(t=>t[0]===team)[1],shortName:TEAM_META[team][0],color:TEAM_META[team][1],complete:true,expectedCount:data.expectedCount,sourceCount:data.sourceCount,updatedAt:new Date().toISOString(),players:[...data.players,...retired.players.filter(p=>p.team===team).map(p=>({...p,id:'retired-'+p.team+'-'+p.number}))]});
}
