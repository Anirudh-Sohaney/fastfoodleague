// Game rules the app shows. The server owns the real values (see docs/PRD.md, Rivalries).

import type { Rivalry } from './types';

/** How long a rivalry can run. The challenger picks one. */
export const RIVALRY_LENGTHS = [
  { days: 3, label: '3 days', note: 'Quick beef' },
  { days: 7, label: '1 week', note: 'The classic' },
  { days: 14, label: '2 weeks', note: 'The long game' },
] as const;

export const DEFAULT_RIVALRY_DAYS = 7;


/** A streak shows (flame and count) from 2 days in a row; from 7 the avatar gets a fire ring. */
export const STREAK_SHOW = 2;
export const STREAK_FIRE = 7;

/** Only the first $30 of an order earns points ($1 = 1 point). Bigger orders still log. */
export const VISIT_CAP_CENTS = 3000;
export const VISIT_CAP_LABEL = `$${VISIT_CAP_CENTS / 100}`;

/**
 * Rivalry stakes. The day after a rivalry ends, the winner's receipts earn 1.5x points
 * (a Power Day) and the loser's earn 0.75x. A tie gives no boost to either.
 */
export const POWER_DAY = { win: 1.5, lose: 0.75 } as const;

export const rivalryLength = (days: number) =>
  RIVALRY_LENGTHS.find((l) => l.days === days)?.label ?? `${days} days`;

/** Worked example for the stakes screen: a $30 order scores 30 points before any boost. */
export const POWER_DAY_EXAMPLE = { chain: 'Taco Bell', dollars: 30, points: 30 } as const;

// ---------- One rivalry at a time ----------

const CENTRAL = 'America/Chicago';
const centralDate = new Intl.DateTimeFormat('en-CA', { timeZone: CENTRAL, year: 'numeric', month: '2-digit', day: '2-digit' });
const centralHour = new Intl.DateTimeFormat('en-US', { timeZone: CENTRAL, hour: 'numeric', hourCycle: 'h23' });

/** 12:00 AM US Central at the start of the day `days` after the Central date of `at`. */
function centralMidnightAfter(at: Date, days: number): Date {
  const [y, m, d] = centralDate.format(at).split('-').map(Number);
  const ymd = new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
  // Central midnight is 05:00 or 06:00 UTC depending on daylight saving time.
  for (const h of ['05', '06']) {
    const t = new Date(`${ymd}T${h}:00:00Z`);
    if (Number(centralHour.format(t)) === 0) return t;
  }
  return new Date(`${ymd}T06:00:00Z`);
}

/**
 * Why you can't start (or accept) a rivalry right now. One rivalry at a time: not while one is
 * active, and not until the Power Day or 0.75x day from your last decided rivalry is over (the
 * US Central day after it ended), so a multiplier never lands inside a rivalry. A challenge
 * you sent blocks sending another, but you can still accept one.
 */
export type RivalryLock =
  | { reason: 'active' | 'outgoing'; rivalId: string }
  | { reason: 'cooldown'; won: boolean; until: Date; startsToday: boolean };

export function rivalryLock(rivalries: Rivalry[], me: string, now = new Date()): RivalryLock | null {
  const mine = rivalries.filter((r) => r.challengerId === me || r.opponentId === me);
  const other = (r: Rivalry) => (r.challengerId === me ? r.opponentId : r.challengerId);
  const active = mine.find((r) => r.status === 'active');
  if (active) return { reason: 'active', rivalId: other(active) };
  let cooldown: RivalryLock | null = null;
  for (const r of mine) {
    if (r.status !== 'done' || !r.winnerId || r.waitSkipped) continue;
    const until = centralMidnightAfter(new Date(r.endsAt), 2);
    if (until > now && (!cooldown || (cooldown.reason === 'cooldown' && until > cooldown.until))) {
      cooldown = { reason: 'cooldown', won: r.winnerId === me, until, startsToday: centralMidnightAfter(new Date(r.endsAt), 1) > now };
    }
  }
  if (cooldown) return cooldown;
  const out = mine.find((r) => r.status === 'pending' && r.challengerId === me);
  return out ? { reason: 'outgoing', rivalId: other(out) } : null;
}

/** One line explaining a lock. `name` is the other player, as `nameOf` shows them. */
export function rivalryLockText(lock: RivalryLock, name?: string): string {
  if (lock.reason !== 'cooldown') {
    return lock.reason === 'active'
      ? `One rivalry at a time. Finish the one with ${name ?? 'your rival'} first.`
      : `Your challenge to ${name ?? 'them'} is still waiting. Cancel it to challenge someone else.`;
  }
  const day = lock.won ? 'Power Day' : `${POWER_DAY.lose}x day`;
  return lock.startsToday
    ? `Your ${day} is tomorrow. New rivalries open after it ends.`
    : `Your ${day} ends at midnight. New rivalries open after that.`;
}
