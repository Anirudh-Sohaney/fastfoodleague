import { router } from 'expo-router';
import {
  Ban,
  Bell,
  ChevronRight,
  Clock,
  FileText,
  LogOut,
  ShieldCheck,
  Swords,
  Trash2,
  Users,
} from 'lucide-react-native';
import { Fragment, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, Switch, Text, View } from 'react-native';
import { Field } from '@/components/Field';
import { Sheet } from '@/components/Sheet';
import { StackScreen } from '@/components/StackScreen';
import { Button, Card, Divider, Press, SectionLabel, type Icon } from '@/components/ui';
import { useStore } from '@/data/store';
import { clock } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';

const TIMES: [number, number][] = [
  [7, 0],
  [8, 0],
  [9, 0],
  [10, 0],
  [12, 0],
  [15, 0],
  [18, 0],
  [21, 0],
];

export default function Settings() {
  const store = useStore();
  const [timeSheet, setTimeSheet] = useState(false);
  const [deleteSheet, setDeleteSheet] = useState(false);
  const [confirm, setConfirm] = useState('');

  return (
    <StackScreen title="Settings">
      <SectionLabel style={{ marginTop: 0 }}>Daily reminder</SectionLabel>
      <Group>
        <Row icon={Bell} label="Remind me to log">
          <Toggle
            value={store.reminder.enabled}
            onChange={(v) => store.setReminder({ ...store.reminder, enabled: v })}
            label="Daily reminder"
          />
        </Row>
        {store.reminder.enabled ? (
          <Row icon={Clock} label="Time" onPress={() => setTimeSheet(true)}>
            <Text style={[type.bodySmall, styles.value]}>{clock(store.reminder.hour, store.reminder.minute)}</Text>
            <ChevronRight size={20} color={colors.textMuted} />
          </Row>
        ) : null}
      </Group>

      <SectionLabel>Notifications</SectionLabel>
      <Group>
        <Row icon={Users} label="Friend logs">
          <Toggle
            value={store.pushPrefs.friendLogs}
            onChange={(v) => store.setPushPrefs({ ...store.pushPrefs, friendLogs: v })}
            label="Friend logs"
          />
        </Row>
        <Row icon={Swords} label="Rivalries">
          <Toggle
            value={store.pushPrefs.rivalries}
            onChange={(v) => store.setPushPrefs({ ...store.pushPrefs, rivalries: v })}
            label="Rivalries"
          />
        </Row>
      </Group>

      <SectionLabel>Privacy</SectionLabel>
      <Group>
        <Row icon={Ban} label="Blocked users" onPress={() => router.push('/settings/blocked')}>
          {store.blocked.length ? <Text style={[type.bodySmall, styles.value]}>{store.blocked.length}</Text> : null}
          <ChevronRight size={20} color={colors.textMuted} />
        </Row>
        <Row
          icon={ShieldCheck}
          label="Privacy policy"
          onPress={() => Linking.openURL('https://fastfoodleague.live/privacy')}
        >
          <ChevronRight size={20} color={colors.textMuted} />
        </Row>
        <Row icon={FileText} label="Terms" onPress={() => Linking.openURL('https://fastfoodleague.live/terms')}>
          <ChevronRight size={20} color={colors.textMuted} />
        </Row>
      </Group>

      <SectionLabel>Account</SectionLabel>
      <Group>
        <Row icon={LogOut} label="Sign out" onPress={store.signOut} />
        <Row icon={Trash2} label="Delete account" destructive onPress={() => setDeleteSheet(true)} />
      </Group>

      <Sheet visible={timeSheet} onClose={() => setTimeSheet(false)} title="Reminder time">
        <View style={styles.times}>
          {TIMES.map(([h, m]) => {
            const on = store.reminder.hour === h && store.reminder.minute === m;
            return (
              <Press
                key={`${h}:${m}`}
                onPress={() => {
                  store.setReminder({ ...store.reminder, hour: h, minute: m });
                  setTimeSheet(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[styles.time, on && { backgroundColor: colors.highlight }]}
              >
                <Text style={styles.timeText}>{clock(h, m)}</Text>
              </Press>
            );
          })}
        </View>
      </Sheet>

      <Sheet
        visible={deleteSheet}
        onClose={() => {
          setDeleteSheet(false);
          setConfirm('');
        }}
        title="Delete your account?"
      >
        <View style={{ gap: space.lg }}>
          <Text style={type.bodySmall}>Your profile, visits, photos and friendships are erased for good.</Text>
          <Field
            label={`Type ${store.me.username} to confirm`}
            value={confirm}
            onChangeText={setConfirm}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button
            label="Delete account"
            disabled={confirm.trim() !== store.me.username}
            onPress={() => {
              // TODO(supabase): call the delete-account Edge Function.
              haptic.warn();
              setDeleteSheet(false);
              store.deleteAccount();
            }}
          />
        </View>
      </Sheet>
    </StackScreen>
  );
}

function Group({ children }: { children: ReactNode }) {
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <Card>
      {items.map((c, i) => (
        <Fragment key={i}>
          {i > 0 ? <Divider inset={50} /> : null}
          {c}
        </Fragment>
      ))}
    </Card>
  );
}

function Row({
  icon: IconCmp,
  label,
  onPress,
  destructive,
  children,
}: {
  icon: Icon;
  label: string;
  onPress?: () => void;
  destructive?: boolean;
  children?: ReactNode;
}) {
  const tint = destructive ? colors.leaderText : colors.text;
  const body = (
    <>
      <IconCmp size={20} color={destructive ? tint : colors.textMuted} strokeWidth={2} />
      <Text style={[type.body, { flex: 1, color: tint }]}>{label}</Text>
      {children}
    </>
  );
  return onPress ? (
    <Press onPress={onPress} scaleTo={0.99} style={styles.row} accessibilityLabel={label}>
      {body}
    </Press>
  ) : (
    <View style={styles.row}>{body}</View>
  );
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Switch
      value={value}
      onValueChange={(v) => {
        haptic.select();
        onChange(v);
      }}
      accessibilityLabel={label}
      trackColor={{ true: colors.text, false: colors.divider }}
      thumbColor={colors.surface}
      ios_backgroundColor={colors.divider}
      // react-native-web only; native uses thumbColor.
      {...({ activeThumbColor: colors.surface } as object)}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md + 2,
    paddingHorizontal: space.lg,
    minHeight: 56,
    backgroundColor: colors.surface,
  },
  value: { fontVariant: ['tabular-nums'] },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  time: {
    width: '48.5%',
    minHeight: 52,
    borderRadius: radius.button + 4,
    backgroundColor: colors.surface,
    ...outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: { fontFamily: fonts.medium, fontSize: 17, color: colors.text, fontVariant: ['tabular-nums'] },
});
