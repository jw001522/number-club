"use client";
import {ToyPlayer} from './toy-player';
import {useId,type CSSProperties} from 'react';
import {Eye,Clock3,ChevronDown,ArrowRight,Radio,Check,X} from 'lucide-react';

const KIT:Record<string,{name:string;short:string;color:string}>={
 LG:{name:'LG 트윈스',short:'LG',color:'#bc204b'},
 OB:{name:'두산 베어스',short:'두산',color:'#324565'},
 KT:{name:'KT 위즈',short:'KT',color:'#d8223f'},
 SK:{name:'SSG 랜더스',short:'SSG',color:'#e83c4d'},
 NC:{name:'NC 다이노스',short:'NC',color:'#75b0ce'},
 HT:{name:'KIA 타이거즈',short:'KIA',color:'#e43148'},
 LT:{name:'롯데 자이언츠',short:'롯데',color:'#6cbbd5'},
 SS:{name:'삼성 라이온즈',short:'삼성',color:'#4092e5'},
 HH:{name:'한화 이글스',short:'한화',color:'#fc7a3b'},
 WO:{name:'키움 히어로즈',short:'키움',color:'#c15b78'}
};
const kit=(id:string)=>KIT[id]||KIT.OB;

export function GameArena({room,players,me,caller,seconds}:{room:any;players:any[];me:any;caller:any;seconds:number}){
 const uid=useId().replace(/:/g,''),phase=room.phase;
 return <section className="stadium-arena" aria-label="원형 경기 테이블">
  <div className="arena-topline"><span><i/> NUMBER CLUB STADIUM</span><span>{players.filter(p=>p.outs<3).length} / {players.length} IN PLAY</span></div>
  <div className="stadium-lights lights-left"/><div className="stadium-lights lights-right"/>
  <div className="stadium-floor"/>
  <div className="diamond-table"><svg viewBox="0 0 800 400" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id={`${uid}-felt`} cx="50%" cy="35%" r="70%"><stop stopColor="#294b5b"/><stop offset="1" stopColor="#142f40"/></radialGradient><linearGradient id={`${uid}-rim`} x2="0" y2="1"><stop stopColor="#a6aa9e"/><stop offset=".2" stopColor="#596c71"/><stop offset=".6" stopColor="#263f4c"/><stop offset="1" stopColor="#0a1c2a"/></linearGradient></defs><ellipse cx="400" cy="218" rx="371" ry="164" fill="#030f1d" opacity=".5"/><ellipse cx="400" cy="202" rx="371" ry="164" fill={`url(#${uid}-rim)`}/><ellipse cx="400" cy="189" rx="371" ry="164" fill="#677c80"/><ellipse cx="400" cy="185" rx="359" ry="155" fill="#102a39" stroke="#c8c4ab" strokeWidth="1.2"/><ellipse cx="400" cy="183" rx="350" ry="146" fill={`url(#${uid}-felt)`}/><ellipse cx="400" cy="183" rx="339" ry="137" fill="none" stroke="#739a9d" strokeOpacity=".22" strokeWidth="1"/><path d="M400 313 242 190 400 67 558 190Z" fill="#61979a" fillOpacity=".035" stroke="#b6cbb7" strokeOpacity=".23" strokeWidth="1.5"/><path d="M400 313 198 156M400 313 602 156M337 264a83 64 0 0 1 126 0" fill="none" stroke="#b6cbb7" strokeOpacity=".16" strokeWidth="1"/><path d="m400 306-7 5 7 6 7-6ZM235 190l7-6 7 6-7 6ZM393 67l7-6 7 6-7 6ZM551 190l7-6 7 6-7 6Z" fill="#d2d5b8" fillOpacity=".6"/><ellipse cx="400" cy="198" rx="21" ry="14" fill="#d2d5b8" fillOpacity=".06"/><path d="M389 198h22" stroke="#c2d3bc" strokeOpacity=".3" strokeWidth="2"/></svg></div>
  <div className="table-scoreboard"><span className="board-overline">{phase==='choosing'?'CALL THE NUMBER':'JERSEY NUMBER'}</span><strong>{room.number??'—'}</strong><div className="scoreboard-rule"/><span className="board-caption">{phase==='choosing'?`${caller?.nickname||'선수'} · 번호 선택 중`:caller?`${caller.nickname} 님의 선택`:'내 팀의 선수를 맞혀보세요'}</span><span className="board-round">ROUND {String(room.round).padStart(2,'0')}<b>•</b>{phase==='reveal'?'결과 공개':`${seconds}s`}</span></div>
  {players.map((p,i)=>{const a=(-90+i*360/players.length)*Math.PI/180,t=kit(p.team);return <div className={`stadium-seat ${p.id===me?.id?'own-seat ':''}${p.outs>=3?'seat-out ':''}${p.id===caller?.id&&phase==='choosing'?'seat-calling':''}`} style={{left:`${50+Math.cos(a)*35}%`,top:`${52+Math.sin(a)*32}%`,'--seat-color':t.color} as CSSProperties} key={p.id}>
   <div className="seat-counter" aria-label={`${p.outs}아웃`}>{[0,1,2].map(n=><i key={n} className={n<p.outs?'lit':''}/>)}</div><div className="stadium-avatar"><div className="seat-halo"/><ToyPlayer outfit={p.outfit||'basic'} variant={p.outfitVariant} label={p.nickname}/><span className="seat-team-code">{t.short}</span></div><div className="stadium-nameplate"><strong>{p.nickname}</strong>{p.id===me?.id&&<span>나</span>}</div><div className="stadium-seat-status">{p.outs>=3?<><Eye size={9}/>관전 중</>:p.submitted?<><Check size={9}/>제출 완료</>:p.id===caller?.id&&phase==='choosing'?'번호 선택 중':`${p.order||'–'}번 타순`}</div>
  </div>})}
  <div className="arena-bottomline"><span>10 SECONDS. ONE ANSWER.</span><span>3 OUTS · LAST FAN STANDING</span></div>
 </section>
}

function BroadcastRows({players,resolved=false}:{players:any[];resolved?:boolean}){return <div className="broadcast-rows">{players.map((p:any)=>{const t=kit(p.team);return <div className={`broadcast-row ${p.outs>=3?'broadcast-out':''}`} key={p.id}><div className="broadcast-player"><span className="broadcast-team" style={{'--team':t.color} as CSSProperties}>{t.short}</span><div><strong>{p.nickname}</strong><small>{t.name}{p.left?' · 퇴장':''}</small></div></div><div className="broadcast-answer"><span>{p.submitted?p.answer||'(빈 답안)':p.outs>=3?'관전 중':resolved?'미제출':'입력 대기'}</span>{p.expected!==null&&p.expected!==undefined&&<small>정답 · {p.expected}</small>}</div><span className={`broadcast-verdict ${p.correct===true?'is-correct':p.correct===false?'is-wrong':''}`}>{p.correct===true?<><Check size={12}/>정답</>:p.correct===false?<><X size={12}/>오답</>:p.submitted?'제출됨':p.outs>=3?'탈락':'대기'}</span><span className="broadcast-outs" aria-label={`${p.outs}아웃`}>{[0,1,2].map(n=><i key={n} className={n<p.outs?'lit':''}/>)}</span></div>})}</div>}
export function SpectatorBoard({feed,seconds,phase,onLeave}:{feed:any;seconds:number;phase:string;onLeave:()=>void}){
 const current=feed?.current;
 return <section className="broadcast-panel"><div className="broadcast-header"><div><span className="eyebrow"><Radio size={12}/> LIVE BROADCAST</span><h2>관중석에서도, 한눈에.</h2></div><span className="spectating-chip"><Eye size={13}/> 관전 모드</span></div>
  <div className="broadcast-current"><div className="broadcast-number"><span>현재 등번호</span><strong>{current?.number??'—'}</strong></div><div><span className="broadcast-round">ROUND {current?.round||'–'}</span><h3>{current?.callerNickname?`${current.callerNickname} 님이 부른 번호`:'다음 번호를 기다리는 중'}</h3><p>{phase==='answering'?'제출된 답안을 실시간으로 확인할 수 있어요.':phase==='choosing'?'다음 타자가 등번호를 선택하고 있어요.':'이번 승부의 정답과 아웃카운트를 확인하세요.'}</p></div><span className="broadcast-clock"><Clock3 size={15}/>{seconds}<small>초</small></span></div>
  <div className="broadcast-table-head"><span>선수 / 구단</span><span>제출한 답안</span><span>상태</span><span>OUT</span></div>
  {current?<BroadcastRows players={current.players||[]} resolved={phase==='reveal'||phase==='finished'}/>:<p className="broadcast-loading">중계 정보를 불러오는 중입니다.</p>}
  <details className="broadcast-history"><summary><span><HistoryMark/>지난 라운드 다시보기 <b>{feed?.history?.length||0}</b></span><ChevronDown size={16}/></summary><div>{feed?.history?.length?[...feed.history].reverse().map((h:any)=><details key={h.round} className="broadcast-past-round"><summary><span>ROUND {h.round}<strong>#{h.number}</strong></span><span>{h.callerNickname||'자동 선택'}<ChevronDown size={13}/></span></summary><BroadcastRows players={h.players||[]} resolved/></details>):<p className="broadcast-loading">완료된 라운드가 쌓이면 여기에 남아요.</p>}</div></details>
  <div className="broadcast-footer"><p>먼저 나가도 최종 경기 기록과 볼이 반영됩니다.</p><button className="button outline small-button" onClick={onLeave}>방 나가기 <ArrowRight size={14}/></button></div>
 </section>
}
function HistoryMark(){return <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 6a7 7 0 1 1-1 7M4 2v5H0m10-2v5l3 2"/></svg>}
