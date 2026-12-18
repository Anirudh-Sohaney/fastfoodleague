import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  ME_ID,
  seedBadges,
  seedFeed,
  seedNotifications,
  seedProfiles,
  seedRivalries,
  seedStats,
  seedStrangers,
} from './mock';
import type { FeedPost, ParsedReceipt, Profile, ReceiptQuote, Rivalry } from './types';

// In-memory app state. Every action here maps to a Supabase query or Edge
// Function in the spec; swap the bodies, keep the signatures.

type Session = { signedIn: boolean; firstName: string; username: string; birthYear: number | null };

type Store = {
  session: Session;
  me: Profile;
  profiles: Profile[];
  friends: Profile[];
  strangers: Profile[];
  feed: FeedPost[];
  rivalries: Rivalry[];
  badges: typeof seedBadges;
  stats: typeof seedStats;
  notifications: typeof seedNotifications;
  sentRequests: string[];
  incomingRequests: Profile[];
  respondToFriend: (id: string, accept: boolean) => void;
  blocked: Profile[];
  reminder: { enabled: boolean; hour: number; minute: number };
  pushPrefs: { friendLogs: boolean; rivalries: boolean };
  profile: (id: string) => Profile | undefined;
  signIn: (s: Omit<Session, 'signedIn'>) => void;
  signOut: () => void;
  deleteAccount: () => void;
  logReceipt: (r: ParsedReceipt, q: ReceiptQuote) => void;
  respondToRivalry: (id: string, accept: boolean) => void;
  createRivalry: (opponentId: string, days: number) => void;
  sendFriendRequest: (id: string) => void;
  block: (id: string) => void;
  unblock: (id: string) => void;
  report: (targetUserId: string, postId?: string) => void;
  markNotificationsRead: () => void;
  setReminder: (r: Store['reminder']) => void;
  setPushPrefs: (p: Store['pushPrefs']) => void;
  setTitle: (title: string) => void;
};

type ActionKey = Exclude<{ [K in keyof Store]: Store[K] extends (...args: never[]) => unknown ? K : never }[keyof Store], 'profile'>;
type GameplayStore = Omit<Store, 'notifications' | 'reminder' | 'pushPrefs'>;
const GameplayCtx = createContext<GameplayStore | null>(null);

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ signedIn: false, firstName: '', username: '', birthYear: null });
  const [profiles, setProfiles] = useState(seedProfiles);
  const [feed, setFeed] = useState(seedFeed);
  const [rivalries, setRivalries] = useState(seedRivalries);
  const [stats, setStats] = useState(seedStats);
  const [notifications, setNotifications] = useState(seedNotifications);
  const [sentRequests, setSentRequests] = useState<string[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [incomingIds, setIncomingIds] = useState<string[]>(['u_nina']);
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [reminder, setReminder] = useState({ enabled: true, hour: 9, minute: 0 });
  const [pushPrefs, setPushPrefs] = useState({ friendLogs: true, rivalries: true });

  const all = useMemo(
    () => [...profiles, ...seedStrangers.filter((p) => !profiles.some((q) => q.id === p.id))],
    [profiles],
  );
  const profile = useCallback((id: string) => all.find((p) => p.id === id), [all]);

  const { signedIn, firstName, username } = session;
  const me = useMemo(() => {
    const base = profiles.find((p) => p.id === ME_ID)!;
    return signedIn && firstName
      ? { ...base, firstName, username: username || base.username }
      : base;
  }, [profiles, signedIn, firstName, username]);

  const visibleProfiles = useMemo(
    () => profiles.filter((p) => !blockedIds.includes(p.id)).map((p) => (p.id === ME_ID ? me : p)),
    [profiles, blockedIds, me],
  );
  const friends = useMemo(() => profiles.filter((p) => p.id !== ME_ID && !blockedIds.includes(p.id)), [profiles, blockedIds]);
  const strangers = useMemo(() => seedStrangers.filter((p) => !blockedIds.includes(p.id) && !addedIds.includes(p.id)), [blockedIds, addedIds]);
  const visibleFeed = useMemo(() => feed.filter((p) => p.kind === 'rivalry_result'
    ? !blockedIds.includes(p.winnerId) && !blockedIds.includes(p.loserId)
    : !blockedIds.includes(p.userId)), [feed, blockedIds]);
  const visibleRivalries = useMemo(() => rivalries.filter((r) => !blockedIds.includes(r.challengerId) && !blockedIds.includes(r.opponentId)), [rivalries, blockedIds]);
  const visibleNotifications = useMemo(() => notifications.filter((n) => !blockedIds.includes(n.userId)), [notifications, blockedIds]);
  const incomingRequests = useMemo(() => seedStrangers.filter((p) => incomingIds.includes(p.id) && !blockedIds.includes(p.id)), [incomingIds, blockedIds]);
  const blocked = useMemo(() => all.filter((p) => blockedIds.includes(p.id)), [all, blockedIds]);

  // Actions capture only stable setters; updates read the latest state through updaters.
  const actions = useMemo(() => ({
    respondToFriend: (id, accept) => {
      setIncomingIds((ids) => ids.filter((x) => x !== id));
      if (accept) {
        const p = seedStrangers.find((x) => x.id === id);
        if (p) {
          setAddedIds((a) => [...a, id]);
          setProfiles((ps) => [...ps, p]);
        }
      }
    },
    signIn: (s) => setSession({ ...s, signedIn: true }),
    signOut: () => setSession({ signedIn: false, firstName: '', username: '', birthYear: null }),
    deleteAccount: () => setSession({ signedIn: false, firstName: '', username: '', birthYear: null }),
    logReceipt: (r, q) => {
      const now = new Date().toISOString();
      setFeed((f) => [
        { id: `p_${Date.now()}`, kind: 'logged', userId: ME_ID, chain: r.chain, points: q.points, createdAt: now },
        ...f,
      ]);
      setProfiles((ps) =>
        ps.map((p) => (p.id === ME_ID ? {
                ...p,
                totalPoints: p.totalPoints + q.points,
                visitCount: p.visitCount + 1,
                totalSpentCents: p.totalSpentCents + r.totalCents,
                weekPoints: p.weekPoints + q.points,
                weekVisits: p.weekVisits + 1,
                reachedAt: now,
              } : p)),
      );
      setStats((s) => ({ ...s, visits: s.visits + 1, totalSpentCents: s.totalSpentCents + r.totalCents }));
      setRivalries((rs) =>
        rs.map((rv) => {
          if (rv.status !== 'active') return rv;
          if (rv.challengerId === ME_ID) return { ...rv, challengerPoints: rv.challengerPoints + q.points };
          if (rv.opponentId === ME_ID) return { ...rv, opponentPoints: rv.opponentPoints + q.points };
          return rv;
        }),
      );
    },
    respondToRivalry: (id, accept) =>
      setRivalries((rs) =>
        accept
          ? rs.map((r) =>
              r.id === id
                ? {
                    ...r,
                    status: 'active' as const,
                    startsAt: new Date().toISOString(),
                    endsAt: new Date(Date.now() + r.days * 864e5).toISOString(),
                  }
                : r,
            )
          : rs.filter((r) => r.id !== id),
      ),
    createRivalry: (opponentId, days) =>
      setRivalries((rs) => [
        ...rs,
        {
          id: `r_${Date.now()}`,
          challengerId: ME_ID,
          opponentId,
          status: 'pending',
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + days * 864e5).toISOString(),
          challengerPoints: 0,
          opponentPoints: 0,
          winnerId: null,
          days,
        },
      ]),
    sendFriendRequest: (id) => setSentRequests((s) => (s.includes(id) ? s : [...s, id])),
    block: (id) => setBlockedIds((b) => (b.includes(id) ? b : [...b, id])),
    unblock: (id) => setBlockedIds((b) => b.filter((x) => x !== id)),
    report: () => {},
    markNotificationsRead: () => setNotifications((ns) => ns.map((n) => ({ ...n, read: true }))),
    setReminder,
    setPushPrefs,
    setTitle: (title) => setProfiles((ps) => ps.map((p) => (p.id === ME_ID ? { ...p, title } : p))),
  } satisfies Pick<Store, ActionKey>), []);

  const gameplay = useMemo<GameplayStore>(() => ({
    session, me, profiles: visibleProfiles, friends, strangers, feed: visibleFeed,
    rivalries: visibleRivalries, badges: seedBadges, stats, sentRequests,
    incomingRequests, blocked, profile, ...actions,
  }), [session, me, visibleProfiles, friends, strangers, visibleFeed, visibleRivalries,
    stats, sentRequests, incomingRequests, blocked, profile, actions]);
  const value = useMemo<Store>(() => ({
    ...gameplay, notifications: visibleNotifications, reminder, pushPrefs,
  }), [gameplay, visibleNotifications, reminder, pushPrefs]);

  return <Ctx.Provider value={value}><GameplayCtx.Provider value={gameplay}>{children}</GameplayCtx.Provider></Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

export function useGameplayStore() {
  const s = useContext(GameplayCtx);
  if (!s) throw new Error('useGameplayStore outside StoreProvider');
  return s;
}

export { ME_ID };
