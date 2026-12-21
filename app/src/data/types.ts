// Shapes mirror the Supabase tables in the build spec so the mock layer can be
// swapped for real queries without touching screens.

export type AvatarTone = 'primary' | 'win' | 'highlight' | 'soft' | 'ink';

/** A profile photo URL plus a stable cache key (the storage path), so a re-signed URL doesn't reload it. */
export type Photo = { uri: string; key: string };

export type Profile = {
  id: string;
  /** Self and friends only, after the server's content check. Strangers never have one. */
  photo?: Photo | null;
  username: string;
  firstName: string;
  avatarTone: AvatarTone;
  title: string | null;
  totalPoints: number;
  /** Counted visits, all time. */
  visitCount: number;
  /** Points and counted visits since Monday 12:00 AM US Central. */
  weekPoints: number;
  weekVisits: number;
  /** Sum of counted visits' order totals, all time. Friends can see it; points stay the ranking. */
  totalSpentCents: number;
  /** Chain with the most counted visits, or null before the first visit. */
  topChain: string | null;
  /** When total_points was reached; ties go to whoever got there first. */
  reachedAt: string;
  /**
   * Days in a row (US Central) with at least one counted visit, ending today or
   * yesterday. Computed by the server; the app only displays it.
   */
  streakDays: number;
};

/**
 * What the Everyone board shows about any player: no first name, visits, chains,
 * times or spend. Mirrors the server's `everyone_leaderboard` function.
 */
export type PublicCard = {
  id: string;
  username: string;
  avatarTone: AvatarTone;
  title: string | null;
  rank: number;
  points: number;
  streak: number;
  /** Places gained since yesterday's ranks (negative = dropped, 0 = held). */
  move: number;
};

export type EveryoneBoard = {
  /** Top 100 for the period. */
  top: PublicCard[];
  /** The viewer's own card, wherever they rank. */
  me: PublicCard;
  /** Points the viewer needs to pass the player one rank above, or null at #1. */
  toPass: number | null;
};

export type FeedPost =
  | { id: string; kind: 'logged'; userId: string; chain: string; points: number; createdAt: string }
  | { id: string; kind: 'badge'; userId: string; badgeName: string; reason: string; createdAt: string }
  | {
      id: string;
      kind: 'rivalry_result';
      winnerId: string;
      loserId: string;
      winnerPoints: number;
      loserPoints: number;
      tie?: boolean;
      forfeitedBy?: string | null;
      createdAt: string;
    };

export type RivalryStatus = 'pending' | 'active' | 'done';

export type Rivalry = {
  id: string;
  challengerId: string;
  opponentId: string;
  status: RivalryStatus;
  startsAt: string;
  endsAt: string;
  challengerPoints: number;
  opponentPoints: number;
  winnerId: string | null;
  /** Rivalry length the challenger picked. The clock starts when the friend accepts. */
  days: number;
  /** Who gave up, when the rivalry ended by forfeit (the other player won). */
  forfeitedBy?: string | null;
  /** Dev only: this rivalry's multiplier day no longer makes you wait (test accounts). */
  waitSkipped?: boolean;
};

export type BadgeId =
  | 'drive-thru-demon'
  | 'big-spender'
  | 'baja-blast-addict'
  | 'loyal-soldier'
  | 'the-tourist'
  | 'heavyweight-champ';

export type Badge = {
  id: BadgeId;
  name: string;
  description: string;
  earnedAt: string | null;
  progress: { current: number; total: number; unit: string } | null;
};

export type MyStats = {
  visits: number;
  totalSpentCents: number;
  topChain: { name: string; visits: number } | null;
};

export type ParsedReceipt = {
  chain: string;
  storeNumber: string;
  purchasedAt: string;
  totalCents: number;
  orderNumber: string | null;
  lines: { label: string; amount: string }[];
};

export type ReceiptQuote = {
  /** One point per counted dollar, times any active multiplier, rounded to a whole point. */
  points: number;
  /** The part of the order total that earns points: the total, capped at $30. */
  countedCents: number;
  /** 1 normally; 1.5 on a Power Day, 0.75 the day after losing a rivalry. */
  multiplier: number;
};

export type Notification = {
  id: string;
  /** `logged`: your own receipt, kept as a short log history. */
  kind: 'friend_request' | 'rivalry' | 'passed' | 'badge' | 'logged' | 'reaction';
  userId: string;
  text: string;
  createdAt: string;
  read: boolean;
};

/** Preset reactions for players on Everyone. The server holds the same list (`send_reaction`). */
export const REACTIONS = [
  { id: 'streak', line: 'Nice streak' },
  { id: 'coming', line: 'Coming for your spot' },
  { id: 'grind', line: 'Respect the grind' },
  { id: 'legend', line: 'Absolute legend' },
  { id: 'salad', line: 'Eat a vegetable' },
] as const;
export type ReactionId = (typeof REACTIONS)[number]['id'];
