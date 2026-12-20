import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { BadgeGrid } from '@/components/ProfileParts';
import { SectionLabel } from '@/components/ui';
import { useGameplayStore } from '@/data/store';
import type { Badge } from '@/data/types';
import { type } from '@/theme/tokens';

// Last loaded badges per player, so reopening a card shows them at once (refreshed behind).
const cache = new Map<string, Badge[]>();

/** Earned badges of another player, loaded when their profile or card opens. */
export function PlayerBadges({ id, label = true }: { id: string; label?: boolean }) {
  const { playerBadges } = useGameplayStore();
  const [loaded, setLoaded] = useState<{ id: string; badges: Badge[] | null } | null>(null);
  useEffect(() => {
    let live = true;
    playerBadges(id).then(
      (badges) => {
        cache.set(id, badges);
        if (live) setLoaded({ id, badges });
      },
      () => live && setLoaded({ id, badges: null }),
    );
    return () => {
      live = false;
    };
  }, [id, playerBadges]);
  const badges = loaded?.id === id ? loaded.badges : cache.get(id);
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
