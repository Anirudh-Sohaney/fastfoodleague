import { router } from 'expo-router';
import { Check, Crown, Flame, Search, Trophy, UserPlus } from '@/components/icons';
import { Fragment, memo, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { HallOfShameHeader } from '@/components/HallOfShameHeader';
import { ReportBlockSheet } from '@/components/ReportBlockSheet';
import { PlayerBadges } from '@/components/PlayerBadges';
import { StreakAvatar, StreakBadge } from '@/components/Streak';
import { Screen, useTabClearance } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Sheet } from '@/components/Sheet';
import { STICKER } from '@/components/Sticker';
import { Avatar, Button, Divider, EmptyState, Press } from '@/components/ui';
import { byPoints, everyoneLeaderboard, periodPoints as pointsFor, rankMoves, type Period } from '@/data/mockServer';
import { STREAK_FIRE, STREAK_SHOW, VISIT_CAP_CENTS } from '@/data/rules';
import { useGameplayStore } from '@/data/store';
import { REACTIONS, type AvatarTone, type EveryoneBoard, type Photo, type PublicCard, type ReactionId } from '@/data/types';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { commas } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';

type Which = 'friends' | 'everyone';
const BOARDS: { key: Which; label: string }[] = [
  { key: 'friends', label: 'Friends' },
  { key: 'everyone', label: 'Everyone' },
];
const PERIODS: { key: Period; label: string }[] = [
  { key: 'week', label: 'This week' },
  { key: 'all', label: 'All time' },
];

/** One leaderboard entry, whichever board it's on. */
type RowData = {
  id: string;
  rank: number;
  /** "Jake" on Friends, "@jakeyb" on Everyone, "You" for the viewer. */
  label: string;
  avatarName: string;
  tone: AvatarTone;
  points: number;
  streak: number;
  /** Places gained since yesterday (negative = dropped). */
  move: number;
  isMe: boolean;
  /** Self and friends only; the store has no photo for strangers. */
  photo?: Photo | null;
};

const EMPTY = new Set<string>();

type Slot = `${Which}:${Period}`;
type BoardData = { rows: RowData[]; mine: RowData; toPass: number | null };
/** Content offsets of the user's own row: list card + row inside it, or the podium. */
type Geometry = { listY: number | null; rowY: number | null; podiumY: number | null; podiumH: number };
const NO_GEOMETRY: Geometry = { listY: null, rowY: null, podiumY: null, podiumH: 0 };
const MAX_VISIT_POINTS = VISIT_CAP_CENTS / 100;

// Podium order left to right is 2, 1, 3. Each place has its own block height and color.
const PLACES = [
  { index: 1, height: 100, fill: colors.fireMustard, ring: colors.fireMustard, avatar: 48 },
  { index: 0, height: 128, fill: colors.vsLeft, ring: colors.fireOrange, avatar: 64 },
  { index: 2, height: 82, fill: colors.surface, ring: colors.surface, avatar: 48 },
] as const;

const ROW_H = 60;
// Floating "You" card: padding + avatar row + gap + progress bar + outline.
const PIN_H = 2 * space.md + 44 + space.md - 2 + 10 + 4;
const PIN_GAP = space.sm;

export default function Board() {
  const store = useGameplayStore();
  // New users with no friends yet start on Everyone, so nobody opens an empty board.
  const [which, setWhich] = useState<Which>(store.friends.length ? 'friends' : 'everyone');
  const [period, setPeriod] = useState<Period>('all');
  // The card sheet owns its state, so opening it doesn't re-render the whole board.
  const cardSheet = useRef<CardSheetHandle>(null);
  const [reportId, setReportId] = useState<string | null>(null);

  // Every board+period combination is built once, the first time it's shown, and then stays
  // mounted while hidden. Switching Friends/Everyone or This week/All time is a show/hide.
  const slot: Slot = `${which}:${period}`;
  const [seen, setSeen] = useState<Partial<Record<Slot, true>>>({ [slot]: true });
  const friendIds = useMemo(() => new Set(store.friends.map((f) => f.id)), [store.friends]);
  const profileOf = store.profile;

  // Built lazily per slot and kept until the underlying data changes.
  const cache = useMemo(() => {
    const cards = new Map<Period, EveryoneBoard>();
    const data = new Map<Slot, BoardData>();
    // The mock only renders the viewer's view, and the viewer always sees their own rank,
    // so the opt-out set is empty here; the server applies it for everyone else.
    const everyoneCards = (period: Period): EveryoneBoard => {
      let board = cards.get(period);
      if (!board) {
        if (!store.boards) board = everyoneLeaderboard(store.everyone, store.me, period, EMPTY);
        else {
          const view = store.boards.everyone[period];
          const card = (r: typeof view.rows[number]): PublicCard => ({
            id:r.id, username:r.username, avatarTone:r.avatar_tone, title:r.title,
            rank:r.rank, points:r.points, streak:r.streak_days, move:r.move,
          });
          board = { top:view.rows.filter(r=>r.rank<=100).map(card), me:card(view.me!), toPass:view.toPass };
        }
        cards.set(period, board);
      }
      return board;
    };
    const build = (key: Slot): BoardData => {
      const [board, period] = key.split(':') as [Which, Period];
      if (board === 'everyone') {
        const everyone = everyoneCards(period);
        const toRow = (c: PublicCard): RowData => ({
          id: c.id,
          rank: c.rank,
          label: c.id === store.me.id ? 'You' : `@${c.username}`,
          avatarName: c.username,
          tone: c.avatarTone,
          points: c.points,
          streak: c.streak,
          move: c.move,
          isMe: c.id === store.me.id,
          photo: profileOf(c.id)?.photo,
        });
        return { rows: everyone.top.map(toRow), mine: toRow(everyone.me), toPass: everyone.toPass };
      }
      const view = store.boards?.friends[period];
      if (view) {
        const toRow = (p: typeof view.rows[number]): RowData => ({
          id:p.id, rank:p.rank, label:p.id===store.me.id ? 'You' : p.first_name ?? `@${p.username}`,
          avatarName:p.first_name ?? p.username, tone:p.avatar_tone, points:p.points,
          streak:p.streak_days, move:p.move, isMe:p.id===store.me.id,
          photo:profileOf(p.id)?.photo,
        });
        return {rows:view.rows.map(toRow),mine:toRow(view.me!),toPass:view.toPass};
      }
      const ranked = [...store.profiles].sort(byPoints(period));
      const moves = rankMoves(ranked, period);
      const list = ranked.map((p, i): RowData => ({
        id: p.id,
        rank: i + 1,
        label: p.id === store.me.id ? 'You' : p.firstName,
        avatarName: p.firstName,
        tone: p.avatarTone,
        points: pointsFor(p, period),
        streak: p.streakDays,
        move: moves.get(p.id) ?? 0,
        isMe: p.id === store.me.id,
        photo: p.photo,
      }));
      const i = list.findIndex((r) => r.isMe);
      return { rows: list, mine: list[i], toPass: i > 0 ? list[i - 1].points - list[i].points + 1 : null };
    };
    return {
      everyoneCards,
      dataFor: (key: Slot) => {
        let d = data.get(key);
        if (!d) data.set(key, (d = build(key)));
        return d;
      },
    };
  }, [store.boards, store.everyone, store.me, store.profiles, profileOf]);

  const { rows, mine, toPass } = cache.dataFor(slot);
  const meOnPodium = mine.rank <= 3;
  const friendsEmpty = which === 'friends' && rows.length <= 1;
  const invited = store.invitesSent > 0 || store.sentRequests.length > 0;

  // Where the user's own row sits in the scroll content, measured per slot (each stays mounted).
  const geometry = useRef<Partial<Record<Slot, Geometry>>>({});
  const scrollY = useRef(0);
  const sceneH = useRef(0);
  const pinnedRef = useRef(false);
  const [pinned, setPinned] = useState(false);
  const clearance = useTabClearance();
  const recheckPinned = useCallback(() => {
    const g = geometry.current[slot] ?? NO_GEOMETRY;
    const contentY = meOnPodium ? g.podiumY
      : g.listY !== null && g.rowY !== null ? g.listY + g.rowY : null;
    const rowTop = contentY === null ? null : contentY - scrollY.current;
    const ownHeight = meOnPodium ? g.podiumH : ROW_H;
    const next = !friendsEmpty && rowTop !== null && sceneH.current > 0
      && (rowTop + ownHeight <= 0 || rowTop >= sceneH.current - clearance);
    if (next !== pinnedRef.current) {
      pinnedRef.current = next;
      setPinned(next);
    }
  }, [clearance, friendsEmpty, meOnPodium, slot]);
  useLayoutEffect(recheckPinned, [recheckPinned]);
  const latestRecheck = useRef(recheckPinned);
  useLayoutEffect(() => { latestRecheck.current = recheckPinned; }, [recheckPinned]);

  // The other slot is already mounted (or mounts once, the first time), so these just swap.
  const show = (next: Slot) => {
    if (!seen[next]) setSeen((s) => ({ ...s, [next]: true }));
  };
  const choosePeriod = (next: Period) => {
    if (next === period) return;
    show(`${which}:${next}`);
    setPeriod(next);
  };
  const chooseBoard = (next: Which) => {
    if (next === which) return;
    show(`${next}:${period}`);
    setWhich(next);
  };
  const chooseRef = useRef(chooseBoard);
  useLayoutEffect(() => { chooseRef.current = chooseBoard; });
  const seeEveryone = useCallback(() => chooseRef.current('everyone'), []);
  // Hidden slots lay out at zero size: only the visible slot's measurements count.
  const shownRef = useRef(slot);
  useLayoutEffect(() => { shownRef.current = slot; }, [slot]);
  const measure = useCallback((key: Slot, patch: Partial<Geometry>) => {
    if (key !== shownRef.current) return;
    geometry.current[key] = { ...(geometry.current[key] ?? NO_GEOMETRY), ...patch };
    latestRecheck.current();
  }, []);

  // Friends open their full profile anywhere; strangers only ever get the public card.
  const open = useCallback((r: RowData) => {
    if (r.isMe) return router.navigate('/you');
    if (friendIds.has(r.id)) return router.push({ pathname: '/friend/[id]', params: { id: r.id } });
    const c = cache.everyoneCards(shownRef.current.endsWith(':week') ? 'week' : 'all').top.find((x) => x.id === r.id);
    if (c) cardSheet.current?.open(c);
  }, [friendIds, cache]);
  const longPress = useCallback(
    (r: RowData) => (r.isMe || friendIds.has(r.id) ? undefined : () => setReportId(r.id)),
    [friendIds],
  );

  const myNote = noteFor(which, toPass, store.showOnEveryone);
  const myNoteSpoken = toPass === null ? myNote : `${toPass} ${toPass === 1 ? 'point' : 'points'} to pass number ${mine.rank - 1}`;

  return (
    <View style={{ flex: 1 }} onLayout={(e) => { sceneH.current = e.nativeEvent.layout.height; recheckPinned(); }}>
      <Screen
        onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; recheckPinned(); }}
        scrollEventThrottle={16}
        onContentSizeChange={recheckPinned}
        footerSpace={PIN_H + PIN_GAP}
      >
        <HallOfShameHeader />

        <Segmented options={BOARDS} value={which} onChange={chooseBoard} style={styles.switch} />

        {friendsEmpty ? null : (
          <View style={styles.chips} accessibilityRole="tablist">
            {PERIODS.map((p) => {
              const on = period === p.key;
              return (
                <Press
                  key={p.key}
                  onPress={() => choosePeriod(p.key)}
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
        )}

        {(Object.keys(seen) as Slot[]).map((key) => {
          const data = cache.dataFor(key);
          const board = key.split(':')[0] as Which;
          return (
            <Stage key={key} shown={key === slot}>
              <BoardBody
                slot={key}
                board={board}
                data={data}
                note={noteFor(board, data.toPass, store.showOnEveryone)}
                invited={invited}
                onOpen={open}
                onLongPress={longPress}
                onMeasure={measure}
                onSeeEveryone={seeEveryone}
              />
            </Stage>
          );
        })}
      </Screen>

      {pinned ? (
        <MyCard
          row={mine}
          note={myNote}
          spoken={myNoteSpoken}
          progress={toPass === null ? 1 : mine.points / (mine.points + toPass)}
          onPress={() => open(mine)}
          style={{ bottom: clearance + PIN_GAP }}
        />
      ) : null}

      <PublicCardSheet ref={cardSheet} onReport={setReportId} />
      <ReportBlockSheet userId={reportId} onClose={() => setReportId(null)} />
    </View>
  );
}

/**
 * Shows one mounted board slot and hides the rest. The slot being shown fades in quickly;
 * only its opacity animates, so the swap stays cheap however many rows it holds.
 */
function Stage({ shown, children }: { shown: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  const [fade] = useState(() => new Animated.Value(1));
  const wasShown = useRef(shown);
  useLayoutEffect(() => {
    if (shown && !wasShown.current && !reduce) {
      fade.setValue(0);
      Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
    }
    wasShown.current = shown;
  }, [shown, reduce, fade]);
  return <Animated.View style={shown ? { opacity: fade } : styles.offstage}>{children}</Animated.View>;
}

// A visit scores at most $30, so this is the fewest receipts that could pass the next player.
function noteFor(board: Which, toPass: number | null, showOnEveryone: boolean) {
  if (board === 'everyone' && !showOnEveryone) return 'Hidden from Everyone · only you see this';
  if (toPass === null) return 'You’re on top. Stay there.';
  const receipts = Math.ceil(toPass / MAX_VISIT_POINTS);
  return `Log ${receipts} ${receipts === 1 ? 'receipt' : 'receipts'} to climb`;
}

/**
 * One board's podium, list and footer. Memoized and kept mounted while hidden, so switching
 * Friends/Everyone is a show/hide instead of rebuilding ~100 rows.
 */
const BoardBody = memo(function BoardBody({
  slot,
  board,
  data,
  note,
  invited,
  onOpen,
  onLongPress,
  onMeasure,
  onSeeEveryone,
}: {
  slot: Slot;
  board: Which;
  data: BoardData;
  note: string;
  invited: boolean;
  onOpen: (r: RowData) => void;
  onLongPress: (r: RowData) => (() => void) | undefined;
  onMeasure: (slot: Slot, patch: Partial<Geometry>) => void;
  onSeeEveryone: () => void;
}) {
  const { rows, mine } = data;
  if (board === 'friends' && rows.length <= 1) {
    return (
      <View style={{ gap: space.md }}>
        {/* Copy follows whether they've already sent their link. */}
        <EmptyState
          icon={UserPlus}
          title={invited ? 'Invites sent. Now we wait.' : 'A league of one. Invite people.'}
          action={invited ? 'Invite more people' : 'Invite people'}
          onPress={() => router.push('/friends')}
        />
        <Button label="See where you rank on Everyone" variant="soft" icon={Trophy} onPress={onSeeEveryone} />
      </View>
    );
  }
  const podium = rows.slice(0, 3);
  const rest = rows.slice(3);
  const meInList = rows.some((r) => r.isMe);
  // Blocks stand on the list card; with three players or fewer they get their own base.
  const hasList = rest.length > 0 || !meInList;
  const trackMine = (e: { nativeEvent: { layout: { y: number } } }) => {
    onMeasure(slot, { rowY: e.nativeEvent.layout.y });
  };
  return (
    <>
      <View style={styles.podium} accessibilityRole="list" onLayout={(e) => {
        onMeasure(slot, { podiumY: e.nativeEvent.layout.y, podiumH: e.nativeEvent.layout.height });
      }}>
        {PLACES.map((place) => {
          const r = podium[place.index];
          return r ? (
            <PodiumSpot
              key={r.id}
              row={r}
              place={place}
              base={!hasList}
              onPress={() => onOpen(r)}
              onLongPress={onLongPress(r)}
            />
          ) : (
            <View key={place.index} style={styles.spot} />
          );
        })}
      </View>

      {hasList ? (
        <View
          style={styles.list}
          accessibilityRole="list"
          onLayout={(e) => onMeasure(slot, { listY: e.nativeEvent.layout.y })}
        >
          {rest.map((r, i) => (
            <View key={r.id} onLayout={r.isMe ? trackMine : undefined}>
              {i > 0 ? <Divider inset={space.lg} /> : null}
              <BoardRow row={r} note={r.isMe ? note : null} onPress={() => onOpen(r)} onLongPress={onLongPress(r)} />
            </View>
          ))}
          {/* Outside the top 100: a gap, then the user's own row at their real rank. */}
          {!meInList ? (
            <Fragment key="mine">
              <Text style={styles.gap} accessibilityElementsHidden importantForAccessibility="no">···</Text>
              <View onLayout={trackMine}>
                <BoardRow row={mine} note={note} onPress={() => onOpen(mine)} />
              </View>
            </Fragment>
          ) : null}
        </View>
      ) : null}

      {board === 'friends' ? (
        <Press
          onPress={() => router.push('/friends')}
          accessibilityLabel="Find your friends"
          scaleTo={0.98}
          style={styles.search}
        >
          <Search size={20} color={colors.textMuted} strokeWidth={2.25} />
          <Text style={styles.searchText}>Find your friends</Text>
        </Press>
      ) : (
        <Text style={[type.bodySmall, styles.footnote]}>
          Everyone on the app. Strangers only see your username, title, badges and points.
        </Text>
      )}
    </>
  );
});

/** Top three stand on blocks: avatar (crowned at #1), name, then the block with rank and points. */
function PodiumSpot({
  row,
  place,
  base,
  onPress,
  onLongPress,
}: {
  row: RowData;
  place: (typeof PLACES)[number];
  base: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const first = place.index === 0;
  const fire = row.streak >= STREAK_FIRE;
  return (
    <Press
      onPress={onPress}
      onLongPress={onLongPress}
      scaleTo={0.97}
      style={styles.spot}
      accessibilityLabel={[
        `Rank ${row.rank}, ${row.isMe ? 'you' : row.label}, ${row.points} points`,
        row.streak >= STREAK_SHOW ? `${row.streak}-day streak` : null,
      ].filter(Boolean).join(', ')}
      accessibilityHint={onLongPress ? 'Long press to report or block' : undefined}
    >
      {first ? (
        <View style={styles.crown}>
          <Crown size={34} color={colors.text} fill={colors.fireMustard} strokeWidth={2} />
        </View>
      ) : null}
      {/* A fire ring wins over the place ring; the leader's flames move. */}
      {fire ? (
        <StreakAvatar name={row.avatarName} tone={row.tone} size={place.avatar} streak={row.streak} animate={first} photo={row.photo} />
      ) : (
        <View style={[styles.ring, { borderColor: place.ring, borderRadius: place.avatar }]}>
          <Avatar name={row.avatarName} tone={row.tone} size={place.avatar} photo={row.photo} />
        </View>
      )}
      <Text style={styles.spotName} numberOfLines={1}>{row.label}</Text>
      <View style={[styles.block, { height: place.height, backgroundColor: place.fill }, base && styles.blockBase]}>
        <Text style={[styles.place, first && styles.placeFirst]}>{row.rank}</Text>
        <Text style={styles.blockPts}>{commas(row.points)} pts</Text>
        {row.streak >= STREAK_SHOW && place.height >= 100 ? (
          <View style={styles.blockStreak}>
            <Flame size={12} color={colors.text} fill={colors.fireMustard} strokeWidth={2.25} />
            <Text style={styles.blockStreakText}>{row.streak} day streak</Text>
          </View>
        ) : null}
      </View>
    </Press>
  );
}

function BoardRow({
  row,
  note,
  onPress,
  onLongPress,
}: {
  row: RowData;
  note: string | null;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const { rank, label, points, isMe } = row;
  return (
    <Press
      onPress={onPress}
      onLongPress={onLongPress}
      scaleTo={0.98}
      style={[styles.row, isMe && styles.rowMe]}
      accessibilityLabel={[
        `Rank ${commas(rank)}, ${isMe ? 'you' : label}, ${points} points`,
        moveSpoken(row.move),
        row.streak >= STREAK_SHOW ? `${row.streak}-day streak` : null,
        note,
      ].filter(Boolean).join(', ')}
      accessibilityHint={onLongPress ? 'Long press to report or block' : undefined}
    >
      <Text style={styles.rank}>{commas(rank)}</Text>
      <StreakAvatar name={row.avatarName} tone={row.tone} size={36} streak={row.streak} photo={row.photo} />
      <View style={styles.rowBody}>
        <View style={styles.nameLine}>
          <Text style={styles.rowName} numberOfLines={1}>{label}</Text>
          <StreakBadge days={row.streak} />
        </View>
        {note ? <Text style={styles.note} numberOfLines={1}>{note}</Text> : null}
      </View>
      <Move n={row.move} />
      <Text style={styles.points}>{commas(points)}</Text>
    </Press>
  );
}

/** Rank change since yesterday: green up, red down, a dash when it held. */
function Move({ n }: { n: number }) {
  const up = n > 0;
  return (
    <Text
      style={[styles.move, { color: n === 0 ? colors.textMuted : up ? colors.moveUp : colors.primary }]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {n === 0 ? '–' : `${up ? '▲' : '▼'}${Math.abs(n)}`}
    </Text>
  );
}

const moveSpoken = (n: number) => (n === 0 ? null : `${n > 0 ? 'up' : 'down'} ${Math.abs(n)} since yesterday`);

/** The user's own rank, floating over the tab bar when their row is off screen. */
function MyCard({
  row,
  note,
  spoken,
  progress,
  onPress,
  style,
}: {
  row: RowData;
  note: string;
  spoken: string;
  progress: number;
  onPress: () => void;
  style: { bottom: number };
}) {
  return (
    <Press
      onPress={onPress}
      scaleTo={0.98}
      style={[styles.pinned, style]}
      accessibilityLabel={`Your rank, ${commas(row.rank)}, ${row.points} points. ${spoken}`}
    >
      <View style={styles.pinnedTop}>
        <StreakAvatar name={row.avatarName} tone={row.tone} size={44} streak={row.streak} photo={row.photo} />
        <View style={styles.rowBody}>
          <Text style={styles.pinnedRank} numberOfLines={1}>#{commas(row.rank)} · You</Text>
          <Text style={styles.note} numberOfLines={1}>{note}</Text>
        </View>
        <Text style={styles.pinnedPoints}>{commas(row.points)}</Text>
      </View>
      {/* Progress toward the player one rank up; a sliver shows even at zero. */}
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(4, Math.min(100, progress * 100))}%` }]} />
      </View>
    </Press>
  );
}

/** All a stranger gets: avatar, username, title, rank, points and badges. No profile behind it. */
type CardSheetHandle = { open: (card: PublicCard) => void };
const PublicCardSheet = memo(function PublicCardSheet({ ref, onReport }: { ref: Ref<CardSheetHandle>; onReport: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  // Keep the last card while the sheet animates out.
  const [shown, setShown] = useState<PublicCard | null>(null);
  useImperativeHandle(ref, () => ({ open: (card) => { setShown(card); setOpen(true); } }), []);
  const close = useCallback(() => setOpen(false), []);
  // Report or block opens only after this sheet is gone: two modals at once freeze iOS.
  const reportNext = useRef<string | null>(null);
  const hidden = useCallback(() => {
    const id = reportNext.current;
    reportNext.current = null;
    if (id) onReport(id);
  }, [onReport]);
  return (
    <Sheet visible={open} onClose={close} onHidden={hidden}>
      {shown ? (
        <View style={styles.cardSheet}>
          <StreakAvatar name={shown.username} tone={shown.avatarTone} size={88} streak={shown.streak} animate />
          <Text style={type.display}>@{shown.username}</Text>
          <StreakBadge days={shown.streak} size="large" />
          {shown.title ? (
            <View style={styles.titleChip}>
              <Text style={styles.titleChipText}>{shown.title}</Text>
            </View>
          ) : null}
          <Text style={[type.bodyStrong, styles.cardStats]}>
            #{commas(shown.rank)} · {commas(shown.points)} pts
          </Text>
          <View style={styles.cardBadges}>
            <PlayerBadges id={shown.id} label={false} />
          </View>
          <Reactions key={shown.id} target={shown.id} username={shown.username} />
          <Button label="Report or block" variant="soft" onPress={() => { reportNext.current = shown.id; close(); }} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : null}
    </Sheet>
  );
});

/** Preset lines for strangers: the only way to reach someone on Everyone. One per player a day. */
function Reactions({ target, username }: { target: string; username: string }) {
  const { react } = useGameplayStore();
  const [busy, setBusy] = useState<ReactionId | null>(null);
  const [sent, setSent] = useState<ReactionId | null>(null);
  const send = async (id: ReactionId) => {
    if (busy || sent) return;
    setBusy(id);
    const ok = await react(target, id);
    setBusy(null);
    if (ok) {
      haptic.success();
      setSent(id);
    }
  };
  return (
    <View style={styles.reactions}>
      <View style={styles.reactionChips} accessibilityRole="radiogroup" accessibilityLabel={`Send @${username} a reaction`}>
        {REACTIONS.map((r) => {
          const on = sent === r.id;
          const off = (!!sent && !on) || (!!busy && busy !== r.id);
          return (
            <Press
              key={r.id}
              onPress={() => send(r.id)}
              disabled={!!sent || !!busy}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: !!sent || !!busy, busy: busy === r.id }}
              accessibilityLabel={on ? `Sent: ${r.line}` : `Send “${r.line}”`}
              style={[styles.reaction, on && styles.reactionOn, off && styles.reactionOff]}
            >
              {on ? <Check size={14} color={colors.surface} strokeWidth={3} /> : null}
              <Text style={[type.chip, { fontSize: 13 }, on && { color: colors.surface }]}>{r.line}</Text>
            </Press>
          );
        })}
      </View>
      <Text style={[type.bodySmall, styles.reactionNote]}>
        {sent ? 'Sent. It’s in their notifications.' : `Send @${username} a reaction. One a day.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reactions: { alignSelf: 'stretch', gap: space.sm, marginTop: space.xs },
  reactionChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    ...outline,
  },
  reactionOn: { backgroundColor: colors.text },
  reactionOff: { opacity: 0.4 },
  reactionNote: { textAlign: 'center' },
  // Hidden but kept mounted, so it doesn't rebuild when shown again.
  offstage: { display: 'none' },
  switch: { marginBottom: space.lg },
  chips: { flexDirection: 'row', gap: space.sm, marginBottom: space.lg },
  chip: {
    minHeight: 40,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    justifyContent: 'center',
    backgroundColor: colors.surfaceSoft,
  },
  chipOn: { backgroundColor: colors.text },

  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs },
  spot: { flex: 1, alignItems: 'center' },
  crown: { marginBottom: -6, zIndex: 1 },
  ring: { borderWidth: 4, padding: 0 },
  spotName: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.text,
    marginTop: space.xs + 2,
    marginBottom: space.xs + 2,
    maxWidth: '100%',
  },
  block: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: colors.text,
    borderTopLeftRadius: radius.cardSm,
    borderTopRightRadius: radius.cardSm,
  },
  blockBase: { borderBottomWidth: 2 },
  place: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 44, letterSpacing: -2, color: colors.text },
  placeFirst: { fontSize: 56, lineHeight: 58 },
  blockPts: { fontFamily: fonts.heading, fontSize: 13, lineHeight: 16, color: colors.text, fontVariant: ['tabular-nums'] },
  blockStreak: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  blockStreakText: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, color: colors.text },

  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.cardSm,
    // Tighter top corners so the outer blocks sit flush on the edge.
    borderTopLeftRadius: space.sm,
    borderTopRightRadius: space.sm,
    ...outline,
    overflow: 'hidden',
  },
  gap: { ...type.bodySmall, textAlign: 'center', letterSpacing: 4, paddingVertical: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: ROW_H,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  rowMe: { backgroundColor: colors.surfaceSoft },
  rank: { width: 32, fontFamily: fonts.heading, fontSize: 16, color: colors.text, fontVariant: ['tabular-nums'] },
  rowBody: { flex: 1, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowName: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.text },
  note: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  move: { minWidth: 30, textAlign: 'right', fontFamily: fonts.medium, fontSize: 12, fontVariant: ['tabular-nums'] },
  points: { minWidth: 44, textAlign: 'right', fontFamily: fonts.heading, fontSize: 16, color: colors.text, fontVariant: ['tabular-nums'] },

  footnote: { textAlign: 'center', marginTop: space.lg, marginHorizontal: space.lg },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    minHeight: 52,
    marginTop: space.lg,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: STICKER.border,
    borderColor: colors.text,
    backgroundColor: colors.bg,
  },
  searchText: { fontFamily: fonts.regular, fontSize: 15, color: colors.textMuted },

  pinned: {
    position: 'absolute',
    left: space.screen,
    right: space.screen,
    height: PIN_H,
    gap: space.md - 2,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.card,
    backgroundColor: colors.surfaceSoft,
    ...outline,
  },
  pinnedTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pinnedRank: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.text },
  pinnedPoints: { fontFamily: fonts.heading, fontSize: 18, color: colors.text, fontVariant: ['tabular-nums'] },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.text, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.primary },

  cardSheet: { alignItems: 'center', gap: space.md, paddingBottom: space.sm },
  cardStats: { fontVariant: ['tabular-nums'] },
  cardBadges: { alignSelf: 'stretch' },
  titleChip: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs + 2, backgroundColor: colors.highlight, ...outline },
  titleChipText: { ...type.chip },
});
