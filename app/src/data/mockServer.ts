import { VISIT_CAP_CENTS } from './rules';
import type { EveryoneBoard, ParsedReceipt, Profile, PublicCard, ReceiptQuote } from './types';

// Stand-in for the `submit-receipt` Edge Function until Supabase is connected.
// The real app never scores on the device; this file is deleted once the
// function exists, and screens keep consuming the same ReceiptQuote shape.

export function quoteReceipt(receipt: ParsedReceipt, multiplier = 1): ReceiptQuote {
  // Points are the money spent, $1 = 1 point, capped at $30 a visit. The multiplier
  // (Power Day) applies after the cap.
  const countedCents = Math.min(receipt.totalCents, VISIT_CAP_CENTS);
  return { points: Math.round((countedCents * multiplier) / 100), countedCents, multiplier };
}

/** Sample of what ML Kit parsing returns for the receipt in the camera mock. */
export function sampleParsedReceipt(): ParsedReceipt {
  const d = new Date();
  d.setHours(2, 13, 0, 0);
  return {
    chain: 'Taco Bell',
    storeNumber: '031245',
    purchasedAt: d.toISOString(),
    totalCents: 1247,
    orderNumber: '4471',
    lines: [
      { label: '1 CRUNCHWRAP', amount: '6.49' },
      { label: '1 NACHO FRIES', amount: '2.79' },
      { label: '1 LG DRINK', amount: '2.39' },
    ],
  };
}

export type Period = 'week' | 'all';
export const periodPoints = (p: Profile, period: Period) => (period === 'week' ? p.weekPoints : p.totalPoints);

const EVERYONE_TOP = 100;

/** Highest points first; ties go to whoever reached the score first. */
export const byPoints = (period: Period) => (a: Profile, b: Profile) =>
  periodPoints(b, period) - periodPoints(a, period) || a.reachedAt.localeCompare(b.reachedAt);

// Mock only: a fixed spread of small rank changes (mostly holding, some up, some down).
const MOVES = [0, 0, 0, 1, 2, -1, 0, 3, -2, 1, -1, 0] as const;

/**
 * Places each player gained since yesterday, given today's ranking. The server keeps a
 * daily snapshot of ranks and diffs against it; the mock picks a stable fake per player.
 */
export function rankMoves(ranked: Profile[], period: Period): Map<string, number> {
  return new Map(ranked.map((p, i) => {
    let h = period === 'week' ? 7 : 0;
    for (let c = 0; c < p.id.length; c++) h = (h * 31 + p.id.charCodeAt(c)) | 0;
    // Nobody climbs past #1 or falls off the bottom.
    return [p.id, Math.max(i + 1 - ranked.length, Math.min(i, MOVES[Math.abs(h) % MOVES.length]))];
  }));
}

/**
 * Stand-in for the server's `everyone_leaderboard(period)` function: the top 100 plus
 * the viewer's own row, as public cards only. Players who opted out are left off for
 * other viewers, but the viewer always sees their own rank.
 */
export function everyoneLeaderboard(
  players: Profile[],
  viewer: Profile,
  period: Period,
  hidden: ReadonlySet<string>,
): EveryoneBoard {
  const ranked = players.filter((p) => p.id === viewer.id || !hidden.has(p.id)).sort(byPoints(period));
  const moves = rankMoves(ranked, period);
  const card = (p: Profile, i: number): PublicCard => ({
    id: p.id,
    username: p.username,
    avatarTone: p.avatarTone,
    title: p.title,
    rank: i + 1,
    points: periodPoints(p, period),
    streak: p.streakDays,
    move: moves.get(p.id) ?? 0,
  });
  const mine = ranked.findIndex((p) => p.id === viewer.id);
  const me = card(ranked[mine], mine);
  const above = mine > 0 ? periodPoints(ranked[mine - 1], period) : null;
  return {
    top: ranked.slice(0, EVERYONE_TOP).map(card),
    me,
    toPass: above === null ? null : above - me.points + 1,
  };
}
