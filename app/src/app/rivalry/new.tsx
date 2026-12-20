import { router, useLocalSearchParams } from 'expo-router';
import { Check, Search, Shuffle, Trophy, UserPlus } from '@/components/icons';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
  SlideInLeft,
  SlideInRight,
  SlideOutLeft,
  SlideOutRight,
} from 'react-native-reanimated';
import { Field } from '@/components/Field';
import { Segmented } from '@/components/Segmented';
import { StackScreen } from '@/components/StackScreen';
import { Avatar, Button, Card, Divider, Press, SectionLabel } from '@/components/ui';
import { Versus } from '@/components/Versus';
import { DEFAULT_RIVALRY_DAYS, RIVALRY_LENGTHS, rivalryLength, rivalryLockText } from '@/data/rules';
import { useGameplayStore } from '@/data/store';
import type { AvatarTone, Rivalry } from '@/data/types';
import { commas } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { usePlayerSearch } from '@/hooks/usePlayerSearch';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';

type Step = 'friend' | 'length' | 'stakes';
type Pool = 'friends' | 'everyone';
const POOLS: { key: Pool; label: string }[] = [
  { key: 'friends', label: 'Friends' },
  { key: 'everyone', label: 'Everyone' },
];
/** Rows shown under "Close to your level", and how many nearby players Random rival draws from. */
const SHOWN = 8;
const NEARBY_POOL = 20;
const ORDER: Record<Step, number> = { friend: 0, length: 1, stakes: 2 };

// Step changes slide like a stack push: forward comes in from the right, back from the left.
// Into the stakes step it's a short crossfade instead, because Versus runs its own
// entrance. All of these follow the system Reduce Motion setting (Reanimated's default).
const MOVE = { duration: 300, easing: Easing.out(Easing.cubic) };
const TRANSITIONS = {
  forward: {
    entering: SlideInRight.duration(MOVE.duration).easing(MOVE.easing),
    exiting: SlideOutLeft.duration(MOVE.duration).easing(MOVE.easing),
  },
  back: {
    entering: SlideInLeft.duration(MOVE.duration).easing(MOVE.easing),
    exiting: SlideOutRight.duration(MOVE.duration).easing(MOVE.easing),
  },
  toStakes: { entering: FadeIn.duration(200), exiting: FadeOut.duration(200) },
};
type Transition = keyof typeof TRANSITIONS;

export default function NewRivalry() {
  const params = useLocalSearchParams<{ friend?: string }>();
  const store = useGameplayStore();
  const [friendId, setFriendId] = useState<string | null>(params.friend ?? null);
  const [step, setStep] = useState<Step>(params.friend ? 'length' : 'friend');
  const [transition, setTransition] = useState<Transition>('forward');
  const [days, setDays] = useState<number>(DEFAULT_RIVALRY_DAYS);
  const [pool, setPool] = useState<Pool>(store.friends.length ? 'friends' : 'everyone');
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase().replace(/^@/, '');
  const search = usePlayerSearch(query, true);

  // One rivalry at a time. Read once on open: sending the challenge sets a lock of its own
  // while this flow is still on screen.
  const [lockAtOpen] = useState(() => store.rivalryLock);
  // Players who already challenged you: answer theirs on Rivals instead (one live rivalry per pair).
  const live = useMemo(
    () => store.rivalries.filter((r) => r.status !== 'done' && (r.challengerId === store.me.id || r.opponentId === store.me.id)),
    [store.rivalries, store.me.id],
  );
  const busy = useMemo(() => new Set(live.map((r) => (r.challengerId === store.me.id ? r.opponentId : r.challengerId))), [live, store.me.id]);
  const friendIds = useMemo(() => new Set(store.friends.map((p) => p.id)), [store.friends]);
  // Anyone on Everyone who isn't you or a friend. Hidden and blocked players are already out.
  const others = useMemo(
    () => (store.isDemo ? store.everyone : query ? search.players : store.candidates).filter((p) => p.id !== store.me.id && !friendIds.has(p.id)),
    [store.isDemo, store.everyone, store.candidates, query, search.players, store.me.id, friendIds],
  );
  // Closest points total first, so a random pick is a fair fight.
  const myPoints = store.me.totalPoints;
  const nearby = useMemo(
    () => (store.isDemo ? others : store.candidates)
      .filter((p) => !busy.has(p.id))
      .sort((a, b) => Math.abs(a.totalPoints - myPoints) - Math.abs(b.totalPoints - myPoints))
      .slice(0, NEARBY_POOL),
    [store.isDemo, store.candidates, others, busy, myPoints],
  );
  const shown = useMemo(() => {
    const list = query
      ? others.filter((p) => p.username.toLowerCase().includes(query))
        .sort((a, b) => Number(b.username.toLowerCase().startsWith(query)) - Number(a.username.toLowerCase().startsWith(query)))
        .slice(0, SHOWN)
      : nearby.slice(0, SHOWN);
    // Keep a random pick visible even when it isn't in the first few rows.
    const picked = !query && friendId && !friendIds.has(friendId) ? others.find((p) => p.id === friendId) : undefined;
    return picked && !list.includes(picked) ? [picked, ...list] : list;
  }, [query, others, nearby, friendId, friendIds]);

  // A pick from the other tab would be off screen, so switching clears it.
  const choosePool = (next: Pool) => {
    if (next === pool) return;
    setPool(next);
    setFriendId(null);
  };

  // The outgoing step leaves with the `exiting` it last rendered with, so commit the
  // transition first and switch steps on the next frame.
  const go = (next: Step) => {
    setTransition(next === 'stakes' ? 'toStakes' : ORDER[next] > ORDER[step] ? 'forward' : 'back');
    requestAnimationFrame(() => setStep(next));
  };

  const { entering, exiting } = TRANSITIONS[transition];
  return (
    // Skip the first step's entrance (the route push already animates it) and any
    // exits when the whole flow closes.
    <LayoutAnimationConfig skipEntering skipExiting>
      <View style={styles.stage}>
        <Animated.View
          key={step}
          style={StyleSheet.absoluteFill}
          entering={entering}
          exiting={exiting}
        >
          {renderStep()}
        </Animated.View>
      </View>
    </LayoutAnimationConfig>
  );

  function renderStep(): ReactNode {
    const friend = friendId ? store.profile(friendId) : null;
    const name = friend ? store.nameOf(friend) : 'they';

    if (lockAtOpen) {
      const other = lockAtOpen.reason === 'cooldown' ? undefined : store.profile(lockAtOpen.rivalId);
      return (
        <StackScreen close title="One rivalry at a time">
          <Text style={type.body}>{rivalryLockText(lockAtOpen, other ? store.nameOf(other) : undefined)}</Text>
        </StackScreen>
      );
    }

    if (step === 'friend') {
      const pick = (id: string) => setFriendId(id);
      return (
        <StackScreen
          close
          title="Who’s your rival?"
          footer={<Button label="Next" disabled={!friendId} onPress={() => go('length')} />}
        >
          <Segmented options={POOLS} value={pool} onChange={choosePool} style={styles.pools} />
          {pool === 'friends' ? (
            store.friends.length ? (
              <Card>
                {store.friends.map((p, i) => (
                  <Fragment key={p.id}>
                    {i > 0 ? <Divider inset={72} /> : null}
                    <PickRow
                      name={p.firstName}
                      tone={p.avatarTone}
                      sub={busy.has(p.id) ? 'Challenged you already' : `${commas(p.totalPoints)} pts`}
                      on={friendId === p.id}
                      disabled={busy.has(p.id)}
                      onPress={() => pick(p.id)}
                    />
                  </Fragment>
                ))}
              </Card>
            ) : (
              <View style={styles.empty}>
                <Text style={type.title}>No friends yet.</Text>
                <Text style={type.bodySmall}>Pick someone from Everyone, or invite your crew.</Text>
                <Button label="Find a rival on Everyone" icon={Trophy} onPress={() => choosePool('everyone')} />
                <Button label="Invite friends" variant="soft" icon={UserPlus} onPress={() => router.push('/friends')} />
              </View>
            )
          ) : !store.showOnEveryone ? (
            <View style={styles.empty}>
              <Text style={type.title}>You’re hidden from Everyone.</Text>
              <Text style={type.bodySmall}>
                Players you don’t know can only face you if you show up on Everyone. Turn it back on in Settings to challenge them.
              </Text>
              <Button label="Open Settings" variant="soft" onPress={() => router.push('/settings')} />
            </View>
          ) : (
            <>
              <Field
                label="Find a player"
                hideLabel
                value={q}
                onChangeText={setQ}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Search @username"
                returnKeyType="search"
                trailing={<Search size={20} color={colors.textMuted} strokeWidth={2} />}
              />
              <Button
                label="Random rival"
                variant="soft"
                icon={Shuffle}
                style={styles.random}
                disabled={!nearby.length}
                onPress={() => {
                  haptic.tap();
                  const options = nearby.filter((p) => p.id !== friendId);
                  const p = options[Math.floor(Math.random() * options.length)];
                  if (p) pick(p.id);
                }}
              />
              <SectionLabel>{query ? 'Players' : 'Close to your level'}</SectionLabel>
              {shown.length ? (
                <Card>
                  {shown.map((p, i) => (
                    <Fragment key={p.id}>
                      {i > 0 ? <Divider inset={72} /> : null}
                      <PickRow
                        name={`@${p.username}`}
                        tone={p.avatarTone}
                        sub={busy.has(p.id) ? 'Challenged you already' : [`${commas(p.totalPoints)} pts`, p.title].filter(Boolean).join(' · ')}
                        on={friendId === p.id}
                        disabled={busy.has(p.id)}
                        onPress={() => pick(p.id)}
                      />
                    </Fragment>
                  ))}
                </Card>
              ) : (
                <Text style={[type.bodySmall, styles.note]}>No one goes by “{query}”.</Text>
              )}
              <Text style={[type.bodySmall, styles.note]}>
                They only see your username, title, points and streak. No messages.
              </Text>
            </>
          )}
        </StackScreen>
      );
    }

    if (step === 'length') {
      return (
        <StackScreen
          close={!!params.friend}
          onBack={params.friend ? undefined : () => go('friend')}
          title="How long?"
          footer={<Button label="Next" onPress={() => go('stakes')} />}
        >
          <View style={styles.options} accessibilityRole="radiogroup">
            {RIVALRY_LENGTHS.map((l) => {
              const on = l.days === days;
              return (
                <Press
                  key={l.days}
                  onPress={() => setDays(l.days)}
                  scaleTo={0.98}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${l.label}. ${l.note}`}
                  style={[styles.option, on && styles.optionOn]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={type.title}>{l.label}</Text>
                    <Text style={type.bodySmall}>{l.note}</Text>
                  </View>
                  <Radio on={on} />
                </Press>
              );
            })}
          </View>
          <Text style={[type.bodySmall, styles.note]}>The clock starts when {name} accepts.</Text>
        </StackScreen>
      );
    }

    if (!friend || !friendId) return null;
    const computed = store.isDemo ? records(store.rivalries, friend.id, store.me.id) : null;
    const me = store.records?.[store.me.id] ?? computed?.me ?? {wins:0,losses:0};
    const rival = store.records?.[friend.id] ?? computed?.rival ?? {wins:0,losses:0};
    return (
      <Versus
        me={{ profile: store.me, name: store.me.firstName, label: 'You', ...me }}
        rival={{ profile: friend, name, label: name, ...rival }}
        terms={`${rivalryLength(days)} · Most points wins`}
        onBack={() => go('length')}
        onChallenge={async () => {
          if (await store.createRivalry(friendId, days) !== false) {
            haptic.success();
            router.dismissTo('/rivals');
          }
        }}
      />
    );
  }
}

/** Count both players' finished rivalries, including matches against each other. */
function records(rivalries: Rivalry[], rivalId: string, meId: string) {
  const me = { wins: 0, losses: 0 };
  const rival = { wins: 0, losses: 0 };
  for (const { status, winnerId, challengerId, opponentId } of rivalries) {
    if (status !== 'done' || !winnerId) continue;
    if (challengerId === meId || opponentId === meId) me[winnerId === meId ? 'wins' : 'losses']++;
    if (challengerId === rivalId || opponentId === rivalId) rival[winnerId === rivalId ? 'wins' : 'losses']++;
  }
  return { me, rival };
}

function PickRow({ name, tone, sub, on, disabled, onPress }: {
  name: string;
  tone: AvatarTone;
  sub: string;
  on: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Press
      disabled={disabled}
      scaleTo={0.99}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${name}. ${sub}`}
      accessibilityState={{ selected: on, disabled }}
      style={[styles.row, on && { backgroundColor: colors.surfaceSoft }, disabled && { opacity: 0.45 }]}
    >
      <Avatar name={name} tone={tone} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={[type.bodyStrong, { fontFamily: fonts.medium }]} numberOfLines={1}>{name}</Text>
        <Text style={type.bodySmall} numberOfLines={1}>{sub}</Text>
      </View>
      <Radio on={on} />
    </Press>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <View style={[styles.radio, on && styles.radioOn]}>
      {on ? <Check size={16} color={colors.text} strokeWidth={3} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md + 2,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 68,
    backgroundColor: colors.surface,
  },
  radio: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: colors.highlight, borderColor: colors.text },
  options: { gap: space.md },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    ...outline,
    borderRadius: radius.card,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
  },
  optionOn: { backgroundColor: colors.surfaceSoft },
  note: { textAlign: 'center', marginTop: space.lg },
  pools: { marginBottom: space.lg },
  random: { marginTop: space.md },
  empty: { gap: space.md, alignItems: 'stretch', paddingTop: space.md },
});
