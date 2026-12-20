import { router } from 'expo-router';
import { Plus, Swords, Zap } from '@/components/icons';
import { Fragment, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { RivalsTitle } from '@/components/TabTitles';
import {
  Avatar,
  Button,
  Card,
  Divider,
  EmptyState,
  Num,
  Press,
  SectionLabel,
  SplitBar,
  Tag,
} from '@/components/ui';
import { POWER_DAY, VISIT_CAP_CENTS, rivalryLength, rivalryLockText } from '@/data/rules';
import { useGameplayStore } from '@/data/store';
import type { Rivalry } from '@/data/types';
import { dateRange, daysLeft } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { colors, fonts, radius, space, type } from '@/theme/tokens';

function sides(r: Rivalry, meId: string) {
  const meChallenger = r.challengerId === meId;
  return {
    themId: meChallenger ? r.opponentId : r.challengerId,
    mine: meChallenger ? r.challengerPoints : r.opponentPoints,
    theirs: meChallenger ? r.opponentPoints : r.challengerPoints,
  };
}

function headline(name: string, mine: number, theirs: number) {
  const gap = Math.abs(mine - theirs);
  if (gap === 0) return 'Dead heat';
  if (mine > theirs) return gap >= 20 ? 'You’re running away with it' : 'You’re ahead';
  return gap >= 15 ? `${name}’s pulling away` : `${name} is just ahead`;
}

function flipLine(name: string, mine: number, theirs: number) {
  // The headline and scores already say who leads; this line is just the roast.
  if (mine > theirs) return 'Don’t get comfortable.';
  const need = theirs - mine + 1;
  if (mine === theirs) return 'Next run takes it.';
  // Points are dollars, so the gap is the size of the order that closes it. One order
  // tops out at the $30 cap, so bigger gaps take more than one run.
  if (need <= 5) return 'Any run flips it.';
  if (need * 100 <= VISIT_CAP_CENTS) return `One $${need} order flips it.`;
  if (need * 100 <= 2 * VISIT_CAP_CENTS) return 'Two big runs flip it.';
  return `${name} is cooking you.`;
}

export default function Rivals() {
  const store = useGameplayStore();
  const mineAll = store.rivalries.filter((r) => r.challengerId === store.me.id || r.opponentId === store.me.id);
  const active = mineAll.filter((r) => r.status === 'active');
  const incoming = mineAll.filter((r) => r.status === 'pending' && r.opponentId === store.me.id);
  const outgoing = mineAll.filter((r) => r.status === 'pending' && r.challengerId === store.me.id);
  const past = mineAll.filter((r) => r.status === 'done').sort((a, b) => b.endsAt.localeCompare(a.endsAt));
  // One rivalry at a time (see rivalryLock). A challenge you sent still lets you accept one.
  const lock = store.rivalryLock;
  const lockRival = lock && lock.reason !== 'cooldown' ? store.profile(lock.rivalId) : undefined;
  const lockText = lock ? rivalryLockText(lock, lockRival ? store.nameOf(lockRival) : undefined) : null;
  const canAccept = !lock || lock.reason === 'outgoing';

  return (
    <Screen>
      <RivalsTitle
        right={lock ? undefined : <Button label="New rivalry" icon={Plus} compact onPress={() => router.push('/rivalry/new')} />}
      />

      {active.length === 0 ? (
        lock ? (
          <>
            <EmptyState icon={Swords} title="No rivalry running." note={lockText ?? undefined} />
            {/* DEV ONLY, stripped from release builds. The server allows it for test accounts only. */}
            {__DEV__ && lock.reason === 'cooldown' ? (
              <Button label="Skip wait (dev)" variant="soft" onPress={store.skipRivalryWait} style={{ marginTop: space.md }} />
            ) : null}
          </>
        ) : (
          <EmptyState
            icon={Swords}
            title={past.length ? 'No rivalry running.' : 'No enemies yet.'}
            action={past.length ? 'Start a rivalry' : 'Start your first rivalry'}
            onPress={() => router.push('/rivalry/new')}
          />
        )
      ) : (
        <View style={{ gap: space.lg }}>
          {active.map((r) => (
            <ActiveRivalry key={r.id} rivalry={r} />
          ))}
        </View>
      )}

      {incoming.length + outgoing.length > 0 ? (
        <>
          <SectionLabel>Challenges</SectionLabel>
          <View style={{ gap: space.md }}>
            {incoming.map((r) => {
              const them = store.profile(r.challengerId)!;
              return (
                <Card key={r.id} style={styles.challenge}>
                  <View style={styles.challengeTop}>
                    <Avatar name={store.nameOf(them)} tone={them.avatarTone} size={44} />
                    <View style={{ flex: 1 }}>
                      <Text style={[type.body, { color: colors.textMuted }]}>
                        <Text style={styles.strong}>{store.nameOf(them)}</Text> challenged you
                      </Text>
                      <Text style={type.bodySmall}>{rivalryLength(r.days)} · winner gets a Power Day</Text>
                    </View>
                  </View>
                  <View style={styles.challengeActions}>
                    <Button
                      label="Not now"
                      variant="soft"
                      style={{ flex: 1 }}
                      onPress={() => store.respondToRivalry(r.id, false)}
                    />
                    <Button
                      label="Accept"
                      variant="win"
                      style={{ flex: 1 }}
                      disabled={!canAccept}
                      onPress={async () => {
                        if (await store.respondToRivalry(r.id, true)!==false) haptic.success();
                      }}
                    />
                  </View>
                  {canAccept ? null : <Text style={type.bodySmall}>{lockText}</Text>}
                </Card>
              );
            })}
            {outgoing.map((r) => {
              const them = store.profile(r.opponentId)!;
              return (
                <Card key={r.id} style={[styles.challenge, styles.challengeTop]}>
                  <Avatar name={store.nameOf(them)} tone={them.avatarTone} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.body, { color: colors.textMuted }]}>
                      Waiting on <Text style={styles.strong}>{store.nameOf(them)}</Text>
                    </Text>
                    <Text style={type.bodySmall}>{rivalryLength(r.days)} · winner gets a Power Day</Text>
                  </View>
                  <Button
                    label="Cancel"
                    variant="soft"
                    compact
                    onPress={() => store.respondToRivalry(r.id, false)}
                  />
                </Card>
              );
            })}
          </View>
        </>
      ) : null}

      {past.length > 0 ? (
        <>
          <SectionLabel>Past rivalries</SectionLabel>
          <Card>
            {past.map((r, i) => {
              const { themId, mine, theirs } = sides(r, store.me.id);
              const them = store.profile(themId);
              const won = r.winnerId === store.me.id;
              const name = them ? store.nameOf(them) : '';
              // Only friends have a full profile to open.
              const isFriend = store.friends.some((f) => f.id === themId);
              return (
                <Fragment key={r.id}>
                  {i > 0 ? <Divider /> : null}
                  <Press
                    scaleTo={0.99}
                    disabled={!isFriend}
                    onPress={() => router.push({ pathname: '/friend/[id]', params: { id: themId } })}
                    style={styles.pastRow}
                    accessibilityLabel={`${!r.winnerId ? 'Tied' : won ? 'Won' : 'Lost'} versus ${name}, ${r.forfeitedBy ? 'by forfeit' : `${mine} to ${theirs}`}`}
                  >
                    <Tag
                      label={!r.winnerId ? 'Tie' : won ? 'Won' : r.forfeitedBy === store.me.id ? 'Forfeit' : 'Lost'}
                      fill={won ? colors.win : colors.divider}
                    />
                    <Text style={[type.body, styles.tabular, { flex: 1 }]} numberOfLines={1}>
                      vs {name}{r.forfeitedBy ? '' : ` · ${mine} to ${theirs}`}
                    </Text>
                    <Text style={type.bodySmall}>{dateRange(r.startsAt, r.endsAt)}</Text>
                  </Press>
                </Fragment>
              );
            })}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function ActiveRivalry({ rivalry }: { rivalry: Rivalry }) {
  const store = useGameplayStore();
  const { themId, mine, theirs } = sides(rivalry, store.me.id);
  const them = store.profile(themId)!;
  const name = store.nameOf(them);
  const isFriend = store.friends.some((f) => f.id === them.id);
  const me = store.me;
  const [confirm, setConfirm] = useState(false);
  return (
    <Card style={styles.hero}>
      <View style={styles.heroTop}>
        <Text style={[type.title, { flex: 1 }]}>{headline(name, mine, theirs)}</Text>
        <Text style={[type.bodySmall, styles.strong]}>{daysLeft(rivalry.endsAt)}</Text>
      </View>

      <View style={styles.versus}>
        <Side name="You" initial={me.firstName} tone={me.avatarTone} points={mine} trailing={mine < theirs} />
        <Text style={styles.vs}>vs</Text>
        <Side
          name={name}
          initial={name}
          tone={them.avatarTone}
          points={theirs}
          trailing={theirs < mine}
          onPress={isFriend ? () => router.push({ pathname: '/friend/[id]', params: { id: them.id } }) : undefined}
        />
      </View>

      <SplitBar left={mine} right={theirs} height={14} />
      <Text style={[type.body, { textAlign: 'center' }]}>{flipLine(name, mine, theirs)}</Text>

      <View style={styles.stakes}>
        <Zap size={20} color={colors.highlight} strokeWidth={2} />
        <Text style={styles.stakesText}>
          Winner gets a <Text style={{ color: colors.highlight, fontFamily: fonts.medium }}>{POWER_DAY.win}x Power Day</Text>
          . Loser earns {POWER_DAY.lose}x.
        </Text>
      </View>

      <Press onPress={() => setConfirm(true)} style={styles.forfeit} accessibilityLabel={`Forfeit your rivalry with ${name}`}>
        <Text style={styles.forfeitText}>Forfeit</Text>
      </Press>

      <Sheet visible={confirm} onClose={() => setConfirm(false)} title={`Forfeit to ${name}?`}>
        <View style={{ gap: space.lg }}>
          <Text style={type.bodySmall}>
            You lose this rivalry now. Tomorrow {name} gets a {POWER_DAY.win}x Power Day and you earn {POWER_DAY.lose}x.
            Neither of you can start a new rivalry until that day is over.
          </Text>
          <Button
            label="Forfeit"
            onPress={async () => {
              if (await store.forfeitRivalry(rivalry.id)!==false) {
                haptic.warn();
                setConfirm(false);
              }
            }}
          />
          <Button label="Keep fighting" variant="soft" onPress={() => setConfirm(false)} />
        </View>
      </Sheet>
    </Card>
  );
}

function Side({
  name,
  initial,
  tone,
  points,
  trailing,
  onPress,
}: {
  name: string;
  initial: string;
  tone: Parameters<typeof Avatar>[0]['tone'];
  points: number;
  trailing?: boolean;
  onPress?: () => void;
}) {
  const inner = (
    <>
      <Avatar name={initial} tone={tone} size={84} />
      <Text style={[type.body, { marginTop: space.sm }]}>{name}</Text>
      <Num
        style={{ fontSize: 40, lineHeight: 46, letterSpacing: -1.5, color: trailing ? colors.textMuted : colors.text }}
      >
        {points}
      </Num>
    </>
  );
  return onPress ? (
    <Press onPress={onPress} style={styles.side} accessibilityLabel={`${name}, ${points} points`}>
      {inner}
    </Press>
  ) : (
    <View style={styles.side} accessible accessibilityLabel={`${name}, ${points} points`}>
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.hero, padding: space.xl, gap: space.lg },
  heroTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  versus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  side: { alignItems: 'center', minWidth: 110 },
  vs: { ...type.bodySmall, marginBottom: space.xxl + space.lg },
  stakes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.text,
    borderRadius: radius.cardSm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md + 2,
  },
  stakesText: { ...type.body, fontSize: 15, color: colors.surface, flex: 1 },
  challenge: { padding: space.lg, gap: space.lg },
  challengeTop: { flexDirection: 'row', alignItems: 'center', gap: space.md + 2 },
  challengeActions: { flexDirection: 'row', gap: space.md },
  pastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    minHeight: 60,
    backgroundColor: colors.surface,
  },
  strong: { fontFamily: fonts.medium, color: colors.text },
  forfeit: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
  forfeitText: { fontFamily: fonts.medium, fontSize: 15, color: colors.textMuted, textDecorationLine: 'underline' },
  tabular: { fontVariant: ['tabular-nums'] },
});
