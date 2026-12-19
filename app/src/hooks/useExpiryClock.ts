import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { WEEK } from '@/lib/block';

type Dated = { createdAt: string };

// Wake at the next expiry, even if the user leaves the same screen open.
export function useExpiryClock(posts: Dated[], notifications: Dated[]) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    let next = Infinity;
    for (const items of [posts, notifications]) {
      for (const item of items) {
        const expiry = Date.parse(item.createdAt) + WEEK;
        if (expiry > now) next = Math.min(next, expiry);
      }
    }
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Math.min(next - Date.now(), WEEK)));
    return () => clearTimeout(timer);
  }, [now, posts, notifications]);
  return now;
}
