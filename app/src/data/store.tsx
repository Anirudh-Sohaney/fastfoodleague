import type { Session as AuthSession } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useExpiryClock } from '@/hooks/useExpiryClock';
import { groupStops, readNeighborhood, recent, visiblePosts, type Stop } from '@/lib/block';
import { chainName } from '@/lib/chains';
import { money } from '@/lib/format';
import * as auth from '@/lib/auth';
import * as avatar from '@/lib/avatar';
import type { Picked } from '@/lib/avatar';
import { supabase, supabaseConfigured } from '@/lib/supabase';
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
import { rivalryLock, type RivalryLock } from './rules';
import type { Badge, FeedPost, ParsedReceipt, Profile, ReactionId, ReceiptQuote, Rivalry } from './types';
import { useServerData } from './useServerData';
import type { Boards, RecordCount } from './serverState';

// Auth and demo state live here. Real accounts override gameplay with server RPC responses below.

type Session = {
  signedIn: boolean;
  firstName: string;
  username: string;
  birthYear: number | null;
  /** False right after sign-up, until the user leaves the first-run invite screen. */
  onboarded: boolean;
};
type SignInInput = Omit<Session, 'signedIn' | 'onboarded'>;

/**
 * Real accounts (Supabase). `ready` turns true once the saved session has been checked on launch.
 * `needsProfile`: signed in with Supabase but sign-up isn't finished (no profile yet); the value says
 * which step comes next (email sign-ups give a birth year first).
 */
export type AuthState = {
  ready: boolean;
  needsProfile: null | 'email' | 'social';
  /** True when the unfinished sign-up was restored at launch, so Welcome should jump back into it. */
  resume: boolean;
};
const PROFILE_CACHE = 'ffl.me';
const SIGNED_OUT: Session = { signedIn: false, firstName: '', username: '', birthYear: null, onboarded: false };

type Store = {
  isDemo: boolean;
  backend: null | { loading: boolean; ready: boolean; error: string | null; refresh: () => Promise<void> };
  boards: Boards | null;
  records: Record<string, RecordCount> | null;
  candidates: Profile[];
  searchUsers: (query: string, rivals: boolean, signal: AbortSignal) => Promise<Profile[]>;
  /** Another player's earned badges (anyone the viewer can see on a board). */
  playerBadges: (id: string, signal: AbortSignal) => Promise<Badge[]>;
  session: Session;
  me: Profile;
  profiles: Profile[];
  friends: Profile[];
  strangers: Profile[];
  feed: FeedPost[];
  stops: Stop[];
  rivalries: Rivalry[];
  badges: typeof seedBadges;
  stats: typeof seedStats;
  notifications: typeof seedNotifications;
  sentRequests: string[];
  incomingRequests: Profile[];
  respondToFriend: (id: string, accept: boolean) => void | Promise<boolean>;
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
  signIn: (s: SignInInput, opts?: { isNew?: boolean; fresh?: boolean }) => void;
  finishOnboarding: () => void;
  /** How many times the user shared or copied their invite link. */
  invitesSent: number;
  markInviteSent: () => void;
  signOut: () => void;
  /** Resolves false if the server couldn't delete the account. */
  deleteAccount: () => Promise<boolean>;
  auth: AuthState;
  /** Load the real profile after sign-up or sign-in. */
  refreshProfile: (opts?: { isNew?: boolean }) => Promise<'signedIn' | 'needsProfile' | 'error'>;
  logReceipt: (r: ParsedReceipt, q: ReceiptQuote) => void;
  /** Why you can't start or accept a rivalry right now (one rivalry at a time), or null. */
  rivalryLock: RivalryLock | null;
  respondToRivalry: (id: string, accept: boolean) => void | Promise<boolean>;
  createRivalry: (opponentId: string, days: number) => void | Promise<boolean>;
  /** Give up your active rivalry: it ends now and the other player wins (a normal loss). */
  forfeitRivalry: (id: string) => void | Promise<boolean>;
  /** Dev only (test accounts on the server): stop waiting out the multiplier day. */
  skipRivalryWait: () => void | Promise<boolean>;
  sendFriendRequest: (id: string) => void | Promise<boolean>;
  /** Unfriend; the other person isn't notified. */
  removeFriend: (id: string) => void | Promise<boolean>;
  block: (id: string) => void | Promise<boolean>;
  unblock: (id: string) => void | Promise<boolean>;
  report: (targetUserId: string, postId?: string, reason?: string, messageId?: string) => void | Promise<boolean>;
  /** Send a preset reaction to a player on Everyone (one per player a day). */
  react: (targetUserId: string, reaction: ReactionId) => Promise<boolean>;
  markNotificationsRead: () => void;
  setReminder: (r: Store['reminder']) => void;
  setPushPrefs: (p: Store['pushPrefs']) => void;
  setTitle: (title: string | null) => void | Promise<boolean>;
  /** Upload a profile photo; resolves to an error message, or null once it passed the server check. */
  setPhoto: (photo: Picked) => Promise<string | null>;
  removePhoto: () => Promise<string | null>;
};

type ActionKey = Exclude<{ [K in keyof Store]: Store[K] extends (...args: never[]) => unknown ? K : never }[keyof Store], 'profile' | 'nameOf' | 'refreshProfile' | 'searchUsers' | 'playerBadges'>;
type GameplayStore = Omit<Store, 'notifications' | 'reminder' | 'pushPrefs'>;
const GameplayCtx = createContext<GameplayStore | null>(null);

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(SIGNED_OUT);
  const [authState, setAuthState] = useState<AuthState>({ ready: !supabaseConfigured, needsProfile: null, resume: false });
  const userIdRef = useRef<string | null>(null);
  const profileLoad = useRef<{
    id: string;
    controller: AbortController;
    result: ReturnType<Store['refreshProfile']>;
  } | null>(null);
  const [realUserId, setRealUserId] = useState<string | null>(null);
  const server = useServerData(realUserId);
  const [invitesSent, setInvitesSent] = useState(0);
  const [badges, setBadges] = useState(seedBadges);
  const [profiles, setProfiles] = useState(seedProfiles);
  const [feed, setFeed] = useState(seedFeed);
  const [neighborhood, setNeighborhood] = useState<{ key: string; names: string[] }>({ key: '', names: [] });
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

  const profileIds = useMemo(() => new Set(profiles.map((p) => p.id)), [profiles]);
  const all = useMemo(
    () => [...profiles, ...[...seedProfiles, ...seedStrangers].filter((p) => !profileIds.has(p.id)), ...seedEveryone],
    [profiles, profileIds],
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
      (p) => p.id !== ME_ID && !profileIds.has(p.id) && !blockedIds.includes(p.id) && !addedIds.includes(p.id),
    ),
    [profileIds, blockedIds, addedIds],
  );
  const now = useExpiryClock(feed, notifications);
  const serverNow = useExpiryClock(server.data?.feed ?? [], server.data?.notifications ?? []);
  const history = useMemo(() => visiblePosts(feed, new Set(visibleProfiles.map(p => p.id))), [feed, visibleProfiles]);
  const visibleFeed = useMemo(() => recent(history, now), [history, now]);
  const stops = useMemo(() => groupStops(history, neighborhood.names, now), [history, neighborhood.names, now]);
  // Append only when a new restaurant arrives. Expiry and membership changes
  // can remove visits but never reassign a lot or keep a visitor's identity.
  if (signedIn && !realUserId && stops.some((stop, i) => neighborhood.names[i] !== stop.chain)) {
    setNeighborhood({ key: neighborhood.key, names: stops.map(stop => stop.chain) });
  }
  useEffect(() => {
    if (!signedIn || realUserId || !neighborhood.key) return;
    try {
      localStorage.setItem(neighborhood.key, JSON.stringify(neighborhood.names));
    } catch {
      // Keep the neighborhood in memory if device storage is full.
    }
  }, [signedIn, realUserId, neighborhood]);
  const visibleRivalries = useMemo(() => rivalries.filter((r) => !blockedIds.includes(r.challengerId) && !blockedIds.includes(r.opponentId)), [rivalries, blockedIds]);
  // Recomputed when rivalries change; a Power Day lock that runs out mid-session clears on the next change.
  const myRivalryLock = useMemo(() => rivalryLock(rivalries, ME_ID), [rivalries]);
  const visibleNotifications = useMemo(() => recent(notifications, now).filter((n) => !blockedIds.includes(n.userId)), [notifications, blockedIds, now]);
  const incomingRequests = useMemo(() => seedStrangers.filter((p) => incomingIds.includes(p.id) && !blockedIds.includes(p.id)), [incomingIds, blockedIds]);
  const everyone = useMemo(() => {
    const players = [
      // Players who aren't your friends (seed friends count here for a new account), then friends and you.
      ...[...seedEveryone, ...seedProfiles].filter(
        (p) => p.id !== ME_ID && !blockedIds.includes(p.id) && !profileIds.has(p.id),
      ),
      ...visibleProfiles,
    ];
    // Demo stand-in for the server's Heavyweight Champ: all-time #1, ties to whoever got there first.
    const champ = players.reduce<Profile | null>((best, p) => !best || p.totalPoints > best.totalPoints
      || (p.totalPoints === best.totalPoints && p.reachedAt < best.reachedAt) ? p : best, null);
    return players.map((p) => p === champ && p.id !== ME_ID ? { ...p, title: 'Heavyweight Champ' } : p);
  }, [blockedIds, profileIds, visibleProfiles]);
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
      if (!opts?.fresh) { userIdRef.current = null; setRealUserId(null); }
      const isNew = !!opts?.isNew;
      // Real accounts stay empty while the initial RPC snapshot loads; demo sign-ins get seeds.
      const empty = isNew || !!opts?.fresh;
      // A returning sign-in gets the seeded test account; a new sign-up starts empty.
      const seedMe = seedProfiles.find((p) => p.id === ME_ID)!;
      setProfiles(empty ? [{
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
      const key = opts?.fresh ? '' : 'ffl.block.dev.' + s.username;
      const saved = isNew || opts?.fresh ? [] : readNeighborhood(key);
      setNeighborhood({ key, names: saved });
      setFeed(empty ? [] : seedFeed);
      setRivalries(empty ? [] : seedRivalries);
      setStats(empty ? { visits: 0, totalSpentCents: 0, topChain: null } : seedStats);
      setBadges(empty ? seedBadges.map((b) => ({
        ...b,
        earnedAt: null,
        progress: b.progress ? { ...b.progress, current: 0 } : null,
      })) : seedBadges);
      setNotifications(empty ? [] : seedNotifications);
      setIncomingIds(empty ? [] : ['u_nina']);
      setAddedIds([]);
      setSentRequests([]);
      setInvitesSent(0);
      setSession({ ...s, signedIn: true, onboarded: !isNew });
    },
    finishOnboarding: () => setSession((s) => ({ ...s, onboarded: true })),
    markInviteSent: () => setInvitesSent((n) => n + 1),
    signOut: () => {
      profileLoad.current?.controller.abort();
      userIdRef.current = null;
      setRealUserId(null);
      setSession(SIGNED_OUT);
      setAuthState({ ready: true, needsProfile: null, resume: false });
      localStorage.removeItem(PROFILE_CACHE);
      // Parked, not revoked: signing back in with the same email soon needs no code.
      if (supabaseConfigured) auth.parkSession().catch(() => {});
    },
    deleteAccount: async () => {
      const accountId = userIdRef.current;
      if (supabaseConfigured) {
        const { data } = await supabase.auth.getSession();
        if (data.session && !(await auth.deleteAccount())) return false;
      }
      if (accountId) localStorage.removeItem('ffl.block.' + accountId);
      localStorage.removeItem(PROFILE_CACHE);
      userIdRef.current = null;
      setRealUserId(null);
      setSession(SIGNED_OUT);
      setAuthState({ ready: true, needsProfile: null, resume: false });
      return true;
    },
    logReceipt: (r, q) => {
      if (userIdRef.current) return; // Receipt submission is deliberately unavailable for real accounts.
      const now = new Date().toISOString();
      const chain = chainName(r.chain);
      setFeed((f) => [
        { id: `p_${Date.now()}`, kind: 'logged', userId: ME_ID, chain, points: q.points, createdAt: now },
        ...f,
      ]);
      // Every log also lands in Notifications as a record. It is already read:
      // your own action should not light up the bell.
      setNotifications((ns) => [
        {
          id: `n_log_${Date.now()}`,
          kind: 'logged',
          userId: ME_ID,
          text: `logged ${chain} · ${money(r.totalCents)} · +${q.points} pts`,
          createdAt: now,
          read: true,
        },
        ...ns,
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
    // Accepting starts the clock and cancels every other pending challenge either player is in.
    // The server refuses it while either player is locked (see rivalryLock).
    respondToRivalry: (id, accept) =>
      setRivalries((rs) => {
        const target = rs.find((r) => r.id === id && r.status === 'pending');
        if (!target) return rs;
        if (!accept) return rs.filter((r) => r.id !== id);
        const lock = rivalryLock(rs, ME_ID);
        if (lock && lock.reason !== 'outgoing') return rs;
        const players = [target.challengerId, target.opponentId];
        return rs
          .filter((r) => r.id === id || r.status !== 'pending'
            || (!players.includes(r.challengerId) && !players.includes(r.opponentId)))
          .map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'active' as const,
                  startsAt: new Date().toISOString(),
                  endsAt: new Date(Date.now() + r.days * 864e5).toISOString(),
                }
              : r,
          );
      }),
    forfeitRivalry: (id) =>
      setRivalries((rs) =>
        rs.map((r) =>
          r.id === id && r.status === 'active' && (r.challengerId === ME_ID || r.opponentId === ME_ID)
            ? {
                ...r,
                status: 'done' as const,
                endsAt: new Date().toISOString(),
                winnerId: r.challengerId === ME_ID ? r.opponentId : r.challengerId,
                forfeitedBy: ME_ID,
              }
            : r,
        ),
      ),
    skipRivalryWait: () =>
      setRivalries((rs) => rs.map((r) => (r.status === 'done' && r.winnerId ? { ...r, waitSkipped: true } : r))),
    createRivalry: (opponentId, days) =>
      setRivalries((rs) => rivalryLock(rs, ME_ID) ? rs : [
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
    react: async () => true,
    markNotificationsRead: () => setNotifications((ns) => ns.map((n) => ({ ...n, read: true }))),
    setReminder: (r: { enabled: boolean; hour: number; minute: number }) => {
      setReminder(r);
      const id = userIdRef.current;
      const time = r.enabled ? `${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}` : null;
      if (id) supabase.from('profile_private').update({ reminder_time: time }).eq('id', id).then(() => {});
    },
    setPushPrefs,
    setShowOnEveryone: (on: boolean) => {
      setShowOnEveryone(on);
      const id = userIdRef.current;
      if (id) supabase.from('profile_private').update({ show_on_everyone: on }).eq('id', id).then(() => {});
    },
    setTitle: (title) => setProfiles((ps) => ps.map((p) => (p.id === ME_ID ? { ...p, title } : p))),
    // Demo only: the photo stays on this device and skips the server check.
    setPhoto: async (photo) => {
      setProfiles((ps) => ps.map((p) => (p.id === ME_ID ? { ...p, photo: { uri: photo.uri, key: photo.uri } } : p)));
      return null;
    },
    removePhoto: async () => {
      setProfiles((ps) => ps.map((p) => (p.id === ME_ID ? { ...p, photo: null } : p)));
      return null;
    },
  } satisfies Pick<Store, ActionKey>), []);

  const applyProfile = useCallback((p: auth.MyProfile, isNew: boolean) => {
    userIdRef.current = p.id;
    setRealUserId(p.id);
    localStorage.setItem(PROFILE_CACHE, JSON.stringify(p));
    actions.signIn({ firstName: p.first_name, username: p.username, birthYear: p.birth_year }, { isNew, fresh: true });
    setShowOnEveryone(p.show_on_everyone);
    if (p.reminder_time) {
      const [hour, minute] = p.reminder_time.split(':').map(Number);
      setReminder({ enabled: true, hour, minute });
    } else {
      setReminder((r) => ({ ...r, enabled: false }));
    }
    setAuthState({ ready: true, needsProfile: null, resume: false });
  }, [actions]);

  const loadSession = useCallback(async (s: AuthSession | null, isNew = false, atLaunch = false) => {
    // A parked session belongs to someone who signed out: stay on Welcome until they sign in
    // again (resumeParked clears it). At launch, revoke it once it is too old to resume.
    if (s && auth.hasParked()) {
      if (atLaunch) auth.expireParked().catch(() => {});
      s = null;
    }
    if (!s) {
      profileLoad.current?.controller.abort();
      userIdRef.current = null;
      setRealUserId(null);
      setSession(SIGNED_OUT);
      setAuthState({ ready: true, needsProfile: null, resume: false });
      return 'needsProfile' as const;
    }
    // OTP and link verification also emit SIGNED_IN. Share that lookup, but
    // always read again after creating a profile or changing accounts.
    if (userIdRef.current && userIdRef.current !== s.user.id) {
      userIdRef.current = null;
      setRealUserId(null);
      setSession(SIGNED_OUT);
      setAuthState({ ready: false, needsProfile: null, resume: false });
    }
    const existing = profileLoad.current;
    if (!isNew && existing?.id === s.user.id && !existing.controller.signal.aborted) return existing.result;
    existing?.controller.abort();
    const controller = new AbortController();
    const load = async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const p = await Promise.race([
          auth.fetchMyProfile(controller.signal),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('timeout')), 6000);
          }),
        ]);
        if (controller.signal.aborted || (p && p.id !== s.user.id)) return 'error' as const;
        if (p) {
          applyProfile(p, isNew);
          return 'signedIn' as const;
        }
        setAuthState({
          ready: true,
          needsProfile: s.user.app_metadata?.provider === 'email' ? 'email' : 'social',
          resume: atLaunch,
        });
        return 'needsProfile' as const;
      } catch {
        if (controller.signal.aborted) return 'error' as const;
        // Offline on launch: fall back to the last profile this phone saw for the same user.
        let p: auth.MyProfile | null = null;
        try {
          const cached = localStorage.getItem(PROFILE_CACHE);
          p = cached ? (JSON.parse(cached) as auth.MyProfile) : null;
        } catch {
          // Unreadable cache: treat as signed out below.
        }
        if (p && p.id === s.user.id) applyProfile(p, false);
        else setAuthState({ ready: true, needsProfile: null, resume: false });
        return 'error' as const;
      } finally {
        clearTimeout(timer);
        controller.abort();
        if (profileLoad.current?.controller === controller) profileLoad.current = null;
      }
    };
    const result = load();
    profileLoad.current = { id: s.user.id, controller, result };
    return result;
  }, [applyProfile]);

  const refreshProfile = useCallback(async (opts?: { isNew?: boolean }) => {
    const { data } = await supabase.auth.getSession();
    return loadSession(data.session, !!opts?.isNew);
  }, [loadSession]);

  // Failsafe: if the saved sign-in can't be read (storage or network hang), stop waiting
  // after 10 s and show Welcome, so the splash never sits forever. A late session still signs in.
  useEffect(() => {
    if (authState.ready) return;
    const t = setTimeout(() => {
      setAuthState((a) => (a.ready ? a : { ready: true, needsProfile: null, resume: false }));
    }, 10000);
    return () => clearTimeout(t);
  }, [authState.ready]);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let deferred: ReturnType<typeof setTimeout> | undefined;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      // supabase-js: don't await other Supabase calls inside this callback; defer them.
      if (event !== 'INITIAL_SESSION' && event !== 'SIGNED_OUT' && event !== 'SIGNED_IN') return;
      clearTimeout(deferred);
      if (!s || s.user.id !== profileLoad.current?.id) profileLoad.current?.controller.abort();
      deferred = setTimeout(() => {
        if (event === 'SIGNED_IN' && s?.user.id === userIdRef.current) return;
        void loadSession(event === 'SIGNED_OUT' ? null : s, false, event === 'INITIAL_SESSION');
      }, 0);
    });
    return () => {
      clearTimeout(deferred);
      profileLoad.current?.controller.abort();
      data.subscription.unsubscribe();
    };
  }, [loadSession]);

  const gameplay = useMemo<GameplayStore>(() => ({
    isDemo: !realUserId, backend: null, boards: null, records: null, candidates: [],
    searchUsers: async () => [],
    // Demo players show the badge their title names.
    playerBadges: async (id) => id === me.id ? badges.filter((b) => b.earnedAt)
      : seedBadges.filter((b) => b.name === (everyone.find((p) => p.id === id) ?? profile(id))?.title)
        .map((b) => ({ ...b, earnedAt: b.earnedAt ?? new Date().toISOString(), progress: null })),
    session, me, profiles: visibleProfiles, friends, strangers, feed: visibleFeed, stops,
    rivalries: visibleRivalries, rivalryLock: myRivalryLock, badges, stats, sentRequests,
    incomingRequests, blocked, profile, nameOf, everyone, showOnEveryone, invitesSent, ...actions,
    auth: authState, refreshProfile,
  }), [session, me, visibleProfiles, friends, strangers, visibleFeed, stops, visibleRivalries, myRivalryLock, badges,
    stats, sentRequests, incomingRequests, blocked, profile, nameOf, everyone, showOnEveryone, invitesSent, actions,
    authState, refreshProfile, realUserId]);
  const realGameplay = useMemo<GameplayStore>(() => {
    if (!realUserId) return gameplay;
    const d = server.data;
    const ps = d?.profiles ?? [];
    const own = ps.find(p => p.id === realUserId);
    const friends = ps.filter(p => p.id !== realUserId);
    const people = d?.people ?? new Map<string, Profile>();
    const realProfile = (id: string) => people.get(id);
    const nameOf = (p: Profile) => p.id === realUserId || friends.some(f => f.id === p.id) ? p.firstName : `@${p.username}`;
    return {
      ...gameplay, isDemo: false,
      backend: { loading: server.loading, ready: !!server.data, error: server.error, refresh: server.refresh },
      boards: d?.boards ?? null, records: d?.records ?? null,
      me: own ?? { id: realUserId, username: session.username, firstName: session.firstName, avatarTone: 'primary',
        title: null, totalPoints: 0, streakDays: 0, weekPoints: 0, weekVisits: 0, visitCount: 0,
        totalSpentCents: 0, topChain: null, reachedAt: '' },
      profiles: ps, friends, strangers: [], everyone: [...people.values()].filter(p => !d?.blocked.some(b => b.id===p.id)),
      candidates: (d?.candidates ?? []).map(c => people.get(c.id)!).filter(Boolean),
      feed: recent(d?.feed ?? [], serverNow), stops: groupStops(d?.feed ?? [], d?.shops ?? [], serverNow),
      rivalries: d?.rivalries ?? [], rivalryLock: d?.rivalryLock ?? null,
      badges: d?.badges ?? [], stats: d?.stats ?? { visits: 0, totalSpentCents: 0, topChain: null },
      sentRequests: d?.sentRequests ?? [], incomingRequests: d?.incomingRequests ?? [], blocked: d?.blocked ?? [],
      profile: realProfile, nameOf, searchUsers: server.search, playerBadges: server.badgesOf,
      respondToFriend: (requester, accept) => server.mutate('respond_friend_request', { requester, accept }),
      sendFriendRequest: target => server.mutate('send_friend_request', { target }),
      removeFriend: other => server.mutate('remove_friend', { other }),
      block: other => server.mutate('block_user', { other }),
      unblock: other => server.mutate('unblock_user', { other }),
      createRivalry: (opponent, length_days) => server.mutate('create_rivalry', { opponent, length_days }),
      respondToRivalry: (rivalry, accept) => server.mutate('respond_rivalry', { rivalry, accept }),
      forfeitRivalry: rivalry => server.mutate('forfeit_rivalry', { rivalry }),
      skipRivalryWait: () => server.mutate('dev_skip_rivalry_wait', {}),
      setTitle: title => {
        const badge = d?.badges.find(b => b.name === title)?.id;
        if (title===null) return server.mutate('set_title', { badge: null });
        return badge ? server.mutate('set_title', { badge }) : Promise.resolve(false);
      },
      setPhoto: async photo => {
        const result = await avatar.uploadPhoto(realUserId, photo);
        if (!result.ok) return result.message;
        await server.refresh();
        return null;
      },
      removePhoto: async () => {
        const result = await avatar.removePhoto();
        if (!result.ok) return result.message;
        await server.refresh();
        return null;
      },
      logReceipt: () => {},
      report: async (target_user_id, feed_post_id, reason = 'Something else', message_id) => {
        return server.save(() => supabase.from('reports').insert({ target_user_id, feed_post_id, reason, message_id }));
      },
      react: (target, reaction) => server.mutate('send_reaction', { target, reaction }),
      setReminder: r => {
        const time = r.enabled ? `${String(r.hour).padStart(2,'0')}:${String(r.minute).padStart(2,'0')}` : null;
        void server.save(() => supabase.from('profile_private').update({reminder_time:time}).eq('id',realUserId))
          .then(ok => { if(ok) setReminder(r); });
      },
      setShowOnEveryone: on => {
        void server.save(() => supabase.from('profile_private').update({show_on_everyone:on}).eq('id',realUserId))
          .then(ok => { if(ok) { setShowOnEveryone(on); void server.refresh(); } });
      },
      markNotificationsRead: () => {
        const ids = (d?.notifications ?? []).filter(n => !n.read).map(n => n.id);
        if (ids.length) void server.mutate('mark_notifications_read', { ids });
      },
    };
  }, [realUserId, gameplay, server, serverNow, session.username, session.firstName]);
  const value = useMemo<Store>(() => ({
    ...realGameplay, notifications: realUserId ? recent(server.data?.notifications ?? [], serverNow) : visibleNotifications, reminder, pushPrefs,
  }), [realGameplay, realUserId, server.data, serverNow, visibleNotifications, reminder, pushPrefs]);

  return <Ctx.Provider value={value}><GameplayCtx.Provider value={realGameplay}>{children}</GameplayCtx.Provider></Ctx.Provider>;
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
