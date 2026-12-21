import { router, useLocalSearchParams } from 'expo-router';
import { Ellipsis, MessageCircle, Swords } from '@/components/icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ProfileHeader, StatStrip, StatTile } from '@/components/ProfileParts';
import { PlayerBadges } from '@/components/PlayerBadges';
import { ReportBlockSheet } from '@/components/ReportBlockSheet';
import { StackScreen } from '@/components/StackScreen';
import { Button, Card, IconButton, SplitBar } from '@/components/ui';
import { rivalryLockText } from '@/data/rules';
import { useGameplayStore } from '@/data/store';
import { daysLeft, money } from '@/lib/format';
import { space, type } from '@/theme/tokens';

export default function FriendProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useGameplayStore();
  const [menu, setMenu] = useState(false);
  const person = store.profiles.find((p) => p.id === id);

  const rank = useMemo(() => {
    if (store.boards) return store.boards.friends.all.rows.find(p => p.id===id)?.rank ?? 0;
    const ranked = [...store.profiles].sort(
      (a, b) => b.totalPoints - a.totalPoints || a.reachedAt.localeCompare(b.reachedAt),
    );
    return ranked.findIndex((p) => p.id === id) + 1;
  }, [store.boards, store.profiles, id]);

  const between = store.rivalries.filter(
    (r) => (r.challengerId === store.me.id && r.opponentId === id) || (r.opponentId === store.me.id && r.challengerId === id),
  );
  const wins = between.filter((r) => r.status === 'done' && r.winnerId === store.me.id).length;
  const losses = between.filter((r) => r.status === 'done' && r.winnerId === id).length;
  const live = between.find((r) => r.status === 'active' || r.status === 'pending');
  const lock = store.rivalryLock;
  const lockRival = lock && lock.reason !== 'cooldown' ? store.profile(lock.rivalId) : undefined;
  const lockName = lockRival ? store.nameOf(lockRival) : undefined;

  if (!person) {
    return (
      <StackScreen title="Not found">
        <Text style={type.bodySmall}>This profile isn’t available.</Text>
      </StackScreen>
    );
  }

  const myPts = live ? (live.challengerId === store.me.id ? live.challengerPoints : live.opponentPoints) : 0;
  const theirPts = live ? (live.challengerId === store.me.id ? live.opponentPoints : live.challengerPoints) : 0;

  return (
    <StackScreen
      right={
        <View style={styles.actions}>
          <IconButton
            icon={MessageCircle}
            label={`Message ${person.firstName}`}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: person.id } })}
          />
          <IconButton icon={Ellipsis} label={`More options for ${person.firstName}`} onPress={() => setMenu(true)} />
        </View>
      }
      footer={
        live ? null : lock ? (
          // One rivalry at a time: say why there's no Challenge button.
          <Text style={[type.bodySmall, { textAlign: 'center' }]}>{rivalryLockText(lock, lockName)}</Text>
        ) : (
          <Button
            label={`Challenge ${person.firstName}`}
            icon={Swords}
            onPress={() => router.push({ pathname: '/rivalry/new', params: { friend: person.id } })}
          />
        )
      }
    >
      <ProfileHeader profile={person} />

      <StatStrip
        items={[
          { value: String(person.totalPoints), label: 'Points', accent: true },
          { value: `#${rank}`, label: 'Rank' },
          { value: `${wins}–${losses}`, label: 'Vs you' },
        ]}
        footer={[
          `${person.visitCount} ${person.visitCount === 1 ? 'run' : 'runs'}`,
          person.topChain ? `mostly ${person.topChain}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />

      {/* Points rank the board; money is just for the bragging (and the concern). */}
      <View style={styles.money}>
        <StatTile value={money(person.totalSpentCents)} label="Spent" tone="highlight" />
        <StatTile
          value={person.visitCount > 0 ? money(Math.round(person.totalSpentCents / person.visitCount)) : '–'}
          label="Per run"
        />
      </View>

      {live && live.status === 'active' ? (
        <Card style={styles.h2h}>
          <View style={styles.h2hTop}>
            <Text style={type.bodyStrong}>
              You {myPts} · {person.firstName} {theirPts}
            </Text>
            <Text style={type.bodySmall}>{daysLeft(live.endsAt)}</Text>
          </View>
          <SplitBar left={myPts} right={theirPts} />
        </Card>
      ) : null}

      <PlayerBadges id={person.id} />

      <ReportBlockSheet
        userId={menu ? person.id : null}
        onClose={() => setMenu(false)}
        onBlocked={() => router.back()}
        onRemoved={() => router.back()}
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row' },
  money: { flexDirection: 'row', gap: space.md, marginTop: space.md },
  h2h: { padding: space.lg, gap: space.md, marginTop: space.md },
  h2hTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
