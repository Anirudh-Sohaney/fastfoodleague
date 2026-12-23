import { router, useFocusEffect } from 'expo-router';
import { memo, useCallback, useRef, useState } from 'react';
import {
  Animated as RNAnimated,
  BackHandler,
  Easing as RNEasing,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlockFace, BlockMap } from '@/components/BlockMap';
import { Bell, ChevronLeft, ChevronRight, List, MessageCircle, Moon, Sun, Trophy, UserPlus } from '@/components/icons';
import { ReportBlockSheet } from '@/components/ReportBlockSheet';
import { useTabClearance } from '@/components/Screen';
import { useLoggedChain } from '@/components/PointsReveal';
import { BlockTitle } from '@/components/TabTitles';
import { Button, EmptyState, IconButton, Press } from '@/components/ui';
import { useChatList } from '@/data/chat';
import { POWER_DAY } from '@/data/rules';
import { useGameplayStore, useStore } from '@/data/store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { FeedPost } from '@/data/types';
import { dayLabel, time } from '@/lib/format';
import { chainKey, chainName } from '@/lib/chains';
import { haptic } from '@/lib/haptics';
import { blockColors, colors, fonts, outline, radius, space, type } from '@/theme/tokens';

const postKey = (post: FeedPost) => post.id;

export default function Feed() {
  const store = useGameplayStore();
  const insets = useSafeAreaInsets();
  const clearance = useTabClearance();
  const { width, height } = useWindowDimensions();
  const mapWidth = Math.min(width, 520);
  const compact = width < 390;
  const [night, setNight] = useState(false);
  // Drives the map's day/night crossfade natively; flipping it never re-renders the map.
  const nightness = useRef(new RNAnimated.Value(0)).current;
  const reducedMotion = useReducedMotion();
  const toggleNight = () => {
    const next = !night;
    setNight(next);
    RNAnimated.timing(nightness, {
      toValue: next ? 1 : 0,
      duration: reducedMotion ? 0 : 260,
      easing: RNEasing.inOut(RNEasing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };
  const [all, setAll] = useState(false);
  const [selection, setSelection] = useState<string>();
  // Tapping open ground on the map closes the visits popup until a shop is tapped again.
  const [dismissed, setDismissed] = useState(false);
  const select = useCallback((chain: string) => {
    setSelection(chain);
    setDismissed(false);
  }, []);
  const loggedChain = useLoggedChain();
  useFocusEffect(useCallback(() => {
    if (!loggedChain) return;
    setAll(false);
    select(chainName(loggedChain));
  }, [loggedChain, select]));
  const dismiss = useCallback(() => setDismissed(true), []);
  const [menu, setMenu] = useState<{ userId: string; postId: string } | null>(null);
  const noFriends = store.friends.length === 0;
  const { stops, feed: posts } = store;
  const latest = posts.find((post) => post.kind === 'logged');
  const selected = Math.max(
    0,
    stops.findIndex((stop) =>
      selection ? stop.chain === selection : latest !== undefined && chainKey(stop.chain) === chainKey(latest.chain),
    ),
  );
  // UI floats over the full-screen map. The camera centers shops between the toolbar and the card.
  const toolbarBottom = insets.top + 64;
  const cardMax = Math.min(320, height * 0.36);
  const current = dismissed ? undefined : stops[selected];
  const activity = all || !current;
  // Popup closed on the map: hide the card until a shop is tapped again.
  const hidden = dismissed && !all && stops.length > 0;
  const step = (delta: number) => select(stops[(selected + delta + stops.length) % stops.length].chain);

  useFocusEffect(
    useCallback(() => {
      if (!all) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        setAll(false);
        return true;
      });
      return () => back.remove();
    }, [all]),
  );

  const openPostMenu = useCallback((post: FeedPost) => {
    const author = post.kind === 'rivalry_result' ? post.winnerId : post.userId;
    if (author === store.me.id && post.kind !== 'rivalry_result') return;
    haptic.warn();
    setMenu({
      userId: author === store.me.id && post.kind === 'rivalry_result' ? post.loserId : author,
      postId: post.id,
    });
  }, [store.me.id]);

  const backgroundColor = night ? blockColors.night : blockColors.day;
  const rows = hidden ? [] : activity ? posts : current.visits;
  const list = (
    <FlatList<FeedPost>
      key={all ? 'activity' : (current?.chain ?? 'block')}
      style={[{ width: mapWidth }, all ? styles.fill : styles.cardList]}
      contentContainerStyle={all ? { paddingBottom: clearance + space.lg } : undefined}
      stickyHeaderIndices={all ? undefined : [0]}
      data={rows}
      keyExtractor={postKey}
      showsVerticalScrollIndicator={false}
      renderItem={({ item, index }) => (
        <PostRow post={item} activity={activity} last={index === rows.length - 1} onLongPress={openPostMenu} />
      )}
      ListHeaderComponent={
        <>
          {!hidden && (rows.length > 0 || current) && (
            <View style={[styles.panel, styles.panelTop]}>
              <View style={styles.body} accessibilityLiveRegion="polite">
                <Text style={type.label}>
                  {activity
                    ? 'LAST 7 DAYS'
                    : rows.length
                      ? `${rows.length} ${rows.length === 1 ? 'VISIT' : 'VISITS'} · 7D`
                      : 'LAST 7 DAYS'}
                  {!activity && stops.length > 1 ? ` · ${selected + 1}/${stops.length}` : ''}
                </Text>
                <Text style={type.title}>{activity ? 'All activity' : current.chain}</Text>
              </View>
              {!activity && stops.length > 1 && (
                <>
                  <Press style={styles.round} accessibilityLabel="Previous restaurant" onPress={() => step(-1)}>
                    <ChevronLeft size={22} color={colors.text} />
                  </Press>
                  <Press style={styles.round} accessibilityLabel="Next restaurant" onPress={() => step(1)}>
                    <ChevronRight size={22} color={colors.text} />
                  </Press>
                </>
              )}
            </View>
          )}
        </>
      }
      ListEmptyComponent={
        hidden ? undefined : stops.length > 0 ? (
          <View style={[styles.panel, styles.panelBottom]}>
            <Text style={styles.quiet}>
              {all ? 'No activity in the last seven days.' : 'No visits in the last seven days.'}
            </Text>
          </View>
        ) : (
          <View style={styles.empty}>
            {noFriends ? (
              <>
                <EmptyState
                  icon={UserPlus}
                  title="Nobody’s eaten. Suspicious."
                  action="Invite friends"
                  onPress={() => router.push('/friends')}
                />
                <Button
                  label="See who’s on the app"
                  variant="soft"
                  icon={Trophy}
                  onPress={() => router.navigate('/board')}
                />
              </>
            ) : (
              <EmptyState icon={UserPlus} title="The block is quiet" note="Your friends’ visits will show up here." />
            )}
          </View>
        )
      }
    />
  );
  return (
    <View style={[styles.root, { backgroundColor, paddingTop: insets.top }]}>
      {!all && (
        <View style={StyleSheet.absoluteFill}>
          <BlockMap
            width={width}
            height={height}
            nightness={nightness}
            stops={stops}
            selected={dismissed ? -1 : selected}
            focus={selected}
            onSelect={select}
            onDismiss={dismiss}
            coverTop={toolbarBottom}
            coverBottom={clearance + cardMax / 2}
          />
        </View>
      )}
      <View style={[styles.toolbar, { width: mapWidth }, compact && styles.compactToolbar]}>
        {all ? (
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.title, compact && styles.compactTitle, night && styles.light]}
          >
            Activity
          </Text>
        ) : (
          <BlockTitle night={night} />
        )}
        <Press
          style={styles.round}
          accessibilityLabel={night ? 'Switch to day' : 'Switch to night'}
          onPress={toggleNight}
        >
          {night ? <Sun size={21} color={colors.text} /> : <Moon size={21} color={colors.text} />}
        </Press>
        {(stops.length > 0 || all) && (
          <Press
            style={!all && width < 440 ? styles.round : styles.toggle}
            accessibilityLabel={all ? 'Back to map' : 'All activity'}
            onPress={() => setAll(!all)}
          >
            {!all && width < 440 ? (
              <List size={22} color={colors.text} />
            ) : (
              <Text style={styles.toggleText}>{all ? (width < 355 ? 'Map' : 'Back to map') : 'All activity'}</Text>
            )}
          </Press>
        )}
        <ChatsButton />
        <NotificationsButton />
      </View>
      {!all && <View style={styles.spacer} pointerEvents="none" />}
      {/* On the map the card slides down when closed, and back up when a shop is tapped. */}
      {all ? (
        list
      ) : (
        !hidden && (
          <Animated.View
            entering={FadeInDown.duration(220)}
            exiting={SlideOutDown.duration(260)}
            style={[styles.card, { width: mapWidth, bottom: clearance + space.sm, maxHeight: cardMax }]}
          >
            {list}
          </Animated.View>
        )
      )}
      <ReportBlockSheet userId={menu?.userId ?? null} postId={menu?.postId} onClose={() => setMenu(null)} />
    </View>
  );
}

function ChatsButton() {
  const chats = useChatList();
  return (
    <IconButton
      size={42}
      fill={colors.surface}
      icon={MessageCircle}
      label={chats?.some((c) => c.unread > 0) ? 'Chats, unread messages' : 'Chats'}
      onPress={() => router.push('/chats')}
      badge={chats?.some((c) => c.unread > 0)}
    />
  );
}

function NotificationsButton() {
  const { notifications } = useStore();
  return (
    <IconButton
      size={42}
      fill={colors.surface}
      icon={Bell}
      label="Notifications"
      onPress={() => router.push('/notifications')}
      badge={notifications.some((n) => !n.read)}
    />
  );
}

const PostRow = memo(function PostRow({
  post,
  activity,
  last,
  onLongPress,
}: {
  post: FeedPost;
  activity: boolean;
  last: boolean;
  onLongPress: (post: FeedPost) => void;
}) {
  const store = useGameplayStore();
  const id = post.kind === 'rivalry_result' ? post.winnerId : post.userId;
  const author = store.profile(id);
  if (!author) return null;
  const name = id === store.me.id ? 'You' : store.nameOf(author);
  let headline = name;
  let detail: string | undefined;
  if (post.kind === 'logged' && activity) headline += ' · ' + chainName(post.chain);
  if (post.kind === 'badge') {
    headline += ' earned ' + post.badgeName;
    detail = 'For ' + post.reason;
  }
  if (post.kind === 'rivalry_result') {
    const opponent = store.profile(post.loserId);
    const other = post.loserId === store.me.id ? 'you' : opponent ? store.nameOf(opponent) : 'their rival';
    headline += ` ${post.tie ? 'tied' : 'beat'} ${other} ${post.winnerPoints}–${post.loserPoints}`;
    detail = post.tie ? 'Dead heat' : post.forfeitedBy ? 'Forfeit' : `${POWER_DAY.win}× Power Day`;
  }
  return (
    <View style={[styles.panel, last && styles.panelBottom]}>
      <Press
        onPress={() => store.friends.some(p => p.id===id) && router.push({ pathname: '/friend/[id]', params: { id } })}
        onLongPress={() => onLongPress(post)}
        delayLongPress={350}
        haptics={false}
        style={styles.row}
      >
        <BlockFace id={id} size={40} />
        <View style={styles.body}>
          <Text style={styles.name}>{headline}</Text>
          {detail && <Text style={type.bodySmall}>{detail}</Text>}
          <Text style={type.label}>
            {dayLabel(post.createdAt)} · {time(post.createdAt)}
          </Text>
        </View>
        {post.kind === 'logged' && (
          <Text style={styles.points}>
            +{post.points}
            <Text style={styles.unit}> pts</Text>
          </Text>
        )}
      </Press>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center' },
  spacer: { flex: 1 },
  fill: { flex: 1 },
  card: { position: 'absolute' },
  cardList: { flexGrow: 0 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.md,
    gap: space.sm,
    paddingVertical: space.xs,
    minHeight: 64,
  },
  compactToolbar: { paddingHorizontal: space.sm, gap: space.xs },
  compactTitle: { fontSize: 21, letterSpacing: -1 },
  title: { ...type.display, flex: 1, letterSpacing: -1.6 },
  light: { color: colors.surface },
  toggle: {
    ...outline,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: space.sm,
    minHeight: 44,
    justifyContent: 'center',
  },
  toggleText: { ...type.chip, fontSize: 12 },
  round: {
    ...outline,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    height: 44,
    width: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  panel: {
    marginHorizontal: space.md,
    paddingHorizontal: space.lg,
    backgroundColor: colors.surface,
    borderColor: colors.text,
    borderLeftWidth: 2,
    borderRightWidth: 2,
  },
  panelTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderTopWidth: 2,
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    paddingVertical: space.md,
  },
  panelBottom: { borderBottomWidth: 3, borderBottomLeftRadius: radius.hero, borderBottomRightRadius: radius.hero },
  quiet: { ...type.bodySmall, paddingBottom: space.lg },
  empty: { marginTop: space.xs, marginHorizontal: space.md, gap: space.md },
  row: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'center',
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  body: { flex: 1, gap: space.xs },
  name: { ...type.bodyStrong, fontFamily: fonts.heading },
  points: { ...type.title, color: colors.leaderText },
  unit: { fontSize: 12 },
});
