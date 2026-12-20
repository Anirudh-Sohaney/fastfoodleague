import { router } from 'expo-router';
import { Check, Settings, UserPlus } from '@/components/icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BadgeGrid, ProfileHeader, StatStrip, badgeIcon } from '@/components/ProfileParts';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { YouTitle } from '@/components/TabTitles';
import { Button, IconButton, Press, SectionLabel } from '@/components/ui';
import { byPoints, everyoneLeaderboard } from '@/data/mockServer';
import { useGameplayStore } from '@/data/store';
import { commas, money } from '@/lib/format';
import { colors, outline, radius, space, type } from '@/theme/tokens';

const NO_ONE_HIDDEN = new Set<string>();

export default function You() {
  const store = useGameplayStore();
  const [picking, setPicking] = useState(false);
  const me = store.me;
  const earned = store.badges.filter((b) => b.earnedAt);

  const rank = useMemo(() => store.boards?.friends.all.me?.rank ?? [...store.profiles].sort(byPoints('all')).findIndex((p) => p.id === store.me.id) + 1, [store.boards, store.profiles, store.me.id]);
  // You always see your own Everyone rank, even when hidden from other people's boards.
  const everyoneRank = useMemo(
    () => store.boards?.everyone.all.me?.rank ?? everyoneLeaderboard(store.everyone, store.me, 'all', NO_ONE_HIDDEN).me.rank,
    [store.boards, store.everyone, store.me],
  );

  return (
    <Screen>
      <YouTitle right={<IconButton icon={Settings} label="Settings" onPress={() => router.push('/settings')} />} />

      <ProfileHeader profile={me} onTitlePress={earned.length > 0 || me.title ? () => setPicking(true) : undefined} />

      <StatStrip
        items={[
          { value: String(me.totalPoints), label: 'Points', accent: true },
          // No friends yet: a rank of #1 out of one means nothing.
          { value: store.profiles.some((p) => p.id !== me.id) ? `#${commas(rank)}` : '–', label: 'Friends' },
          { value: `#${commas(everyoneRank)}`, label: 'Everyone' },
        ]}
        footer={[
          `${store.stats.visits} ${store.stats.visits === 1 ? 'run' : 'runs'}`,
          `${money(store.stats.totalSpentCents)} spent`,
          store.stats.topChain ? `mostly ${store.stats.topChain.name}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />

      <SectionLabel>Badges</SectionLabel>
      <BadgeGrid badges={store.badges} />

      <Button
        label="Add friends"
        icon={UserPlus}
        variant="surface"
        style={{ marginTop: space.xxl }}
        onPress={() => router.push('/friends')}
      />

      <Sheet visible={picking} onClose={() => setPicking(false)} title="Your title">
        <Press style={styles.option} accessibilityRole="radio" accessibilityState={{selected:me.title===null}}
          onPress={async () => { if (await store.setTitle(null)!==false) setPicking(false); }}>
          <Text style={[type.bodyStrong,{flex:1}]}>No title</Text>
          {me.title===null ? <Check size={22} color={colors.text} strokeWidth={2.5} /> : null}
        </Press>
        {earned.map((b) => {
          const IconCmp = badgeIcon[b.id];
          const on = me.title === b.name;
          return (
            <Press
              key={b.id}
              onPress={async () => {
                if (await store.setTitle(b.name)!==false) setPicking(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.option, on && { backgroundColor: colors.surfaceSoft }]}
            >
              <View style={styles.optionIcon}>
                <IconCmp size={20} color={colors.text} strokeWidth={2} />
              </View>
              <Text style={[type.bodyStrong, { flex: 1 }]}>{b.name}</Text>
              {on ? <Check size={22} color={colors.text} strokeWidth={2.5} /> : null}
            </Press>
          );
        })}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.lg,
    borderRadius: radius.cardSm,
    backgroundColor: colors.surface,
    ...outline,
    marginBottom: space.sm,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.highlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
