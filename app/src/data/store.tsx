import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  ME_ID,
  seedBadges,
  seedFeed,
  seedNotifications,
  seedEveryone,
  seedProfiles,
  seedRivalries,
  seedStats,
  seedStrangers,
} from './mock';
import type { FeedPost, ParsedReceipt, Profile, ReceiptQuote, Rivalry } from './types';

// In-memory app state. Every action here maps to a Supabase query or Edge
// Function in the spec; swap the bodies, keep the signatures.

type Session = {
  signedIn: boolean;
  firstName: string;
  username: string;
  birthYear: number | null;
  /** False right after sign-up, until the user leaves the first-run invite screen. */
  onboarded: boolean;
};
type SignInInput = Omit<Session, 'signedIn' | 'onboarded'>;
const SIGNED_OUT: Session = { signedIn: false, firstName: '', username: '', birthYear: null, onboarded: false };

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
  /** First name for you and your friends; `@username` for everyone else (strangers never see first names). */
  nameOf: (p: Profile) => string;
  /** Every player the Everyone board ranks (others, friends and you), minus blocked users. */
  everyone: Profile[];
  /** "Show me on the Everyone leaderboard" in Settings. */
  showOnEveryone: boolean;
  setShowOnEveryone: (on: boolean) => void;
  /** `isNew`: a brand-new account (no friends, no runs), which starts on the invite screen. */
  signIn: (s: SignInInput, opts?: { isNew?: boolean }) => void;
  finishOnboarding: () => void;
  /** How many times the user shared or copied their invite link. */
  invitesSent: number;
  markInviteSent: () => void;
  signOut: () => void;
  deleteAccount: () => void;
  logReceipt: (r: ParsedReceipt, q: ReceiptQuote) => void;
  respondToRivalry: (id: string, accept: boolean) => void;
  createRivalry: (opponentId: string, days: number) => void;
  sendFriendRequest: (id: string) => void;
  /** Unfriend; the other person isn't notified. */
  removeFriend: (id: string) => void;
  block: (id: string) => void;
  unblock: (id: string) => void;
  report: (targetUserId: string, postId?: string) => void;
  markNotificationsRead: () => void;
  setReminder: (r: Store['reminder']) => void;
  setPushPrefs: (p: Store['pushPrefs']) => void;
  setTitle: (title: string) => void;
};

type ActionKey = Exclude<{ [K in keyof Store]: Store[K] extends (...args: never[]) => unknown ? K : never }[keyof Store], 'profile' | 'nameOf'>;
type GameplayStore = Omit<Store, 'notifications' | 'reminder' | 'pushPrefs'>;
const GameplayCtx = createContext<GameplayStore | null>(null);

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(SIGNED_OUT);
  const [invitesSent, setInvitesSent] = useState(0);
  const [badges, setBadges] = useState(seedBadges);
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
  const [showOnEveryone, setShowOnEveryone] = useState(true);

  const all = useMemo(
    () => [...profiles, ...[...seedProfiles, ...seedStrangers].filter((p) => !profiles.some((q) => q.id === p.id)), ...seedEveryone],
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
  // Anyone findable by username who isn't a friend yet (for a new account, that includes the seed friends).
  const strangers = useMemo(
    () => [...seedProfiles, ...seedStrangers].filter(
      (p) => p.id !== ME_ID && !profiles.some((q) => q.id === p.id) && !blockedIds.includes(p.id) && !addedIds.includes(p.id),
    ),
    [profiles, blockedIds, addedIds],
  );
  const visibleFeed = useMemo(() => feed.filter((p) => p.kind === 'rivalry_result'
    ? !blockedIds.includes(p.winnerId) && !blockedIds.includes(p.loserId)
    : !blockedIds.includes(p.userId)), [feed, blockedIds]);
  const visibleRivalries = useMemo(() => rivalries.filter((r) => !blockedIds.includes(r.challengerId) && !blockedIds.includes(r.opponentId)), [rivalries, blockedIds]);
  const visibleNotifications = useMemo(() => notifications.filter((n) => !blockedIds.includes(n.userId)), [notifications, blockedIds]);
  const incomingRequests = useMemo(() => seedStrangers.filter((p) => incomingIds.includes(p.id) && !blockedIds.includes(p.id)), [incomingIds, blockedIds]);
  const everyone = useMemo(
    () => [
      // Players who aren't your friends (seed friends count here for a new account), then friends and you.
      ...[...seedEveryone, ...seedProfiles].filter(
        (p) => p.id !== ME_ID && !blockedIds.includes(p.id) && !profiles.some((q) => q.id === p.id),
      ),
      ...visibleProfiles,
    ],
    [blockedIds, profiles, visibleProfiles],
  );
  const nameOf = useCallback(
    (p: Profile) => (p.id === ME_ID || friends.some((f) => f.id === p.id) ? p.firstName : `@${p.username}`),
    [friends],
  );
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
    signIn: (s, opts) => {
      const isNew = !!opts?.isNew;
      // A returning sign-in gets the seeded test account; a new sign-up starts empty.
      const seedMe = seedProfiles.find((p) => p.id === ME_ID)!;
      setProfiles(isNew ? [{
        ...seedMe,
        title: null,
        totalPoints: 0,
        visitCount: 0,
        weekPoints: 0,
        weekVisits: 0,
        totalSpentCents: 0,
        topChain: null,
        reachedAt: new Date().toISOString(),
        streakDays: 0,
      }] : seedProfiles);
      setFeed(isNew ? [] : seedFeed);
      setRivalries(isNew ? [] : seedRivalries);
      setStats(isNew ? { visits: 0, totalSpentCents: 0, topChain: null } : seedStats);
      setBadges(isNew ? seedBadges.map((b) => ({
        ...b,
        earnedAt: null,
        progress: b.progress ? { ...b.progress, current: 0 } : null,
      })) : seedBadges);
      setNotifications(isNew ? [] : seedNotifications);
      setIncomingIds(isNew ? [] : ['u_nina']);
      setAddedIds([]);
      setSentRequests([]);
      setInvitesSent(0);
      setSession({ ...s, signedIn: true, onboarded: !isNew });
    },
    finishOnboarding: () => setSession((s) => ({ ...s, onboarded: true })),
    markInviteSent: () => setInvitesSent((n) => n + 1),
    signOut: () => setSession(SIGNED_OUT),
    deleteAccount: () => setSession(SIGNED_OUT),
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
    removeFriend: (id) => {
      setProfiles((ps) => ps.filter((p) => p.id !== id || p.id === ME_ID));
      setAddedIds((a) => a.filter((x) => x !== id));
    },
    block: (id) => setBlockedIds((b) => (b.includes(id) ? b : [...b, id])),
    unblock: (id) => setBlockedIds((b) => b.filter((x) => x !== id)),
    report: () => {},
    markNotificationsRead: () => setNotifications((ns) => ns.map((n) => ({ ...n, read: true }))),
    setReminder,
    setPushPrefs,
    setShowOnEveryone,
    setTitle: (title) => setProfiles((ps) => ps.map((p) => (p.id === ME_ID ? { ...p, title } : p))),
  } satisfies Pick<Store, ActionKey>), []);

  const gameplay = useMemo<GameplayStore>(() => ({
    session, me, profiles: visibleProfiles, friends, strangers, feed: visibleFeed,
    rivalries: visibleRivalries, badges, stats, sentRequests,
    incomingRequests, blocked, profile, nameOf, everyone, showOnEveryone, invitesSent, ...actions,
  }), [session, me, visibleProfiles, friends, strangers, visibleFeed, visibleRivalries, badges,
    stats, sentRequests, incomingRequests, blocked, profile, nameOf, everyone, showOnEveryone, invitesSent, actions]);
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
