# Game API contract

모든 응답 JSON. 실패는 `{error: string}`, HTTP 400/403/404/409/503. 동일 출처 HttpOnly 쿠키 guest 세션. 닉네임만으로 다른 기기 복구는 불가.

`GET /api/roster` → 선수·영구결번만 포함한 공개 로스터 `{updatedAt,source,teams:[{id,name,shortName,color,complete,players:[{number,name,photoUrl?,retired?}]}]}`. 팀 ID LG,HT,SS,OB,KT,SK,LT,NC,HH,WO. 감독·코치는 제외하며 해당 번호에 선수가 없으면 정답은 ‘없음’. 영구결번은 해당 선수 이름을 유지.

`answerPolicy: 'players-only-v1'`. 팀별 `expectedCount`와 `sourceCount`는 필터 전 원천 건수, `playerCount`는 영구결번을 제외한 선수 수, `excludedCount`는 제외 건수입니다. 페이지 완전성은 원천 건수로 검증합니다.

`GET /api/game` → `{profile:{id,nickname,team,balls,nicknameValid:boolean,nicknameIssue:string|null},history:[{roomId,mode,rank,reward,finishedAt,players}],currentRoom:string|null,serverNow}`. 방문 시 게스트 쿠키 생성. history 요청 시 진행 중 참가 경기의 기한도 처리.

`GET /api/game?nickname=이름` → `{nickname,available:boolean,reason:string|null,serverNow}`. 현재 본인이 소유한 이름도 available:true. 조회는 예약이 아니며 최종 profile POST에서 원자적으로 확정.

닉네임은 2~12자이며 NFKC 정규화, 모든 공백 제거, 소문자 변환 후 전역 유일하게 비교합니다. 제어문자·제로폭 포맷문자·꺾쇠는 불가합니다. 기존 중복은 계정 등록 시각(created_at), 동일 시각은 id 순으로 첫 계정에 우선권을 부여하고, 나머지는 다음 입장 전 새 이름을 저장해야 합니다. 전적과 볼은 계정 ID에 남습니다. 본인 이름 재저장은 허용합니다. 이름 변경 실패 시 이전 예약을 유지하고, 성공하면 이전 이름을 해제합니다. 활성 방에 있을 때 이름이나 구단을 변경하려면 먼저 퇴장해야 합니다. 봇 전용 이름 `직구봇 · BOT`, `커브봇 · BOT`은 예약되어 있습니다.

`GET /api/game?room=123456` → `{room:RoomView,serverNow}`. 해당 방 참가자만 허용. 700~1000ms 폴링 권장.

`POST /api/game` body:
- `{action:'profile',nickname,team}` → profile 응답
- `{action:'create',mode:'practice'|'bot'|'friend'|'online'}` → room 응답. online은 기존 대기방에 매칭하거나 방 생성. practice 바로 문제 시작. 나머지 waiting.
- `{action:'join',code:'123456'}` → room 응답
- 아래 액션은 모두 `code` 필요: `start`, `card`(index:0..인원수-1), `number`(number:string,round:number), `answer`(answer:string,round:number), `leave`. round는 현재 room.round (늦은 이전 턴 제출 방지).
- leave 응답은 `{room:null,profile,history,currentRoom,serverNow}`.
- `start`: 방장만; 2명 이상. online은 2명이면 5초 후 자동 카드 선택.

RoomView:
```ts
{
 id:string; code:string; mode:string;
 phase:'waiting'|'cards'|'choosing'|'answering'|'reveal'|'finished';
 hostId:string; meId:string; round:number; deadline:number|null; // epoch ms
 number:string|null; turnId:string|null;
 players:Array<{id,nickname,team,bot:boolean,outs:number,left:boolean,rank:number|null,reward:number,correct:number,cardIndex:number|null,order:number|null,submitted:boolean,lastCorrect:boolean|null}>;
 cards:Array<{index:number,taken:boolean}>;
 me:{id:string,outs:number,submitted:boolean,spectating:boolean,cardIndex:number|null,order:number|null};
 result:null|{correct:boolean,answer:string,expected:string,card:null|{number:string,name:string,photoUrl?:string,retired?:boolean}};
 spectator:null|{
   current:{round:number,number:string|null,callerId:string|null,callerNickname:string|null,players:SpectatorPlayer[]};
   history:Array<{round:number,number:string|null,callerId:string|null,callerNickname:string|null,resolvedAt:number,players:SpectatorPlayer[]}>;
 };
 updatedAt:string; // roster timestamp
}
type SpectatorPlayer = {id:string,nickname:string,team:string,submitted:boolean,answer:string|null,expected:string|null,correct:boolean|null,outs:number,left:boolean};
```

선택 카드 순위(order)는 cards 단계가 끝난 후에만 표시. 정답·내 제출답·포토카드는 reveal 단계나 finished일 때만 `result`에 포함. 생존자는 항상 `spectator:null`이며 다른 플레이어 답안과 라운드 내역이 전달되지 않습니다. 탈락하거나 퇴장한 참가자만 `spectator`를 받습니다. `current`에는 이번 라운드 참가자의 제출 답안이 즉시 표시되며, expected/correct는 공개 전 null입니다. `history`는 판정된 최근 20라운드를 오래된 순서로 제공하며 현재 판정 라운드도 포함됩니다. 전체 내부 로스터 스냅샷은 모든 방 응답에서 제외합니다. 기존 경기의 과거 로그는 소급 생성하지 않습니다.

친구 2~5명 / 봇 나+봇2 / 연습1. 번호 선택 15초, 답변10초, 공개연출3초. 3아웃 탈락. simultaneous-out 공동순위, 최후 동시탈락 공동1위. 보상100/60/40/25/15볼, 연습0. 모든 생존자가 각자 구단 정답 제출. 탈락 전 퇴장=3아웃, 탈락 후 퇴장 기록 유지.

기한 진행은 서버 요청 시 처리하는 lazy advancement. 접속자가 없어도 다음 조회 시 경과 시간을 적용하여 최종 기록을 확정한다. 백그라운드 타이머가 매초 실행되는 구조는 아니다.
