import { isQuizPlayer, sanitizeRoster } from './roster-policy.js';

export type Mode = 'practice' | 'bot' | 'friend' | 'online';
export type Phase = 'waiting' | 'cards' | 'choosing' | 'answering' | 'reveal' | 'finished';
export type PlayerCard = { number: string; name: string; position?: string; profileUrl?: string; photoUrl?: string; retired?: boolean };
export type Roster = { updatedAt: string; teams: Array<{ id: string; complete: boolean; players: PlayerCard[]; [key: string]: unknown }>; [key: string]: unknown };
export type Participant = {
  id: string; nickname: string; team: string; outfit?: string; outfitVariant?: 'home' | 'alternate'; bot: boolean; outs: number; left: boolean; lastSeen: number;
  rank: number | null; reward: number; correct: number; cardIndex: number | null; order: number | null;
  answer: string | null; lastCorrect: boolean | null; botAt: number | null; botAnswer: string | null;
};
export type SpectatorPlayer = { id: string; nickname: string; team: string; submitted: boolean;
  answer: string | null; expected: string | null; correct: boolean | null; outs: number; left: boolean };
export type RoundLog = { round: number; number: string | null; callerId: string | null;
  callerNickname: string | null; resolvedAt: number; players: SpectatorPlayer[] };
export type Room = {
  id: string; code: string; mode: Mode; phase: Phase; hostId: string; players: Participant[];
  createdAt: number; phaseStarted: number; deadline: number | null; finishedAt: number | null;
  round: number; number: string | null; turnId: string | null; deck: number[];
  roster: Roster | null; results: Record<string, { correct: boolean; answer: string; expected: string; card: PlayerCard | null }>;
  roundHistory?: RoundLog[]; roundPlayerIds?: string[];
};
export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}
const rewards = [100, 60, 40, 25, 15];
const alive = (room: Room) => room.players.filter(p => p.outs < 3 && !p.left);
const random = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0] % max;
export const BOT_NAMES = ['직구봇 · BOT', '커브봇 · BOT', '슬라이더봇 · BOT', '체인지업봇 · BOT'];
export function validateBotCount(value: unknown = 2): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 4) throw new GameError('봇 인원은 1~4명으로 선택해 주세요.');
  return value;
}
export function populateBots(room: Room, roster: Roster, count: number) {
  validateBotCount(count);
  if (room.mode !== 'bot' || room.phase !== 'waiting' || room.players.length !== 1 || !roster.teams.length) throw new GameError('봇 경기를 준비할 수 없습니다.');
  for (let i = 0; i < count; i++) room.players.push(participant(`bot-${room.id}-${i}`, BOT_NAMES[i], roster.teams[random(roster.teams.length)].id, true));
}
const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase();
export function participant(id: string, nickname: string, team: string, bot = false): Participant {
  return { id, nickname, team, bot, outs: 0, left: false, lastSeen: Date.now(), rank: null, reward: 0, correct: 0,
    cardIndex: null, order: null, answer: null, lastCorrect: null, botAt: null, botAnswer: null };
}
export function newRoom(id: string, code: string, mode: Mode, owner: Participant, now: number): Room {
  return { id, code, mode, phase: 'waiting', hostId: owner.id, players: [owner], createdAt: now,
    phaseStarted: now, deadline: null, finishedAt: null, round: 0, number: null, turnId: null,
    deck: [], roster: null, results: {}, roundHistory: [] };
}
export function addPlayer(room: Room, player: Participant, now: number) {
  if (room.players.some(p => p.id === player.id && !p.left)) return;
  if (room.phase !== 'waiting') throw new GameError('이미 시작한 경기입니다.', 409);
  if (room.players.length >= 5) throw new GameError('방이 가득 찼습니다.', 409);
  room.players = room.players.filter(p => p.id !== player.id);
  room.players.push(player);
  if (room.mode === 'online' && room.players.length >= 2 && room.deadline === null) room.deadline = now + 5000;
}
function expected(room: Room, team: string): PlayerCard[] {
  const players = room.roster?.teams.find(t => t.id === team)?.players || [];
  const matches = players.filter(p => isQuizPlayer(p) && p.number === room.number && p.name);
  const retired = matches.filter(p => p.retired);
  return retired.length ? retired : matches;
}
export function validNumbers(room: Room) {
  return Array.from(new Set(['00', ...Array.from({ length: 100 }, (_, i) => String(i)),
    ...(room.roster?.teams.flatMap(t => t.players.filter(isQuizPlayer).map(p => p.number).filter(n => /^\d{1,3}$/.test(n))) || [])]));
}
function chooseNumber(room: Room) {
  const available = room.roster?.teams.flatMap(t => t.players.filter(isQuizPlayer).map(p => p.number).filter(n => /^\d{1,3}$/.test(n))) || [];
  const numbers = random(10) === 0 || !available.length ? validNumbers(room) : available;
  return numbers[random(numbers.length)];
}
export function begin(room: Room, roster: Roster, now: number) {
  if (room.phase !== 'waiting') throw new GameError('이미 시작한 경기입니다.', 409);
  if (room.mode !== 'practice' && room.players.length < 2) throw new GameError('2명 이상 입장해야 시작할 수 있습니다.');
  roster = sanitizeRoster(roster);
  const teams = [...new Set(room.players.map(p => p.team))].map(id => roster.teams.find(t => t.id === id));
  if (teams.some(t => !t || t.complete !== true || !t.players?.length)) throw new GameError('구단 데이터를 준비 중입니다. 잠시 후 다시 시도해 주세요.', 503);
  room.roster = JSON.parse(JSON.stringify({ ...roster, teams }));
  room.phaseStarted = now;
  if (room.mode === 'practice') {
    room.players[0].order = 1;
    room.turnId = room.players[0].id;
    room.round = 1;
    beginAnswer(room, chooseNumber(room), now);
    return;
  }
  room.deck = room.players.map((_, i) => i + 1);
  for (let i = room.deck.length - 1; i > 0; i--) { const j = random(i + 1); [room.deck[i], room.deck[j]] = [room.deck[j], room.deck[i]]; }
  room.phase = 'cards'; room.deadline = now + 20000;
}
function pickCard(room: Room, player: Participant, index: number) {
  if (player.cardIndex !== null) throw new GameError('이미 카드를 골랐습니다.', 409);
  if (!Number.isInteger(index) || index < 0 || index >= room.deck.length) throw new GameError('카드를 다시 선택해 주세요.');
  if (room.players.some(p => p.cardIndex === index)) throw new GameError('다른 사람이 고른 카드입니다.', 409);
  player.cardIndex = index; player.order = room.deck[index];
}
function nextTurn(room: Room, now: number) {
  const survivors = alive(room).sort((a, b) => (a.order || 0) - (b.order || 0));
  if (!survivors.length) return finish(room, now);
  const previous = room.players.find(p => p.id === room.turnId)?.order || 0;
  const next = survivors.find(p => (p.order || 0) > previous) || survivors[0];
  room.turnId = next.id; room.round++; room.results = {};
  room.roundPlayerIds = survivors.map(p => p.id);
  room.players.forEach(p => { p.answer = null; p.lastCorrect = null; p.botAt = null; p.botAnswer = null; });
  room.phase = 'choosing'; room.number = null; room.phaseStarted = now; room.deadline = now + 15000;
  if (room.mode === 'practice') beginAnswer(room, chooseNumber(room), now);
}
function beginAnswer(room: Room, number: string, now: number) {
  room.number = number; room.phase = 'answering'; room.phaseStarted = now; room.deadline = now + 10000;
  room.results = {};
  room.roundPlayerIds = alive(room).map(p => p.id);
  for (const p of room.players) {
    p.answer = null; p.lastCorrect = null;
    if (p.bot && p.outs < 3 && !p.left) {
      p.botAt = now + 1800 + random(5500);
      p.botAnswer = random(100) < 73 ? (expected(room, p.team)[0]?.name || '없음') : '모르겠어요';
    }
  }
}
function spectatorRound(room: Room, reveal: boolean) {
  const playerIds = room.roundPlayerIds || room.players.filter(p => p.outs < 3 || room.results[p.id]).map(p => p.id);
  return { round: room.round, number: room.number, callerId: room.turnId,
    callerNickname: room.players.find(p => p.id === room.turnId)?.nickname || null,
    players: room.players.filter(p => playerIds.includes(p.id)).map(p => {
      const result = reveal ? room.results[p.id] : undefined;
      return { id: p.id, nickname: p.nickname, team: p.team, submitted: p.answer !== null,
        answer: p.answer, expected: reveal && room.number !== null ? result?.expected || expected(room, p.team).map(c => c.name).join(' / ') || '없음' : null,
        correct: result?.correct ?? null, outs: p.outs, left: p.left };
    }) };
}
function recordRound(room: Room, now: number) {
  if (!room.number || room.round < 1 || room.roundHistory?.some(r => r.round === room.round)) return;
  room.roundHistory = [...(room.roundHistory || []), { ...spectatorRound(room, true), resolvedAt: now }].slice(-20);
}
function finish(room: Room, now: number) {
  recordRound(room, now);
  room.phase = 'finished'; room.deadline = null; room.finishedAt = now;
  for (const p of room.players) {
    p.rank ??= 1;
    p.reward = room.mode === 'practice' || p.bot ? 0 : rewards[Math.min(p.rank - 1, 4)];
  }
}
function resolve(room: Room, now: number) {
  const playing = alive(room);
  for (const p of playing) {
    const cards = expected(room, p.team);
    const answers = cards.length ? cards.map(c => c.name) : ['없음'];
    const correct = p.answer !== null && answers.some(a => normalize(a) === normalize(p.answer!));
    p.lastCorrect = correct;
    if (correct) p.correct++; else p.outs++;
    const matched = cards.find(c => normalize(c.name) === normalize(p.answer || ''));
    room.results[p.id] = { correct, answer: p.answer || '', expected: answers.join(' / '), card: matched || cards[0] || null };
  }
  const survivors = alive(room);
  for (const p of playing.filter(p => p.outs >= 3)) p.rank = survivors.length + 1;
  recordRound(room, now);
  if (survivors.length <= (room.mode === 'practice' ? 0 : 1)) return finish(room, now);
  room.phase = 'reveal'; room.phaseStarted = now; room.deadline = now + 3000;
}
export function advance(room: Room, now: number, roster?: Roster) {
  // Existing rooms may contain pre-policy snapshots; apply the answer rule on read too.
  if (room.roster) room.roster = sanitizeRoster(room.roster);
  for (let step = 0; step < 600; step++) {
    const before = `${room.phase}:${room.round}:${room.deadline}`;
    if (room.phase === 'waiting') {
      if (room.mode === 'online' && room.players.length >= 2 && room.deadline !== null && now >= room.deadline && roster) begin(room, roster, room.deadline);
    } else if (room.phase === 'cards') {
      for (const p of room.players) {
        if (p.cardIndex === null && ((p.bot && now >= room.phaseStarted + 800) || now >= room.deadline!)) {
          const free = room.deck.map((_, i) => i).filter(i => !room.players.some(q => q.cardIndex === i));
          pickCard(room, p, free[random(free.length)]);
        }
      }
      if (room.players.every(p => p.cardIndex !== null)) nextTurn(room, Math.min(now, room.deadline!));
    } else if (room.phase === 'choosing') {
      const turn = room.players.find(p => p.id === room.turnId);
      const due = turn?.bot ? room.phaseStarted + 1200 : room.deadline!;
      if (now >= due) beginAnswer(room, chooseNumber(room), due);
    } else if (room.phase === 'answering') {
      for (const p of alive(room)) if (p.bot && p.answer === null && p.botAt !== null && now >= p.botAt) p.answer = p.botAnswer;
      if (now >= room.deadline! || alive(room).every(p => p.answer !== null)) resolve(room, Math.min(now, room.deadline!));
    } else if (room.phase === 'reveal' && now >= room.deadline!) nextTurn(room, room.deadline!);
    if (before === `${room.phase}:${room.round}:${room.deadline}` || room.phase === 'finished') break;
  }
}
export function act(room: Room, id: string, action: string, payload: Record<string, unknown>, now: number, roster?: Roster) {
  const p = room.players.find(p => p.id === id);
  if (!p) throw new GameError('이 방의 참가자가 아닙니다.', 403);
  if (action === 'leave') {
    if (room.phase === 'finished' || p.left) { p.left = true; return; }
    if (room.phase === 'waiting') {
      room.players = room.players.filter(q => q.id !== id);
      if (room.hostId === id) room.hostId = room.players.find(q => !q.bot)?.id || room.players[0]?.id || '';
      if (room.mode === 'online' && room.players.length < 2) room.deadline = null;
      if (!room.players.some(q => !q.bot)) finish(room, now);
      return;
    }
    p.left = true;
    if (p.outs < 3) { p.outs = 3; p.rank = alive(room).length + 1; }
    if (alive(room).length <= (room.mode === 'practice' ? 0 : 1)) finish(room, now);
    else if (room.phase === 'choosing' && room.turnId === id) nextTurn(room, now);
    else if (room.phase === 'cards' && p.cardIndex === null) {
      const index = room.deck.findIndex((_, i) => !room.players.some(q => q.cardIndex === i)); pickCard(room, p, index);
    }
    return;
  }
  if (p.left) throw new GameError('퇴장한 경기입니다.', 403);
  if (action === 'start') {
    if (id !== room.hostId) throw new GameError('방장만 시작할 수 있습니다.', 403);
    if (!roster) throw new GameError('선수 데이터가 준비되지 않았습니다.', 503);
    return begin(room, roster, now);
  }
  if (p.outs >= 3) throw new GameError('탈락 후에는 관전할 수 있습니다.', 409);
  if ((action === 'number' || action === 'answer') && payload.round !== room.round) throw new GameError('이미 다음 턴으로 넘어갔습니다.', 409);
  if (action === 'card') {
    if (room.phase !== 'cards') throw new GameError('카드 선택 시간이 아닙니다.', 409);
    pickCard(room, p, Number(payload.index));
  } else if (action === 'number') {
    if (room.phase !== 'choosing' || room.turnId !== id) throw new GameError('등번호를 부를 차례가 아닙니다.', 409);
    const number = String(payload.number ?? '').trim();
    if (!validNumbers(room).includes(number)) throw new GameError('출제 가능한 등번호를 입력해 주세요.');
    beginAnswer(room, number, now);
  } else if (action === 'answer') {
    if (room.phase !== 'answering' || now >= room.deadline!) throw new GameError('답변 시간이 끝났습니다.', 409);
    if (p.answer !== null) throw new GameError('이미 제출했습니다.', 409);
    const answer = String(payload.answer ?? '').trim();
    if (!answer || answer.length > 50) throw new GameError('선수 이름을 1~50자로 입력해 주세요.');
    p.answer = answer;
  } else throw new GameError('지원하지 않는 요청입니다.');
}
export function roomView(room: Room, id: string) {
  const me = room.players.find(p => p.id === id);
  if (!me) throw new GameError('이 방의 참가자가 아닙니다.', 403);
  const reveal = room.phase === 'reveal' || room.phase === 'finished';
  const spectating = me.outs >= 3 || me.left;
  return {
    id: room.id, code: room.code, mode: room.mode, phase: room.phase, hostId: room.hostId, meId: id,
    round: room.round, deadline: room.deadline, number: room.number, turnId: room.turnId,
    players: room.players.map(p => ({ id: p.id, nickname: p.nickname, team: p.team, bot: p.bot, outfit:p.outfit||'basic', outfitVariant:p.outfitVariant??'home',
      outs: p.outs, left: p.left, rank: p.rank, reward: p.reward, correct: p.correct,
      cardIndex: p.cardIndex, order: room.phase === 'cards' ? null : p.order,
      submitted: p.answer !== null, lastCorrect: reveal ? p.lastCorrect : null })),
    cards: room.deck.map((_, index) => ({ index, taken: room.players.some(p => p.cardIndex === index) })),
    me: { id, outs: me.outs, submitted: me.answer !== null, spectating,
      cardIndex: me.cardIndex, order: room.phase === 'cards' ? null : me.order },
    result: reveal ? room.results[id] || null : null,
    spectator: spectating ? { current: spectatorRound(room, reveal), history: room.roundHistory || [] } : null,
    updatedAt: room.roster?.updatedAt || null,
  };
}
