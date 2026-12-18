import { router } from 'expo-router';
import { Flame, ReceiptText, Search, UserPlus, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LayoutAnimation, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Screen, useTabClearance } from '@/components/Screen';
import { STICKER } from '@/components/Sticker';
import { Avatar, EmptyState, Press, ScreenTitle } from '@/components/ui';
import { ME_ID, useGameplayStore } from '@/data/store';
import type { Profile } from '@/data/types';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';

type Period = 'week' | 'all';
const PERIODS: { key: Period; label: string }[] = [
  { key: 'week', label: 'This week' },
  { key: 'all', label: 'All time' },
];

const pointsFor = (p: Profile, period: Period) => (period === 'week' ? p.weekPoints : p.totalPoints);
const visitsFor = (p: Profile, period: Period) => (period === 'week' ? p.weekVisits : p.visitCount);

function rankProfiles(ps: Profile[], period: Period) {
  return [...ps].sort(
    (a, b) => pointsFor(b, period) - pointsFor(a, period) || a.reachedAt.localeCompare(b.reachedAt),
  );
}

const ROW_H = 84;
// Floating copy of the user's row: row + vertical padding + outline.
const PIN_H = ROW_H + 2 * space.xs + 4;
const PIN_GAP = space.sm;
const RANK_DURATION = 300;

export default function Board() {
  const store = useGameplayStore();
  const [period, setPeriod] = useState<Period>('all');
  const ranked = useMemo(() => rankProfiles(store.profiles, period), [store.profiles, period]);
  const myIndex = ranked.findIndex((p) => p.id === ME_ID);

  // The user's row offset inside the scroll content: card + list + row.
  const cardY = useRef<number | null>(null);
  const listY = useRef<number | null>(null);
  const rowY = useRef<number | null>(null);
  const scrollY = useRef(0);
  const sceneH = useRef(0);
  const pinnedRef = useRef(false);
  const [pinned, setPinned] = useState(false);
  const clearance = useTabClearance();
  const recheckPinned = useCallback(() => {
    const rowTop = cardY.current !== null && listY.current !== null && rowY.current !== null
      ? cardY.current + listY.current + rowY.current - scrollY.current
      : null;
    // Compare with the tab bar itself, not the floating copy's top edge.
    const next = ranked.length > 1 && myIndex >= 0 && rowTop !== null && sceneH.current > 0
      && rowTop >= sceneH.current - clearance;
    if (next !== pinnedRef.current) {
      pinnedRef.current = next;
      setPinned(next);
    }
  }, [clearance, myIndex, ranked.length]);
  useLayoutEffect(recheckPinned, [recheckPinned, period]);
  const latestRecheck = useRef(recheckPinned);
  useLayoutEffect(() => { latestRecheck.current = recheckPinned; }, [recheckPinned]);
  const animationCheck = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animationVersion = useRef(0);
  useEffect(() => () => {
    if (animationCheck.current !== null) clearTimeout(animationCheck.current);
  }, []);

  const choose = (next: Period) => {
    if (next === period) return;
    const version = ++animationVersion.current;
    const finish = () => {
      if (version !== animationVersion.current) return;
      if (animationCheck.current !== null) clearTimeout(animationCheck.current);
      animationCheck.current = null;
      latestRecheck.current();
    };
    if (animationCheck.current !== null) clearTimeout(animationCheck.current);
    // Some native renderers omit the completion callback; recheck after two frames too.
    animationCheck.current = setTimeout(finish, RANK_DURATION + 32);
    // Rows glide to their new rank instead of jumping.
    LayoutAnimation.configureNext({
      duration: RANK_DURATION,
      update: { type: LayoutAnimation.Types.easeInEaseOut },
    }, finish, finish);
    setPeriod(next);
  };

  const open = (p: Profile) =>
    p.id === ME_ID ? router.navigate('/you') : router.push({ pathname: '/friend/[id]', params: { id: p.id } });

  return (
    <View style={{ flex: 1 }} onLayout={(e) => { sceneH.current = e.nativeEvent.layout.height; recheckPinned(); }}>
      <Screen
        onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; recheckPinned(); }}
        scrollEventThrottle={16}
        onContentSizeChange={recheckPinned}
        footerSpace={PIN_H + PIN_GAP}
      >
        <ScreenTitle>Hall of Shame</ScreenTitle>

        {ranked.length <= 1 ? (
          <EmptyState
            icon={UserPlus}
            title="A league of one."
            action="Invite friends"
            onPress={() => router.push('/friends')}
          />
        ) : (
          <View style={styles.card} onLayout={(e) => { cardY.current = e.nativeEvent.layout.y; recheckPinned(); }}>
            <View style={styles.chips} accessibilityRole="tablist">
              {PERIODS.map((p) => {
                const on = period === p.key;
                return (
                  <Press
                    key={p.key}
                    onPress={() => choose(p.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={p.label}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[type.chip, on && { color: colors.onPrimary }]}>{p.label}</Text>
                  </Press>
                );
              })}
            </View>

            <View style={styles.list} accessibilityRole="list" onLayout={(e) => { listY.current = e.nativeEvent.layout.y; recheckPinned(); }}>
              {ranked.map((p, i) => {
                const isMe = p.id === ME_ID;
                return (
                  <View key={p.id} onLayout={isMe ? (e) => {
                    rowY.current = e.nativeEvent.layout.y;
                    recheckPinned();
                  } : undefined}>
                    <BoardRow profile={p} rank={i + 1} period={period} isMe={isMe} onPress={() => open(p)} />
                  </View>
                );
              })}
            </View>

            <Press
              onPress={() => router.push('/friends')}
              accessibilityLabel="Find your friends"
              scaleTo={0.98}
              style={styles.search}
            >
              <Search size={20} color={colors.textMuted} strokeWidth={2.25} />
              <Text style={styles.searchText}>Find your friends</Text>
            </Press>
          </View>
        )}
      </Screen>

      {pinned ? (
        <View style={[styles.pinned, { bottom: clearance + PIN_GAP }]}>
          <BoardRow
            profile={ranked[myIndex]}
            rank={myIndex + 1}
            period={period}
            isMe
            onPress={() => router.navigate('/you')}
          />
        </View>
      ) : null}
    </View>
  );
}

function BoardRow({
  profile,
  rank,
  period,
  isMe,
  onPress,
}: {
  profile: Profile;
  rank: number;
  period: Period;
  isMe: boolean;
  onPress: () => void;
}) {
  const name = isMe ? 'You' : profile.firstName;
  const pts = pointsFor(profile, period);
  const visits = visitsFor(profile, period);
  return (
    <Press
      onPress={onPress}
      scaleTo={0.98}
      style={[styles.row, isMe && styles.rowMe]}
      accessibilityLabel={`Rank ${rank}, ${isMe ? 'you' : name}, ${pts} points, ${visits} ${visits === 1 ? 'visit' : 'visits'}`}
    >
      <Avatar name={profile.firstName} tone={profile.avatarTone} size={56} />
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={1}>
          <Text style={rank === 1 ? { color: colors.primary } : null}>{rank}.</Text> {name}
        </Text>
        <View style={styles.stats}>
          <Stat icon={Flame} fill={colors.primary} fg={colors.onPrimary} value={`${pts} pts`} style={styles.statFirst} />
          <Stat icon={ReceiptText} fill={colors.win} fg={colors.text} value={`${visits} ${visits === 1 ? 'visit' : 'visits'}`} />
        </View>
      </View>
    </Press>
  );
}

function Stat({
  icon: Icon,
  fill,
  fg,
  value,
  style,
}: {
  icon: LucideIcon;
  fill: string;
  fg: string;
  value: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.stat, style]}>
      <View style={[styles.statIcon, { backgroundColor: fill }]}>
        <Icon size={13} color={fg} strokeWidth={2.75} />
      </View>
      <Text style={styles.statText}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.hero,
    ...outline,
    paddingTop: space.xl,
    paddingBottom: space.lg,
    paddingHorizontal: space.md,
  },
  chips: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.sm, marginBottom: space.md },
  chip: {
    minHeight: 40,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  chipOn: { backgroundColor: colors.text },
  list: { gap: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md + 2,
    minHeight: ROW_H,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
    borderRadius: radius.cardSm,
  },
  rowMe: { backgroundColor: colors.surfaceSoft },
  rowBody: { flex: 1, gap: space.xs + 2 },
  rowName: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text },
  stats: { flexDirection: 'row', gap: space.md, flexWrap: 'wrap' },
  // Fixed width so the visits stat lines up as a column, as in a table.
  statFirst: { minWidth: 100 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: space.sm - 2 },
  statIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.text, fontVariant: ['tabular-nums'] },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    minHeight: 52,
    marginTop: space.lg,
    marginHorizontal: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: STICKER.border,
    borderColor: colors.text,
    backgroundColor: colors.bg,
  },
  searchText: { fontFamily: fonts.regular, fontSize: 15, color: colors.textMuted },
  pinned: {
    position: 'absolute',
    // Same edges as the board card, so the row lines up with the list.
    left: space.screen,
    right: space.screen,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.hero,
    backgroundColor: colors.surface,
    ...outline,
  },
});
