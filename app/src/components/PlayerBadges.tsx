import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { BadgeGrid } from '@/components/ProfileParts';
import { SectionLabel } from '@/components/ui';
import { useGameplayStore } from '@/data/store';
import type { Badge } from '@/data/types';
import { type } from '@/theme/tokens';

// The loader belongs to one signed-in session. A different viewer may not see the same badges.
type Loader = ReturnType<typeof useGameplayStore>['playerBadges'];
const cache = new WeakMap<Loader, Map<string, Badge[]>>();

/** Earned badges of another player, loaded when their profile or card opens. */
export function PlayerBadges({ id, label = true }: { id: string; label?: boolean }) {
  const { playerBadges } = useGameplayStore();
  const [loaded, setLoaded] = useState<{ loader: Loader; id: string; badges: Badge[] | null } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    playerBadges(id, controller.signal).then(
      (badges) => {
        if (controller.signal.aborted) return;
        const entries = cache.get(playerBadges) ?? new Map<string, Badge[]>();
        entries.set(id, badges);
        cache.set(playerBadges, entries);
        setLoaded({ loader: playerBadges, id, badges });
      },
      () => !controller.signal.aborted && setLoaded({ loader: playerBadges, id, badges: null }),
    );
    return () => controller.abort();
  }, [id, playerBadges]);
  const badges = loaded?.loader === playerBadges && loaded.id === id ? loaded.badges : cache.get(playerBadges)?.get(id);
  if (badges === undefined) return null;
  return (
    <>
      {label ? <SectionLabel>Badges</SectionLabel> : null}
      {badges === null ? (
        <Text style={[type.bodySmall, !label && { textAlign: 'center' }]}>Couldn’t load badges.</Text>
      ) : badges.length === 0 ? (
        <Text style={[type.bodySmall, !label && { textAlign: 'center' }]}>No badges yet.</Text>
      ) : (
        <BadgeGrid badges={badges} details={label} />
      )}
    </>
  );
}
