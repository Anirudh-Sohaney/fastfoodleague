import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUp, ChevronLeft, Ellipsis, LifeBuoy, X } from '@/components/icons';
import { memo, useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReportBlockSheet } from '@/components/ReportBlockSheet';
import { Avatar, Button, IconButton, Press } from '@/components/ui';
import { MESSAGE_MAX, useConversation, type Message } from '@/data/chat';
import { useGameplayStore } from '@/data/store';
import { dayLabel, time } from '@/lib/format';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';

// A time label goes above a message when this much time passed since the one before it.
const GAP_MS = 15 * 60 * 1000;
const COUNTER_FROM = 40;

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useGameplayStore();
  const insets = useSafeAreaInsets();
  const friend = store.friends.find((f) => f.id === id);
  const { messages, failed, send, retry } = useConversation(id);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [support, setSupport] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);

  const submit = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(text);
    setDraft('');
    setError(null);
    const result = await send(text);
    setSending(null);
    if (result.ok) {
      if (result.support) setSupport(true);
    } else {
      // Give the words back so nothing typed is lost.
      setDraft((d) => d || text);
      setError(result.message);
    }
  };

  const report = useCallback((m: Message) => setReporting(m.id), []);

  const left = MESSAGE_MAX - draft.length;
  const canSend = !!draft.trim() && !sending;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
        <IconButton
          icon={ChevronLeft}
          label="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))}
        />
        {friend ? (
          <Press
            onPress={() => router.push({ pathname: '/friend/[id]', params: { id: friend.id } })}
            scaleTo={0.98}
            style={styles.who}
            accessibilityLabel={`${friend.firstName}'s profile`}
          >
            <Avatar name={friend.firstName} tone={friend.avatarTone} size={36} photo={friend.photo} />
            <Text style={type.title} numberOfLines={1}>{friend.firstName}</Text>
          </Press>
        ) : (
          <View style={styles.who} />
        )}
        {friend ? (
          <IconButton icon={Ellipsis} label={`More options for ${friend.firstName}`} onPress={() => setMenu(true)} />
        ) : (
          <View style={{ width: 48 }} />
        )}
      </View>

      {!friend ? (
        <View style={styles.center}>
          <Text style={[type.bodySmall, styles.centerText]}>You’re not friends anymore, so this chat is closed.</Text>
        </View>
      ) : messages === null ? (
        <View style={styles.center}>
          {failed ? (
            <>
              <Text style={[type.bodySmall, styles.centerText]}>Couldn’t load this chat.</Text>
              <Button label="Try again" variant="soft" compact onPress={retry} />
            </>
          ) : (
            <ActivityIndicator color={colors.text} />
          )}
        </View>
      ) : (
        <FlatList
          inverted
          data={messages}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={[styles.list, !messages.length && !sending && styles.listEmpty]}
          ListHeaderComponent={sending ? <Bubble body={sending} mine pending /> : undefined}
          ListEmptyComponent={
            sending ? undefined : (
              <View style={styles.empty}>
                <Avatar name={friend.firstName} tone={friend.avatarTone} size={64} photo={friend.photo} />
                <Text style={type.title}>Say hi to {friend.firstName}.</Text>
                <Text style={[type.bodySmall, styles.centerText]}>
                  Only you two can see this chat. Messages disappear after 30 days.
                </Text>
              </View>
            )
          }
          renderItem={({ item, index }) => {
            const older = messages[index + 1];
            const newer = messages[index - 1];
            const mine = item.senderId !== id;
            const gap = !older || Date.parse(item.createdAt) - Date.parse(older.createdAt) > GAP_MS;
            return (
              <View style={!older || older.senderId !== item.senderId || gap ? styles.turn : styles.same}>
                {gap ? <Text style={styles.stamp}>{dayLabel(item.createdAt)} · {time(item.createdAt)}</Text> : null}
                <Bubble
                  body={item.body}
                  mine={mine}
                  // The tail sits on the last message of a run.
                  tail={!newer || newer.senderId !== item.senderId}
                  onLongPress={mine ? undefined : () => report(item)}
                />
              </View>
            );
          }}
        />
      )}

      {friend && support ? (
        <View style={styles.support} accessibilityRole="alert">
          <LifeBuoy size={20} color={colors.text} strokeWidth={2} />
          <Text style={[type.bodySmall, styles.supportText]}>
            Going through something? You can call or text 988 any time. It’s free and private.
          </Text>
          <IconButton icon={X} label="Dismiss" size={36} onPress={() => setSupport(false)} />
        </View>
      ) : null}

      {friend ? (
        <View style={[styles.composer, { paddingBottom: insets.bottom + space.sm }]}>
          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
          <View style={styles.inputRow}>
            <TextInput
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                if (error) setError(null);
              }}
              placeholder={`Message ${friend.firstName}`}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.primary}
              cursorColor={colors.primary}
              multiline
              maxLength={MESSAGE_MAX}
              style={styles.input}
              accessibilityLabel={`Message ${friend.firstName}`}
            />
            <Press
              onPress={submit}
              disabled={!canSend}
              accessibilityLabel="Send"
              accessibilityState={{ disabled: !canSend }}
              style={[styles.send, !canSend && styles.sendOff]}
            >
              <ArrowUp size={22} color={canSend ? colors.onPrimary : colors.textMuted} strokeWidth={2.5} />
            </Press>
          </View>
          {left <= COUNTER_FROM ? (
            <Text style={[styles.counter, left === 0 && { color: colors.leaderText }]}>{left} left</Text>
          ) : null}
        </View>
      ) : null}

      {friend ? (
        <>
          <ReportBlockSheet
            userId={menu ? friend.id : null}
            onClose={() => setMenu(false)}
            onBlocked={() => router.back()}
            onRemoved={() => router.back()}
          />
          <ReportBlockSheet
            userId={reporting ? friend.id : null}
            messageId={reporting ?? undefined}
            onClose={() => setReporting(null)}
            onBlocked={() => router.back()}
          />
        </>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const Bubble = memo(function Bubble({
  body,
  mine,
  tail = true,
  pending,
  onLongPress,
}: {
  body: string;
  mine: boolean;
  tail?: boolean;
  pending?: boolean;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={!onLongPress}
      accessibilityHint={onLongPress ? 'Long press to report' : undefined}
      accessibilityLabel={pending ? `Sending: ${body}` : body}
      style={[
        styles.bubble,
        mine ? styles.mine : styles.theirs,
        tail && (mine ? styles.mineTail : styles.theirsTail),
        pending && styles.pending,
      ]}
    >
      <Text style={[type.body, mine && { color: colors.surface }]}>{body}</Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.screen - 4,
    paddingBottom: space.sm,
  },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm + 2, minHeight: 48 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.screen },
  centerText: { textAlign: 'center', maxWidth: 300 },
  list: { paddingHorizontal: space.screen, paddingVertical: space.md },
  listEmpty: { flexGrow: 1, justifyContent: 'center' },
  empty: { alignItems: 'center', gap: space.md },
  turn: { marginTop: space.md },
  same: { marginTop: space.xs },
  stamp: { ...type.label, fontSize: 12, textAlign: 'center', marginBottom: space.sm, marginTop: space.sm },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: space.md + 2,
    paddingVertical: space.sm + 1,
    borderRadius: radius.cardSm + 2,
  },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.text },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface, ...outline },
  mineTail: { borderBottomRightRadius: space.xs },
  theirsTail: { borderBottomLeftRadius: space.xs },
  pending: { opacity: 0.5 },
  support: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginHorizontal: space.screen,
    marginBottom: space.sm,
    paddingLeft: space.lg,
    paddingRight: space.xs,
    paddingVertical: space.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.cardSm,
    ...outline,
  },
  supportText: { flex: 1, color: colors.text },
  composer: { paddingHorizontal: space.screen - 4, paddingTop: space.sm, gap: space.xs + 2 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 132,
    paddingHorizontal: space.lg,
    paddingTop: 13,
    paddingBottom: 13,
    backgroundColor: colors.surface,
    borderRadius: 24,
    ...outline,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { backgroundColor: colors.divider },
  error: { ...type.bodySmall, color: colors.leaderText, paddingHorizontal: space.xs },
  counter: { ...type.label, fontSize: 12, textAlign: 'right', paddingHorizontal: space.xs, fontVariant: ['tabular-nums'] },
});
