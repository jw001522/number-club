// KBO Search exposes four player positions. Unknown roles are not valid answers.
const PLAYER_POSITION = /^(투수|포수|내야수|외야수)(?:\s|\(|$)/;
const STAFF_POSITION = /감독|코치|트레이너|매니저|코칭|스태프|스탭|coach|manager|trainer/i;
const STAFF_PROFILE = /(?:coach|manager|trainer)[^/]*(?:\/|\.|$)/i;

export function isQuizPlayer(person) {
  // A retired-number honoree remains the answer even if they now coach a team.
  if (person?.retired === true) return true;
  if (!person || typeof person.position !== 'string') return false;
  const position = person.position.normalize('NFKC').trim();
  if (STAFF_POSITION.test(position) || !PLAYER_POSITION.test(position)) return false;
  if (typeof person.profileUrl === 'string') {
    try {
      if (STAFF_PROFILE.test(new URL(person.profileUrl, 'https://www.koreabaseball.com').pathname)) return false;
    } catch { return false; }
  }
  return true;
}

/** Filter without mutating cached snapshots; retain raw source-count evidence. */
export function sanitizeTeam(team) {
  const original = Array.isArray(team?.players) ? team.players : [];
  const players = original.filter(isQuizPlayer);
  const sourceCount = Number.isInteger(team?.sourceCount)
    ? team.sourceCount : original.filter(p => p.retired !== true).length;
  const playerCount = players.filter(p => p.retired !== true).length;
  return { ...team, players, sourceCount, playerCount, excludedCount: sourceCount - playerCount };
}

export function sanitizeRoster(roster) {
  return { ...roster, answerPolicy: 'players-only-v1', teams: roster.teams.map(sanitizeTeam) };
}

/** Expected count refers to every source row, before coaches/unknown roles are removed. */
export function hasCompleteTeamCounts(team) {
  return team?.complete === true && Number.isInteger(team.expectedCount)
    && team.expectedCount > 0 && team.expectedCount === team.sourceCount
    && Number.isInteger(team.excludedCount) && team.excludedCount >= 0
    && team.playerCount > 0
    && team.sourceCount === team.playerCount + team.excludedCount
    && Array.isArray(team.players) && team.players.every(isQuizPlayer)
    && team.playerCount === team.players.filter(p => p.retired !== true).length;
}
