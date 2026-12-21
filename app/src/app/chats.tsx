import { router } from 'expo-router';
import { ChevronRight, MessageCircle } from '@/components/icons';
import { Fragment } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StackScreen } from '@/components/StackScreen';
import { Avatar, Card, Divider, EmptyState, Press, SectionLabel } from '@/components/ui';
import { useChatList } from '@/data/chat';
import { useGameplayStore } from '@/data/store';
import type { Profile } from '@/data/types';
import { ago } from '@/lib/format';
import { colors, fonts, space, type } from '@/theme/tokens';

const open = (id: string) => router.push({ pathname: '/chat/[id]', params: { id } });

export default function Chats() {
  const store = useGameplayStore();
  const list = useChatList();

  if (!store.friends.length) {
    return (
      <StackScreen title="Chats">
        <EmptyState
          icon={MessageCircle}
          title="Nobody to talk to. Yet."
          note="Chat is just for friends. Add some and say hi."
          action="Add friends"
          onPress={() => router.push('/friends')}
        />
      </StackScreen>
    );
  }
  if (!list) {
    return (
      <StackScreen title="Chats">
        <ActivityIndicator color={colors.text} style={{ marginTop: space.xxl }} />
      </StackScreen>
    );
  }

  const byId = new Map(store.friends.map((f) => [f.id, f]));
  const talks = list.filter((c) => byId.has(c.friendId));
  const talked = new Set(talks.map((c) => c.friendId));
  const rest = store.friends.filter((f) => !talked.has(f.id));

  return (
    <StackScreen title="Chats">
      {talks.length ? (
        <Card>
          {talks.map((c, i) => {
            const friend = byId.get(c.friendId)!;
            const unread = c.unread > 0;
            const preview = `${c.fromMe ? 'You: ' : ''}${c.body.replace(/\s+/g, ' ')}`;
            return (
              <Fragment key={c.friendId}>
                {i > 0 ? <Divider inset={72} /> : null}
                <Press
                  onPress={() => open(c.friendId)}
                  scaleTo={0.99}
                  style={styles.row}
                  accessibilityLabel={`${friend.firstName}. ${unread ? `${c.unread} unread. ` : ''}${preview}`}
                >
                  <Avatar name={friend.firstName} tone={friend.avatarTone} size={44} photo={friend.photo} />
                  <View style={styles.text}>
                    <Text style={type.bodyStrong} numberOfLines={1}>{friend.firstName}</Text>
                    <Text style={[type.bodySmall, unread && styles.unreadText]} numberOfLines={1}>{preview}</Text>
                  </View>
                  <View style={styles.meta}>
                    <Text style={styles.when}>{ago(c.at)}</Text>
                    {unread ? <View style={styles.dot} /> : null}
                  </View>
                </Press>
              </Fragment>
            );
          })}
        </Card>
      ) : null}

      {rest.length ? (
        <>
          <SectionLabel style={talks.length ? undefined : { marginTop: 0 }}>Start a chat</SectionLabel>
          <Card>
            {rest.map((f, i) => (
              <FriendRow key={f.id} friend={f} first={i === 0} />
            ))}
          </Card>
        </>
      ) : null}

      <Text style={styles.footnote}>Only friends can message you. Messages disappear after 30 days.</Text>
    </StackScreen>
  );
}

function FriendRow({ friend, first }: { friend: Profile; first: boolean }) {
  return (
    <>
      {first ? null : <Divider inset={72} />}
      <Press
        onPress={() => open(friend.id)}
        scaleTo={0.99}
        style={styles.row}
        accessibilityLabel={`Message ${friend.firstName}`}
      >
        <Avatar name={friend.firstName} tone={friend.avatarTone} size={44} photo={friend.photo} />
        <Text style={[type.bodyStrong, styles.text]} numberOfLines={1}>{friend.firstName}</Text>
        <ChevronRight size={20} color={colors.textMuted} strokeWidth={2} />
      </Press>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md + 4,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 68,
    backgroundColor: colors.surface,
  },
  text: { flex: 1, minWidth: 0 },
  unreadText: { fontFamily: fonts.medium, color: colors.text },
  meta: { alignItems: 'flex-end', gap: space.xs + 2, alignSelf: 'stretch', justifyContent: 'center' },
  when: { ...type.label, fontSize: 12, fontVariant: ['tabular-nums'] },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  footnote: { ...type.bodySmall, textAlign: 'center', marginTop: space.xl },
});
