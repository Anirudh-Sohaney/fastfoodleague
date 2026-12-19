// Game rules the app shows. The server owns the real values (see docs/PRD.md, Rivalries).

/** How long a rivalry can run. The challenger picks one. */
export const RIVALRY_LENGTHS = [
  { days: 3, label: '3 days', note: 'Quick beef' },
  { days: 7, label: '1 week', note: 'The classic' },
  { days: 14, label: '2 weeks', note: 'The long game' },
] as const;

export const DEFAULT_RIVALRY_DAYS = 7;

/** Open challenges you can have out to non-friends at once, so nobody spams strangers. */
export const STRANGER_CHALLENGES_MAX = 3;

/** A streak shows (flame and count) from 2 days in a row; from 7 the avatar gets a fire ring. */
export const STREAK_SHOW = 2;
export const STREAK_FIRE = 7;

/** Only the first $30 of an order earns points ($1 = 1 point). Bigger orders still log. */
export const VISIT_CAP_CENTS = 3000;
export const VISIT_CAP_LABEL = `$${VISIT_CAP_CENTS / 100}`;

/**
 * Rivalry stakes. The day after a rivalry ends, the winner's receipts earn 1.5x points
 * (a Power Day) and the loser's earn 0.9x. A tie gives no boost to either.
 */
export const POWER_DAY = { win: 1.5, lose: 0.9 } as const;

export const rivalryLength = (days: number) =>
  RIVALRY_LENGTHS.find((l) => l.days === days)?.label ?? `${days} days`;

/** Worked example for the stakes screen: a $30 order scores 30 points before any boost. */
export const POWER_DAY_EXAMPLE = { chain: 'Taco Bell', dollars: 30, points: 30 } as const;
