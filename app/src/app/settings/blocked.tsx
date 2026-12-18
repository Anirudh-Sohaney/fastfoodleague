import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StackScreen } from '@/components/StackScreen';
import { Avatar, Card, Divider, Press } from '@/components/ui';
import { useStore } from '@/data/store';
import { colors, fonts, radius, space, type } from '@/theme/tokens';

export default function Blocked() {
  const store = useStore();
  return (
    <StackScreen title="Blocked">
      {store.blocked.length === 0 ? (
        <Text style={type.bodySmall}>Nobody. Everyone’s behaving.</Text>
      ) : (
        <Card>
          {store.blocked.map((p, i) => (
            <Fragment key={p.id}>
              {i > 0 ? <Divider inset={72} /> : null}
              <View style={styles.row}>
                <Avatar name={p.firstName} tone={p.avatarTone} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.bodyStrong, { fontFamily: fonts.medium }]}>{p.firstName}</Text>
                  <Text style={type.bodySmall}>@{p.username}</Text>
                </View>
                <Press
                  onPress={() => store.unblock(p.id)}
                  style={styles.unblock}
                  accessibilityLabel={`Unblock ${p.firstName}`}
                >
                  <Text style={styles.unblockText}>Unblock</Text>
                </Press>
              </View>
            </Fragment>
          ))}
        </Card>
      )}
    </StackScreen>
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
  unblock: {
    backgroundColor: colors.divider,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    minHeight: 40,
    justifyContent: 'center',
  },
  unblockText: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
});
