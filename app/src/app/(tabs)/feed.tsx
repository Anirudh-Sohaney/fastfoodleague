import { router } from 'expo-router';
import { Bell, Trophy, UserPlus } from 'lucide-react-native';
import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View, type ListRenderItem } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReportBlockSheet } from '@/components/ReportBlockSheet';
import { useTabClearance } from '@/components/Screen';
import { FeedTitle } from '@/components/TabTitles';
import { Avatar, Button, EmptyState, IconButton, PointsChip, Press, SplitBar } from '@/components/ui';
import { POWER_DAY } from '@/data/rules';
import { ME_ID, useGameplayStore, useStore } from '@/data/store';
import type { FeedPost, Profile } from '@/data/types';
import { ago, daysLeft, time } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';

const postKey = (post: FeedPost) => post.id;
const CARD_RADIUS = 32;
const TILE = 104;

function PostGap() {
  return <View style={{ height: space.md }} />;
}

export default function Feed() {
  const store = useGameplayStore();
  const insets = useSafeAreaInsets();
  const clearance = useTabClearance();
  const [menu, setMenu] = useState<{ userId: string; postId: string } | null>(null);
  const noFriends = store.friends.length === 0;
  const posts = useMemo(() => (noFriends ? [] : store.feed), [noFriends, store.feed]);

  const openPostMenu = useCallback((post: FeedPost) => {
    const author = post.kind === 'rivalry_result' ? post.winnerId : post.userId;
    if (author === ME_ID && post.kind !== 'rivalry_result') return;
    haptic.warn();
    setMenu({
      userId: author === ME_ID && post.kind === 'rivalry_result' ? post.loserId : author,
      postId: post.id,
    });
  }, []);

  const renderPost = useCallback<ListRenderItem<FeedPost>>(
    ({ item }) => <PostCard post={item} onLongPress={openPostMenu} />,
    [openPostMenu],
  );

  const rivalry = store.rivalries.find(
    (r) => r.status === 'active' && (r.challengerId === ME_ID || r.opponentId === ME_ID),
  );

  return (
    <View style={styles.root}>
      <FlatList<FeedPost>
        style={styles.root}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space.lg, paddingBottom: clearance + space.xxl },
        ]}
        data={posts}
        keyExtractor={postKey}
        renderItem={renderPost}
        ItemSeparatorComponent={PostGap}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <FeedTitle right={<NotificationsButton />} />
            {rivalry ? <RivalryStrip rivalryId={rivalry.id} /> : null}
            <View style={{ height: space.md }} />
          </>
        }
        ListEmptyComponent={
          noFriends ? (
            <View style={{ gap: space.md }}>
              <EmptyState
                icon={UserPlus}
                title="Nobody’s eaten. Suspicious."
                action="Invite friends"
                onPress={() => router.push('/friends')}
              />
              {/* Strangers never show up in the feed; they're on the Everyone board. */}
              <Button
                label="See who’s on the app"
                variant="soft"
                icon={Trophy}
                onPress={() => router.navigate('/board')}
              />
            </View>
          ) : undefined
        }
      />

      <ReportBlockSheet userId={menu?.userId ?? null} postId={menu?.postId} onClose={() => setMenu(null)} />
    </View>
  );
}

function NotificationsButton() {
  const { notifications } = useStore();
  return <IconButton icon={Bell} label="Notifications" onPress={() => router.push('/notifications')} badge={notifications.some((n) => !n.read)} />;
}

function RivalryStrip({ rivalryId }: { rivalryId: string }) {
  const store = useGameplayStore();
  const r = store.rivalries.find((x) => x.id === rivalryId)!;
  const iAmChallenger = r.challengerId === ME_ID;
  const them = store.profile(iAmChallenger ? r.opponentId : r.challengerId)!;
  const mine = iAmChallenger ? r.challengerPoints : r.opponentPoints;
  const theirs = iAmChallenger ? r.opponentPoints : r.challengerPoints;
  const name = store.nameOf(them);

  return (
    <Press
      onPress={() => router.navigate('/rivals')}
      accessibilityLabel={`You ${mine}, ${name} ${theirs}, ${daysLeft(r.endsAt)}. Open rivals.`}
      style={styles.strip}
    >
      <View style={styles.stripTop}>
        <Text style={styles.stripTitle}>
          You {mine} · {name} {theirs}
        </Text>
        <Text style={styles.stripMeta}>{daysLeft(r.endsAt)}</Text>
      </View>
      <SplitBar left={mine} right={theirs} track={colors.surface} />
    </Press>
  );
}

/**
 * One post per card: who on top, what happened as the headline, when underneath,
 * and a big squircle avatar on the right. Long-press opens Report / Block.
 */
const PostCard = memo(function PostCard({
  post,
  onLongPress,
}: {
  post: FeedPost;
  onLongPress: (post: FeedPost) => void;
}) {
  const store = useGameplayStore();
  const authorId = post.kind === 'rivalry_result' ? post.winnerId : post.userId;
  const author = store.profile(authorId);
  if (!author) return null;
  const name = authorId === ME_ID ? 'You' : author.firstName;
  const open = () => authorId !== ME_ID && router.push({ pathname: '/friend/[id]', params: { id: authorId } });

  let who: string;
  let headline: string;
  let detail: string | null = null;
  let loser: Profile | undefined;
  if (post.kind === 'logged') {
    who = `${name} hit`;
    headline = post.chain.replace(/-/g, '\u2011');
  } else if (post.kind === 'badge') {
    who = `${name} earned`;
    headline = post.badgeName;
    detail = `For ${post.reason}`;
  } else {
    loser = store.profile(post.loserId);
    const loserName = post.loserId === ME_ID ? 'you' : (loser?.firstName ?? 'someone');
    who = `${name} won a rivalry`;
    headline = `Beat ${loserName} ${post.winnerPoints}\u2013${post.loserPoints}`;
    detail = `${authorId === ME_ID ? 'You get' : `${name} gets`} a ${POWER_DAY.win}x Power Day`;
  }

  return (
    <Press
      onPress={open}
      onLongPress={() => onLongPress(post)}
      delayLongPress={350}
      haptics={false}
      scaleTo={0.98}
      style={styles.card}
      accessibilityLabel={[who, headline, detail, ago(post.createdAt)].filter(Boolean).join('. ')}
    >
      <View style={styles.cardBody}>
        <Text style={styles.who} numberOfLines={1}>
          {who}
        </Text>
        <Text style={styles.headline} numberOfLines={3}>
          {headline}
        </Text>
        {detail ? (
          <Text style={styles.detail} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
        <View style={styles.meta}>
          <Text style={styles.metaText}>
            {ago(post.createdAt)} · {time(post.createdAt)}
          </Text>
          {post.kind === 'logged' ? <PointsChip points={post.points} /> : null}
        </View>
      </View>
      {post.kind === 'rivalry_result' && loser ? (
        <View style={styles.pair} accessibilityElementsHidden importantForAccessibility="no">
          <View style={styles.pairBack}>
            <Avatar name={loser.firstName} tone={loser.avatarTone} size={68} round={24} outlined />
          </View>
          <View style={styles.pairFront}>
            <Avatar name={author.firstName} tone={author.avatarTone} size={80} round={28} outlined />
          </View>
        </View>
      ) : (
        <Avatar name={author.firstName} tone={author.avatarTone} size={TILE} round={36} outlined />
      )}
    </Press>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space.screen },
  strip: {
    backgroundColor: colors.text,
    borderRadius: radius.hero,
    padding: space.xl,
    gap: space.md,
  },
  stripTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stripTitle: { ...type.bodyStrong, color: colors.surface, fontVariant: ['tabular-nums'] },
  stripMeta: { ...type.bodySmall, color: colors.receiptRule },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 160,
    paddingVertical: space.xxl,
    paddingLeft: space.xxl,
    paddingRight: space.xl,
    borderRadius: CARD_RADIUS,
    backgroundColor: colors.surface,
    ...outline,
  },
  cardBody: { flex: 1, gap: space.sm },
  who: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 18, color: colors.text },
  headline: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, letterSpacing: -0.5, color: colors.text },
  detail: { ...type.bodySmall, color: colors.textMuted },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  metaText: { ...type.bodySmall, fontVariant: ['tabular-nums'] },
  pair: { width: TILE, height: TILE },
  pairBack: { position: 'absolute', top: 0, left: 0 },
  pairFront: { position: 'absolute', right: 0, bottom: 0 },
});
