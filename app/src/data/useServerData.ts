import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState, Alert } from 'react-native';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';
import { snapshotExtras, type SigningCache } from './snapshotExtras';
import type { Badge, BadgeId } from './types';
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
  if (/already_reacted/.test(code)) return 'You already sent them a reaction today.';
  if (/reaction_limit/.test(code)) return 'That’s all your reactions for today.';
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
  const pending = useRef<AbortController | null>(null);
  const batch = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const searchIds = useRef<string[]>([]);
  const signed = useRef<SigningCache>(new Map());
  useLayoutEffect(() => {
    account.current = userId;
    return () => {
      account.current = null;
      pending.current?.abort();
      pending.current = null;
      searchIds.current = [];
      signed.current = new Map();
    };
  }, [userId]);
  const data = state?.userId === userId ? state.data : null;
  const refresh = useCallback(async () => {
    if (!userId || account.current !== userId) return;
    // An explicit refresh after a write also covers all earlier row events.
    clearTimeout(batch.current);
    batch.current = undefined;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const current = () => account.current === userId && pending.current === controller;
    let timer = setTimeout(() => controller.abort(), 15000);
    try {
      const { data: raw, error: failure } = await supabase.rpc('app_snapshot').abortSignal(controller.signal);
      if (!current()) return;
      if (failure) throw failure;
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), 15000);
      const snapshot = raw as unknown as Snapshot;
      const { cards, records, faces } = await snapshotExtras(
        supabase, snapshot, searchIds.current, signed.current, controller.signal,
      );
      if (!current()) return;
      const decoded = withPhotos(decodeSnapshot({ ...snapshot, cards, records }), faces);
      if (!decoded.profiles.some((p) => p.id === userId)) throw new Error('missing_profile');
      setState({ userId, data: decoded });
      setError(null);
    } catch (failure) {
      controller.abort();
      if (current()) setError(friendlyError(failure));
    } finally {
      clearTimeout(timer);
      if (current()) pending.current = null;
    }
  }, [userId, setError]);

  useEffect(() => {
    if (!userId) return;
    let closed = false;
    const refetch = () => {
      if (closed) return;
      clearTimeout(batch.current);
      batch.current = undefined;
      if (AppState.currentState !== 'background') void refresh();
    };
    // A single write can change several subscribed rows. Bound the wait from
    // the first event so a sustained stream cannot keep delaying the refresh.
    const schedule = () => {
      if (!closed && batch.current === undefined) batch.current = setTimeout(refetch, 100);
    };
    refetch();
    const channel = supabase.channel(`league:${userId}`);
    // Treat rows strictly as invalidation signals. Only the RPC may supply display data.
    for (const table of ['feed_posts', 'notifications', 'friendships', 'rivalries']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule);
    }
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') schedule();
    });
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') refetch();
    });
    // Also cover missed reconnects, title expiry, midnight locks and server-side opt-outs.
    const interval = setInterval(refetch, 30000);
    return () => {
      closed = true;
      clearTimeout(batch.current);
      batch.current = undefined;
      setState(null);
      clearInterval(interval);
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  const mutate = useCallback(
    async <K extends keyof Functions>(name: K, args: RpcArgs<K>): Promise<boolean> => {
      const id = userId;
      if (!id || account.current !== id) return false;
      try {
        const { error: failure } = await supabase.rpc(name, args as Functions[K]['Args']);
        if (failure) throw failure;
        if (account.current !== id) return false;
        await refresh();
        return account.current === id;
      } catch (failure) {
        if (account.current === id) Alert.alert('Couldn’t save', friendlyError(failure));
        return false;
      }
    },
    [refresh, userId],
  );
  const search = useCallback(
    async (query: string, rivals: boolean, signal: AbortSignal) => {
      if (!userId || account.current !== userId || signal.aborted) return [];
      const id = userId;
      const response = rivals
        ? await supabase.rpc('rival_candidates', { query }).abortSignal(signal)
        : await supabase.rpc('search_users', { query }).abortSignal(signal);
      if (account.current !== id || signal.aborted) return [];
      if (response.error) throw new Error('Search is unavailable. Try again.');
      const profiles = (response.data as unknown as CardRow[]).map(cardProfile);
      if (!profiles.length) return [];
      const { data: records, error: recordFailure } = rivals
        ? await supabase.rpc('rivalry_records', { ids: profiles.map((p) => p.id) }).abortSignal(signal)
        : { data: {}, error: null };
      if (account.current !== id || signal.aborted) return [];
      if (recordFailure) throw new Error('Search is unavailable. Try again.');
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
  const badgesOf = useCallback(async (target: string, signal: AbortSignal): Promise<Badge[]> => {
    if (!userId || account.current !== userId) return [];
    const { data: rows, error: failure } = await supabase.rpc('player_badges', { target }).abortSignal(signal);
    if (signal.aborted || account.current !== userId) return [];
    if (failure) throw new Error('Badges are unavailable. Try again.');
    return rows.map((b) => ({ id: b.id as BadgeId, name: b.name, description: b.description, earnedAt: b.earned_at, progress: null }));
  }, [userId]);
  const save = useCallback(async (write: () => PromiseLike<{ error: unknown }>) => {
    const id = userId;
    if (!id || account.current !== id) return false;
    try {
      const { error } = await write();
      if (error) throw error;
      if (account.current !== id) return false;
      return true;
    } catch (failure) {
      if (account.current === id) Alert.alert('Couldn’t save', friendlyError(failure));
      return false;
    }
  }, [userId]);
  return useMemo(
    () => ({ data, error, refresh, mutate, search, badgesOf, save, loading: !!userId && !data && !error }),
    [data, error, refresh, mutate, search, badgesOf, save, userId],
  );
}
