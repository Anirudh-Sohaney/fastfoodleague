import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Alert } from 'react-native';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';
import type { Badge, BadgeId, Photo } from './types';
import { cardProfile, decodeSnapshot, withPhotos, type CardRow, type Snapshot } from './serverState';

type Functions = Database['public']['Functions'];
// PostgreSQL set_title deliberately accepts NULL to clear the title; typegen misses nullable arguments.
type RpcArgs<K extends keyof Functions> = K extends 'set_title' ? { badge: string | null } : Functions[K]['Args'];
const friendlyError = (error: unknown) => {
  const code = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  if (/you_busy|opponent_busy|already_live|challenge_out/.test(code))
    return 'One rivalry at a time. Refresh and check Rivals.';
  if (/not_test_account/.test(code)) return 'Skip wait is available only for registered test accounts.';
  if (/badge_not_earned/.test(code)) return 'That title is no longer available. Pick an earned badge.';
  if (/not_found|no_challenge|no_rivalry|no_request/.test(code))
    return 'This is no longer available. Refresh and try again.';
  return 'Couldn’t connect to your league. Check your connection and try again.';
};

export function useServerData(userId: string | null) {
  const [state, setState] = useState<{ userId: string; data: ReturnType<typeof decodeSnapshot> } | null>(null);
  const [failure, setFailure] = useState<{ userId: string | null; message: string | null } | null>(null);
  const error = failure?.userId === userId ? failure.message : null;
  const setError = useCallback((message: string | null) => setFailure({ userId, message }), [userId]);
  const account = useRef(userId);
  const version = useRef(0);
  const searchIds = useRef<string[]>([]);
  // Signed photo URLs by storage path; re-signed only near expiry so images don't reload every refresh.
  const signed = useRef(new Map<string, { uri: string; until: number }>());
  const photos = useCallback(async (): Promise<Map<string, Photo>> => {
    const out = new Map<string, Photo>();
    // Photos are decoration: a failure here never fails the refresh.
    const { data: rows, error: failure } = await supabase.rpc('friend_avatars');
    if (failure || !rows) return out;
    const now = Date.now();
    const stale = rows.map((r) => r.avatar_path).filter((path) => (signed.current.get(path)?.until ?? 0) < now + 3600_000);
    if (stale.length) {
      const { data: urls } = await supabase.storage.from('avatars').createSignedUrls(stale, 86400);
      urls?.forEach((u) => {
        if (u.path && u.signedUrl) signed.current.set(u.path, { uri: u.signedUrl, until: now + 86400_000 });
      });
    }
    rows.forEach((r) => {
      const url = signed.current.get(r.avatar_path);
      if (url) out.set(r.id, { uri: url.uri, key: r.avatar_path });
    });
    return out;
  }, []);
  useLayoutEffect(() => {
    account.current = userId;
  }, [userId]);
  const invalidate = useCallback(() => {
    ++version.current;
  }, []);
  const data = state?.userId === userId ? state.data : null;
  const refresh = useCallback(async () => {
    if (!userId) return;
    const ticket = ++version.current;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let response;
    try {
      response = await supabase.rpc('app_snapshot').abortSignal(controller.signal);
    } catch (failure) {
      if (account.current === userId && ticket === version.current) setError(friendlyError(failure));
      return;
    } finally {
      clearTimeout(timer);
    }
    const { data: raw, error: failure } = response;
    if (account.current !== userId || ticket !== version.current) return;
    if (failure) {
      setError(friendlyError(failure));
      return;
    }
    try {
      const snapshot = raw as unknown as Snapshot;
      const ids = [...new Set([...snapshot.candidates.map((c) => c.id), ...searchIds.current])];
      const [records, cards, faces] = await Promise.all([
        supabase.rpc('rivalry_records', { ids }),
        supabase.rpc('public_cards', { ids: searchIds.current }),
        photos().catch(() => new Map<string, Photo>()),
      ]);
      if (records.error || cards.error) throw records.error ?? cards.error;
      if (account.current !== userId || ticket !== version.current) return;
      const decoded = withPhotos(decodeSnapshot({
        ...snapshot,
        cards: [...snapshot.cards, ...(cards.data ?? [])],
        records: { ...snapshot.records, ...(records.data as Snapshot['records']) },
      }), faces);
      if (!decoded.profiles.some((p) => p.id === userId)) throw new Error('missing_profile');
      setState({ userId, data: decoded });
      setError(null);
    } catch (failure) {
      if (account.current === userId && ticket === version.current) setError(friendlyError(failure));
    }
  }, [userId, setError, photos]);

  useEffect(() => {
    if (!userId) return;
    let closed = false;
    const refetch = () => {
      if (!closed) void refresh().catch((e) => setError(friendlyError(e)));
    };
    refetch();
    const channel = supabase.channel(`league:${userId}`);
    // Treat rows strictly as invalidation signals. Only the RPC may supply display data.
    for (const table of ['feed_posts', 'notifications', 'friendships', 'rivalries']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, refetch);
    }
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') refetch();
    });
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') refetch();
    });
    // Also cover missed reconnects, title expiry, midnight locks and server-side opt-outs.
    const interval = setInterval(() => {
      if (AppState.currentState !== 'background') refetch();
    }, 30000);
    return () => {
      closed = true;
      invalidate();
      searchIds.current = [];
      setState(null);
      clearInterval(interval);
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId, refresh, setError, invalidate]);

  const mutate = useCallback(
    async <K extends keyof Functions>(name: K, args: RpcArgs<K>): Promise<boolean> => {
      const id = account.current;
      if (!id) return false;
      try {
        const { error: failure } = await supabase.rpc(name, args as Functions[K]['Args']);
        if (failure) throw failure;
        if (account.current !== id) return false;
        await refresh();
        return true;
      } catch (failure) {
        if (account.current === id) Alert.alert('Couldn’t save', friendlyError(failure));
        return false;
      }
    },
    [refresh],
  );
  const search = useCallback(
    async (query: string, rivals = false) => {
      if (!userId) return [];
      const id = userId;
      const response = rivals
        ? await supabase.rpc('rival_candidates', { query })
        : await supabase.rpc('search_users', { query });
      if (response.error) throw new Error('Search is unavailable. Try again.');
      if (account.current !== id) return [];
      const profiles = (response.data as unknown as CardRow[]).map(cardProfile);
      const { data: records, error: recordFailure } = rivals
        ? await supabase.rpc('rivalry_records', { ids: profiles.map((p) => p.id) })
        : { data: {}, error: null };
      if (recordFailure) throw new Error('Search is unavailable. Try again.');
      if (account.current !== id) return [];
      searchIds.current = [...new Set([...searchIds.current, ...profiles.map((p) => p.id)])].slice(-60);
      setState((current) => {
        if (!current || current.userId !== id) return current;
        const people = new Map(current.data.people);
        profiles.forEach((p) => {
          if (!current.data.profiles.some((f) => f.id === p.id)) people.set(p.id, p);
        });
        return {
          ...current,
          data: { ...current.data, people, records: { ...current.data.records, ...(records as Snapshot['records']) } },
        };
      });
      return profiles;
    },
    [userId],
  );
  const badgesOf = useCallback(async (target: string): Promise<Badge[]> => {
    const { data: rows, error: failure } = await supabase.rpc('player_badges', { target });
    if (failure) throw new Error('Badges are unavailable. Try again.');
    return rows.map((b) => ({ id: b.id as BadgeId, name: b.name, description: b.description, earnedAt: b.earned_at, progress: null }));
  }, []);
  const save = useCallback(async (write: () => PromiseLike<{ error: unknown }>) => {
    const id = account.current;
    if (!id) return false;
    try {
      const { error } = await write();
      if (error) throw error;
      if (account.current !== id) return false;
      return true;
    } catch (failure) {
      if (account.current === id) Alert.alert('Couldn’t save', friendlyError(failure));
      return false;
    }
  }, []);
  return { data, error, refresh, mutate, search, badgesOf, save, loading: !!userId && !data && !error };
}
