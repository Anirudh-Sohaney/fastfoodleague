import { router, useLocalSearchParams } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PowerBolt, PowerDayText } from '@/components/PowerDayText';
import { StackScreen } from '@/components/StackScreen';
import { Avatar, Button, Card, Divider, Press } from '@/components/ui';
import { DEFAULT_RIVALRY_DAYS, POWER_DAY, POWER_DAY_EXAMPLE, RIVALRY_LENGTHS, rivalryLength } from '@/data/rules';
import { ME_ID, useGameplayStore } from '@/data/store';
import { haptic } from '@/lib/haptics';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';

type Step = 'friend' | 'length' | 'stakes';

export default function NewRivalry() {
  const params = useLocalSearchParams<{ friend?: string }>();
  const store = useGameplayStore();
  const [friendId, setFriendId] = useState<string | null>(params.friend ?? null);
  const [step, setStep] = useState<Step>(params.friend ? 'length' : 'friend');
  const [days, setDays] = useState<number>(DEFAULT_RIVALRY_DAYS);

  // One live rivalry per pair.
  const busy = new Set(
    store.rivalries
      .filter((r) => r.status !== 'done' && (r.challengerId === ME_ID || r.opponentId === ME_ID))
      .map((r) => (r.challengerId === ME_ID ? r.opponentId : r.challengerId)),
  );
  const friend = friendId ? store.profile(friendId) : null;

  if (step === 'friend') {
    return (
      <StackScreen
        close
        title="Who’s your rival?"
        footer={<Button label="Next" disabled={!friendId} onPress={() => setStep('length')} />}
      >
        <Card>
          {store.friends.map((p, i) => {
            const taken = busy.has(p.id);
            const on = friendId === p.id;
            return (
              <Fragment key={p.id}>
                {i > 0 ? <Divider inset={72} /> : null}
                <Press
                  disabled={taken}
                  scaleTo={0.99}
                  onPress={() => setFriendId(p.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled: taken }}
                  style={[styles.row, on && { backgroundColor: colors.surfaceSoft }, taken && { opacity: 0.45 }]}
                >
                  <Avatar name={p.firstName} tone={p.avatarTone} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bodyStrong, { fontFamily: fonts.medium }]}>{p.firstName}</Text>
                    <Text style={type.bodySmall}>{taken ? 'Already rivals' : `${p.totalPoints} pts`}</Text>
                  </View>
                  <Radio on={on} />
                </Press>
              </Fragment>
            );
          })}
        </Card>
      </StackScreen>
    );
  }

  if (step === 'length') {
    return (
      <StackScreen
        close={!!params.friend}
        onBack={params.friend ? undefined : () => setStep('friend')}
        title="How long?"
        footer={<Button label="Next" onPress={() => setStep('stakes')} />}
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
        <Text style={[type.bodySmall, styles.note]}>The clock starts when {friend?.firstName ?? 'they'} accepts.</Text>
      </StackScreen>
    );
  }

  const { chain, dollars, points } = POWER_DAY_EXAMPLE;
  return (
    <StackScreen
      onBack={() => setStep('length')}
      title="The stakes"
      footer={
        <>
          <Text style={[type.bodySmall, { textAlign: 'center' }]}>
            {rivalryLength(days)} vs {friend?.firstName}. Most points wins.
          </Text>
          <Button
            label={`Challenge ${friend?.firstName ?? ''}`}
            disabled={!friendId}
            onPress={() => {
              if (!friendId) return;
              haptic.success();
              store.createRivalry(friendId, days);
              router.dismissTo('/rivals');
            }}
          />
        </>
      }
    >
      <View style={styles.stakes}>
        <View style={styles.win} accessible accessibilityLabel={`If you win: ${POWER_DAY.win}x Power Day.`}>
          <Text style={styles.winKicker}>If you win</Text>
          <View style={styles.winHeadline}>
            <PowerBolt size={34} color={colors.highlight} fill={colors.highlight} strokeWidth={2} />
            <Text style={styles.winBig}>{POWER_DAY.win}x</Text>
          </View>
          <PowerDayText style={styles.winTitle} />
          <Text style={styles.winBody}>
            The day after it ends, every receipt you log earns {POWER_DAY.win}x points. A ${dollars} {chain} run
            scores {Math.round(points * POWER_DAY.win)} instead of {points}.
          </Text>
        </View>

        <View style={styles.lose} accessible accessibilityLabel={`If you lose: ${POWER_DAY.lose}x points for a day.`}>
          <Text style={styles.loseKicker}>If you lose</Text>
          <Text style={type.title}>{POWER_DAY.lose}x for a day</Text>
          <Text style={type.bodySmall}>
            The day after, your receipts earn {POWER_DAY.lose}x. That ${dollars} run scores{' '}
            {Math.round(points * POWER_DAY.lose)}. Barely a scratch.
          </Text>
        </View>
      </View>
    </StackScreen>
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
  stakes: { gap: space.md },
  win: {
    backgroundColor: colors.text,
    borderRadius: radius.hero,
    padding: space.xxl,
    gap: space.xs,
    // Keeps the Power Day embers inside the card.
    overflow: 'hidden',
  },
  winKicker: { ...type.label, color: colors.receiptRule },
  winHeadline: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  winBig: {
    fontFamily: fonts.heading,
    fontSize: 56,
    lineHeight: 62,
    letterSpacing: -2,
    color: colors.highlight,
    fontVariant: ['tabular-nums'],
  },
  winTitle: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.5, color: colors.surface },
  winBody: { ...type.body, color: colors.surface, marginTop: space.sm },
  lose: {
    backgroundColor: colors.surface,
    ...outline,
    borderRadius: radius.hero,
    padding: space.xxl,
    gap: space.xs,
  },
  loseKicker: { ...type.label },
});
