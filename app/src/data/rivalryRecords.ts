import type { Rivalry } from './types';

/** Count both players' finished rivalries, including matches against each other. */
export function rivalryRecords(rivalries: Rivalry[], rivalId: string, meId: string) {
  const me = { wins: 0, losses: 0 };
  const rival = { wins: 0, losses: 0 };
  for (const { status, winnerId, challengerId, opponentId } of rivalries) {
    if (status !== 'done' || !winnerId) continue;
    if (challengerId === meId || opponentId === meId) me[winnerId === meId ? 'wins' : 'losses']++;
    if (challengerId === rivalId || opponentId === rivalId) rival[winnerId === rivalId ? 'wins' : 'losses']++;
  }
  return { me, rival };
}
