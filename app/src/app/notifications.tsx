import { router } from 'expo-router';
import { BellOff } from '@/components/icons';
import { Fragment, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StackScreen } from '@/components/StackScreen';
import { Avatar, Card, Divider, Press, SectionLabel } from '@/components/ui';
import { useStore } from '@/data/store';
import type { Notification } from '@/data/types';
import { dayLabel, time } from '@/lib/format';
import { colors, fonts, space, type } from '@/theme/tokens';

export default function Notifications() {
  const store = useStore();
  // Keep the unread dots visible for this visit, then mark everything read.
  const [unread] = useState(() => new Set(store.notifications.filter((n) => !n.read).map((n) => n.id)));
  const snapshot = store.notifications;
  useEffect(() => {
    store.markNotificationsRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = snapshot.filter((n) => dayLabel(n.createdAt) === 'Today');
  const earlier = snapshot.filter((n) => dayLabel(n.createdAt) !== 'Today');

  const open = (n: Notification) => {
    if (n.kind === 'logged') router.navigate('/feed');
    else if (n.kind === 'rivalry') router.navigate('/rivals');
    else if (n.kind === 'friend_request') router.push('/friends');
    else if (n.userId === store.me.id) router.navigate('/you');
    else if (store.friends.some(p => p.id===n.userId)) router.push({ pathname: '/friend/[id]', params: { id: n.userId } });
  };

  const group = (label: string, items: Notification[], first: boolean) =>
    items.length ? (
      <Fragment key={label}>
        <SectionLabel style={first ? { marginTop: 0 } : undefined}>{label}</SectionLabel>
        <Card>
          {items.map((n, i) => {
            const who = store.profile(n.userId);
            if (!who) return null;
            const name = n.kind === 'logged' ? 'You' : store.nameOf(who);
            return (
              <Fragment key={n.id}>
                {i > 0 ? <Divider inset={72} /> : null}
                <Press
                  onPress={() => open(n)}
                  scaleTo={0.99}
                  style={styles.row}
                  accessibilityLabel={`${name} ${n.text}`}
                >
                  <Avatar name={name} tone={who.avatarTone} size={40} photo={who.photo} />
                  <Text style={[type.body, { flex: 1, color: colors.textMuted }]}>
                    <Text style={{ fontFamily: fonts.medium, color: colors.text }}>{name}</Text> {n.text}
                  </Text>
                  <Text style={[type.bodySmall, { fontVariant: ['tabular-nums'] }]}>{time(n.createdAt)}</Text>
                  {unread.has(n.id) || !n.read ? <View style={styles.unread} /> : null}
                </Press>
              </Fragment>
            );
          })}
        </Card>
      </Fragment>
    ) : null;

  return (
    <StackScreen title="Notifications">
      {snapshot.length === 0 ? (
        <View style={styles.empty}>
          <BellOff size={28} color={colors.textMuted} strokeWidth={2} />
          <Text style={type.bodySmall}>Quiet. Too quiet.</Text>
        </View>
      ) : (
        <>
          {group('Today', today, true)}
          {group('Earlier', earlier, today.length === 0)}
        </>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md + 4,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 64,
    backgroundColor: colors.surface,
  },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  empty: { alignItems: 'center', gap: space.md, paddingTop: 120 },
});
