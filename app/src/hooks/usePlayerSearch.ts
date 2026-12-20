import { useEffect, useState } from 'react';
import { useGameplayStore } from '@/data/store';
import type { Profile } from '@/data/types';

/** Debounce server prefix searches, and ignore responses from a previous query or account. */
export function usePlayerSearch(query: string, rivals = false) {
  const { isDemo, searchUsers, me } = useGameplayStore();
  const [state, setState] = useState<{
    userId: string;
    query: string;
    players: Profile[];
    error: string | null;
  } | null>(null);
  useEffect(() => {
    if (isDemo || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchUsers(query, rivals, controller.signal)
        .then((players) => {
          if (!controller.signal.aborted) setState({ userId: me.id, query, players, error: null });
        })
        .catch(() => {
          if (!controller.signal.aborted) setState({ userId: me.id, query, players: [], error: 'Search is unavailable. Try again.' });
        });
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [isDemo, searchUsers, me.id, query, rivals]);
  const result = state?.query === query && state.userId === me.id ? state : null;
  return { players: result?.players ?? [], error: result?.error, loading: !isDemo && query.length >= 2 && !result };
}
