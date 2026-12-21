import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Clock, Ellipsis, Plus, Swords } from '@/components/icons';
import { Fragment, useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { RivalryTear } from '@/components/RivalryTear';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { RivalryTug, VersusBadge } from '@/components/RivalryTug';
import { PowerDayText } from '@/components/PowerDayText';
import { RivalsTitle } from '@/components/TabTitles';
import {
  Avatar,
  Button,
  Card,
  Divider,
  EmptyState,
  Press,
  SectionLabel,
  Tag,
} from '@/components/ui';
import { POWER_DAY, rivalryLength, rivalryLockText } from '@/data/rules';
import { useGameplayStore } from '@/data/store';
import type { Photo, Rivalry } from '@/data/types';
import { dateRange, daysLeft } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { colors, fonts, outline, radius, space, tugColors, type } from '@/theme/tokens';

function sides(r: Rivalry, meId: string) {
  const meChallenger = r.challengerId === meId;
  return {
    themId: meChallenger ? r.opponentId : r.challengerId,
    mine: meChallenger ? r.challengerPoints : r.opponentPoints,
    theirs: meChallenger ? r.opponentPoints : r.challengerPoints,
  };
}

export default function Rivals() {
  const store = useGameplayStore();
  const mineAll = store.rivalries.filter((r) => r.challengerId === store.me.id || r.opponentId === store.me.id);
  // Hold the card through the store refresh, which can precede the mutation result.
  const [exit, setExit] = useState<{ rivalry: Rivalry; tearing: boolean } | null>(null);
  const clearExit = useCallback(() => setExit(null), []);
  const reduceMotion = useReducedMotion();
  const active = exit ? [exit.rivalry] : mineAll.filter((r) => r.status === 'active');
  const incoming = mineAll.filter((r) => r.status === 'pending' && r.opponentId === store.me.id);
  const outgoing = mineAll.filter((r) => r.status === 'pending' && r.challengerId === store.me.id);
  const past = mineAll.filter((r) => r.status === 'done' && r.id !== exit?.rivalry.id).sort((a, b) => b.endsAt.localeCompare(a.endsAt));
  // One rivalry at a time (see rivalryLock). A challenge you sent still lets you accept one.
  const lock = store.rivalryLock;
  const lockRival = lock && lock.reason !== 'cooldown' ? store.profile(lock.rivalId) : undefined;
  const lockText = lock ? rivalryLockText(lock, lockRival ? store.nameOf(lockRival) : undefined) : null;
  const canAccept = !lock || lock.reason === 'outgoing';

  const empty = (
    lock ? (
      <>
        <EmptyState icon={Swords} title="No rivalry running." note={lockText ?? undefined} />
        {/* DEV ONLY: debug builds or EXPO_PUBLIC_DEV_SKIP=1 test builds. The server allows it for test accounts only. */}
        {(__DEV__ || process.env.EXPO_PUBLIC_DEV_SKIP === '1') && lock.reason === 'cooldown' ? (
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
  );

  return (
    <Screen>
      <RivalsTitle
        right={lock || active.length === 0 ? undefined : <Button label="New rivalry" icon={Plus} compact onPress={() => router.push('/rivalry/new')} />}
      />

      {active.length === 0 ? (
        empty
      ) : (
        <View style={{ gap: space.lg }}>
          {active.map((r) => (
            <ActiveRivalry
              key={r.id}
              rivalry={r}
              pending={exit !== null}
              replacement={exit?.tearing ? empty : null}
              onDone={clearExit}
              onForfeit={async () => {
                setExit({ rivalry: r, tearing: false });
                try {
                  if (await store.forfeitRivalry(r.id) === false) {
                    clearExit();
                    return false;
                  }
                  haptic.warn();
                  setExit(reduceMotion ? null : { rivalry: r, tearing: true });
                  return true;
                } catch {
                  clearExit();
                  return false;
                }
              }}
            />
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
                    <Avatar name={store.nameOf(them)} tone={them.avatarTone} size={44} photo={them.photo} />
                    <View style={{ flex: 1 }}>
                      <Text style={[type.body, { color: colors.textMuted }]}>
                        <Text style={styles.strong}>{store.nameOf(them)}</Text> challenged you
                      </Text>
                      <ChallengeStakes days={r.days} />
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
                        if (await store.respondToRivalry(r.id, true) === false) return;
                        haptic.success();
                        router.push({ pathname: '/rivalry/accepted', params: { rival: r.challengerId, days: String(r.days) } });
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
                  <Avatar name={store.nameOf(them)} tone={them.avatarTone} size={44} photo={them.photo} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.body, { color: colors.textMuted }]}>
                      Waiting on <Text style={styles.strong}>{store.nameOf(them)}</Text>
                    </Text>
                    <ChallengeStakes days={r.days} />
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

function ActiveRivalry({ rivalry, pending, replacement, onForfeit, onDone }: {
  rivalry: Rivalry;
  pending: boolean;
  replacement: ReactNode;
  onForfeit: () => Promise<boolean>;
  onDone: () => void;
}) {
  const store = useGameplayStore();
  const { themId, mine, theirs } = sides(rivalry, store.me.id);
  const them = store.profile(themId)!;
  const name = store.nameOf(them);
  const isFriend = store.friends.some((f) => f.id === them.id);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const gap = Math.abs(mine - theirs);
  const lead = mine > theirs ? 'You lead' : `${name} leads`;
  const card = (
    <Card style={styles.hero}>
      <View style={styles.heroTop}>
        <Clock size={17} strokeWidth={2.4} color={colors.text} />
        <Text style={[type.chip, { flex: 1 }]}>{daysLeft(rivalry.endsAt)}</Text>
        <Press style={styles.options} accessibilityLabel="Rivalry options" onPress={() => { setConfirm(false); setOptionsOpen(true); }}>
          <Ellipsis size={23} strokeWidth={3} color={colors.text} />
        </Press>
      </View>

      <View style={styles.versus}>
        <Side name="You" initial={store.me.firstName} photo={store.me.photo} points={mine} />
        <VersusBadge />
        <Side
          right
          name={name}
          initial={name}
          photo={them.photo}
          points={theirs}
          onPress={isFriend ? () => router.push({ pathname: '/friend/[id]', params: { id: them.id } }) : undefined}
        />
      </View>
      <RivalryTug mine={mine} theirs={theirs} />
      <Text style={styles.lead} accessibilityLiveRegion="polite">
        {gap === 0 ? 'Dead heat.' : `${lead} by ${gap} ${gap === 1 ? 'pt' : 'pts'}`}
      </Text>
      <View style={styles.stakes}>
        <Text style={styles.stakesText}>Winner <Text style={styles.multiplier}>{POWER_DAY.win}×</Text></Text>
        <Text style={[styles.stakesText, styles.power]}>Power Day</Text>
        <Text style={styles.stakesText}>Loser <Text style={styles.multiplier}>{POWER_DAY.lose}×</Text></Text>
      </View>

    </Card>
  );

  return (
    <>
      {replacement ? (
        <RivalryTear replacement={replacement} onDone={onDone}>{card}</RivalryTear>
      ) : card}
      <Sheet visible={optionsOpen} onClose={() => { if (!pending) setOptionsOpen(false); }}
        title={confirm ? `Forfeit to ${name}?` : 'Rivalry options'}>
        {!confirm ? (
          <Button label="Forfeit rivalry" onPress={() => setConfirm(true)} />
        ) : (
          <View style={{ gap: space.lg }}>
            <Text style={type.bodySmall}>
              You lose this rivalry now. Tomorrow {name} gets a {POWER_DAY.win}x Power Day and you earn {POWER_DAY.lose}x.
              Neither of you can start a new rivalry until that day is over.
            </Text>
            <Button
              label={pending ? 'Forfeiting…' : 'Forfeit'}
              disabled={pending}
              onPress={async () => {
                if (await onForfeit()) setOptionsOpen(false);
              }}
            />
            <Button label="Keep fighting" disabled={pending} variant="soft" onPress={() => setOptionsOpen(false)} />
          </View>
        )}
      </Sheet>
    </>
  );
}

function Side({
  name,
  initial,
  photo,
  points,
  right,
  onPress,
}: {
  name: string;
  initial: string;
  /** Friends only: the server sends no photo for a stranger rival. */
  photo?: Photo | null;
  points: number;
  right?: boolean;
  onPress?: () => void;
}) {
  const inner = (
    <>
      <View style={styles.player}>
        <View style={[styles.initial, { backgroundColor: right ? tugColors.blue : tugColors.red }]}>
          <Text style={[type.chip, !right && { color: colors.onPrimary }]}>
            {initial.replace(/^@/, '').charAt(0).toUpperCase()}
          </Text>
          {photo ? (
            <Image source={{ uri: photo.uri, cacheKey: photo.key }} cachePolicy="memory-disk" recyclingKey={photo.key} style={StyleSheet.absoluteFill} />
          ) : null}
        </View>
        <Text style={[type.bodyStrong, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
      </View>
      <Text style={styles.score} adjustsFontSizeToFit numberOfLines={1}>{points}</Text>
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

/** "3 days · winner gets a Power Day", with Power Day on fire like the rivalry cutscene. */
function ChallengeStakes({ days }: { days: number }) {
  return (
    <View style={styles.stakesLine} accessible accessibilityLabel={`${rivalryLength(days)}, winner gets a Power Day`}>
      {/* Separate chunks so a narrow card breaks between phrases, never leaving "a" alone. */}
      <Text style={type.bodySmall}>{rivalryLength(days)} ·</Text>
      <Text style={type.bodySmall}>winner gets</Text>
      <View style={styles.stakesChunk}>
        <Text style={type.bodySmall}>a</Text>
        <PowerDayText style={styles.stakesPower} label="Power Day" onLight />
      </View>
    </View>
  );
}

/** One space in JetBrains Mono at bodySmall size (0.6 em), so chunked text keeps normal word spacing. */
const CHAR = type.bodySmall.fontSize * 0.6;


const styles = StyleSheet.create({
  hero: { borderRadius: radius.hero },
  heroTop: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.lg,
    borderBottomWidth: 1.5, borderColor: colors.text,
  },
  options: { width: 50, height: 48, alignItems: 'center', justifyContent: 'center' },
  versus: { flexDirection: 'row', alignItems: 'center', paddingTop: space.lg },
  side: { alignItems: 'center', flex: 1, minWidth: 0, paddingHorizontal: space.sm },
  player: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  initial: { ...outline, width: 26, height: 26, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  score: { ...type.display, fontSize: 56, lineHeight: 70, letterSpacing: -3, textAlign: 'center', width: '100%' },
  lead: { ...type.title, textAlign: 'center', fontSize: 18, paddingHorizontal: space.md, marginBottom: space.lg },
  stakes: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.text,
    paddingVertical: space.md, paddingHorizontal: space.xs,
  },
  stakesLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: CHAR },
  stakesChunk: { flexDirection: 'row', alignItems: 'center', columnGap: CHAR },
  stakesPower: { ...type.bodySmall, fontFamily: fonts.medium },
  stakesText: { ...type.label, fontSize: 12, textAlign: 'center', color: colors.surface, flex: 1 },
  power: { borderColor: colors.textMuted, borderLeftWidth: 1, borderRightWidth: 1 },
  multiplier: { ...type.chip, color: colors.highlight },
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
  tabular: { fontVariant: ['tabular-nums'] },
});
