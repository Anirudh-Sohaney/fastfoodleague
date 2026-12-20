import type { AvatarTone, Badge, FeedPost, MyStats, Notification, Photo, Profile, Rivalry } from './types';
import type { RivalryLock } from './rules';

export type BoardRow = {
  id: string;
  username: string;
  first_name?: string;
  avatar_tone: AvatarTone;
  title: string | null;
  points: number;
  streak_days: number;
  rank: number;
  move: number;
};
export type BoardView = { rows: BoardRow[]; me: BoardRow | null; toPass: number | null };
export type Boards = Record<'friends' | 'everyone', Record<'week' | 'all', BoardView>>;
export type RecordCount = { wins: number; losses: number };
export type CardRow = {
  id: string;
  username: string;
  avatar_tone: string;
  title?: string | null;
  points?: number;
  streak_days?: number;
  direction?: string;
};
type Person = Partial<Profile> & Pick<Profile, 'id' | 'username' | 'avatarTone'>;
type ServerPost = FeedPost & { author: Person; participants?: Person[] };
type ServerNotification = Notification & { actor: Person };
export type Snapshot = {
  profiles: Profile[];
  /** Older backends provide paths through friend_avatars only. */
  avatars?: { id: string; avatar_path: string }[];
  cards: CardRow[];
  feed: ServerPost[];
  notifications: ServerNotification[];
  rivalries: {
    id: string;
    challenger_id: string;
    opponent_id: string;
    status: Rivalry['status'];
    days: number;
    starts_at: string | null;
    ends_at: string | null;
    challenger_points: number;
    opponent_points: number;
    winner_id: string | null;
    forfeited_by: string | null;
    created_at: string;
  }[];
  badges: Badge[];
  stats: { visits: number; total_spent_cents: number; top_chain: string | null; top_chain_visits: number | null };
  requests: (CardRow & { direction: string })[];
  blocked: CardRow[];
  shops: string[];
  lock: {
    reason: 'active' | 'outgoing' | 'cooldown';
    until: string | null;
    rival: string | null;
    won?: boolean;
    startsToday?: boolean;
  } | null;
  boards: Boards;
  records: Record<string, RecordCount>;
  candidates: CardRow[];
};

/** Public cards carry no first name or private statistics. Neutral fields only adapt the UI shape. */
export function cardProfile(c: CardRow): Profile {
  return {
    id: c.id,
    username: c.username,
    firstName: `@${c.username}`,
    avatarTone: c.avatar_tone as AvatarTone,
    title: c.title ?? null,
    totalPoints: c.points ?? 0,
    streakDays: c.streak_days ?? 0,
    weekPoints: 0,
    weekVisits: 0,
    visitCount: 0,
    totalSpentCents: 0,
    topChain: null,
    reachedAt: '',
  };
}

/** Attach approved photos (self and friends only) to the decoded profiles. */
export function withPhotos<T extends { profiles: Profile[]; people: Map<string, Profile> }>(data: T, photos: Map<string, Photo>): T {
  if (!photos.size) return data;
  const people = new Map(data.people);
  photos.forEach((photo, id) => {
    const p = people.get(id);
    if (p) people.set(id, { ...p, photo });
  });
  return { ...data, people, profiles: data.profiles.map((p) => (photos.has(p.id) ? { ...p, photo: photos.get(p.id) } : p)) };
}

export function decodeSnapshot(raw: Snapshot) {
  for (const board of ['friends', 'everyone'] as const) {
    for (const period of ['week', 'all'] as const) {
      if (!raw.boards[board][period].me) throw new Error('missing_own_row');
    }
  }
  const people = new Map<string, Profile>();
  const add = (p: Person) =>
    people.set(p.id, {
      ...cardProfile({ id: p.id, username: p.username, avatar_tone: p.avatarTone }),
      ...people.get(p.id),
      ...p,
    });
  raw.cards.forEach((c) => add(cardProfile(c)));
  raw.candidates.forEach((c) => add(cardProfile(c)));
  raw.requests.forEach((c) => add(cardProfile(c)));
  raw.blocked.forEach((c) => add(cardProfile(c)));
  raw.notifications.forEach((n) => add(n.actor));
  raw.feed.forEach((p) => {
    add(p.author);
    p.participants?.forEach(add);
  });
  // Full self/friend profiles take precedence over public-card adapters.
  raw.profiles.forEach(add);
  const lock: RivalryLock | null = !raw.lock
    ? null
    : raw.lock.reason === 'cooldown'
      ? {
          reason: 'cooldown',
          until: new Date(raw.lock.until!),
          won: !!raw.lock.won,
          startsToday: !!raw.lock.startsToday,
        }
      : { reason: raw.lock.reason, rivalId: raw.lock.rival! };
  const rivalries: Rivalry[] = raw.rivalries.map((r) => ({
    id: r.id,
    challengerId: r.challenger_id,
    opponentId: r.opponent_id,
    status: r.status,
    days: r.days,
    startsAt: r.starts_at ?? r.created_at,
    endsAt: r.ends_at ?? r.created_at,
    challengerPoints: r.challenger_points,
    opponentPoints: r.opponent_points,
    winnerId: r.winner_id,
    forfeitedBy: r.forfeited_by,
  }));
  const stats: MyStats = {
    visits: raw.stats.visits,
    totalSpentCents: raw.stats.total_spent_cents,
    topChain: raw.stats.top_chain ? { name: raw.stats.top_chain, visits: raw.stats.top_chain_visits ?? 0 } : null,
  };
  return {
    ...raw,
    people,
    profiles: raw.profiles,
    rivalries,
    stats,
    rivalryLock: lock,
    incomingRequests: raw.requests.filter((r) => r.direction === 'incoming').map((r) => people.get(r.id)!),
    sentRequests: raw.requests.filter((r) => r.direction === 'outgoing').map((r) => r.id),
    blocked: raw.blocked.map((r) => people.get(r.id)!),
  };
}
