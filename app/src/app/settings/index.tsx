import { router } from 'expo-router';
import {
  Ban,
  Bell,
  BellOff,
  Camera,
  ChevronRight,
  CircleUserRound,
  Clock,
  FileText,
  ImagePlus,
  LogOut,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
} from '@/components/icons';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Switch, Text, View } from 'react-native';
import { Field } from '@/components/Field';
import { Sheet, SheetAction } from '@/components/Sheet';
import { StackScreen } from '@/components/StackScreen';
import { Avatar, Button, Card, Divider, Press, SectionLabel, type Icon } from '@/components/ui';
import { useStore } from '@/data/store';
import { pickPhoto, type PhotoSource } from '@/lib/avatar';
import { clock } from '@/lib/format';
import { setAnimationsAlways, useAnimationsAlways } from '@/lib/motion';
import { haptic } from '@/lib/haptics';
import { PRIVACY_URL, TERMS_URL } from '@/lib/links';
import { reminderPermission, syncReminder, type ReminderPermission } from '@/lib/reminder';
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
  const animateAlways = useAnimationsAlways();
  const [timeSheet, setTimeSheet] = useState(false);
  const [deleteSheet, setDeleteSheet] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [permission, setPermission] = useState<ReminderPermission>('undetermined');
  const [photoSheet, setPhotoSheet] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<'checking' | 'removing' | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const hasPhoto = !!store.me.photo;

  const choosePhoto = async (source: PhotoSource) => {
    setPhotoError(null);
    const picked = await pickPhoto(source).catch(() => null);
    if (picked === 'denied') {
      setPhotoError('Allow camera access in Settings to take a photo.');
      return;
    }
    if (!picked) return;
    setPhotoBusy('checking');
    const error = await store.setPhoto(picked);
    setPhotoBusy(null);
    if (error) {
      haptic.warn();
      setPhotoError(error);
    } else {
      haptic.success();
      setPhotoSheet(false);
    }
  };
  const clearPhoto = async () => {
    setPhotoError(null);
    setPhotoBusy('removing');
    const error = await store.removePhoto();
    setPhotoBusy(null);
    if (error) setPhotoError(error);
    else setPhotoSheet(false);
  };

  useEffect(() => {
    reminderPermission().then(setPermission);
  }, []);

  const toggleReminder = async (enabled: boolean) => {
    const next = { ...store.reminder, enabled };
    store.setReminder(next);
    // Turning it on is a clear yes, so this is an allowed moment to ask.
    if (enabled) setPermission(await syncReminder(next, true));
  };

  return (
    <StackScreen title="Settings">
      <SectionLabel style={{ marginTop: 0 }}>Profile</SectionLabel>
      <Group>
        <Row icon={CircleUserRound} label="Profile photo" onPress={() => setPhotoSheet(true)}>
          <Avatar name={store.me.firstName} tone={store.me.avatarTone} size={32} photo={store.me.photo} />
          <Chevron />
        </Row>
      </Group>

      <SectionLabel>Daily reminder</SectionLabel>
      <Group>
        <Row icon={Bell} label="Remind me to log">
          <Toggle
            value={store.reminder.enabled}
            onChange={toggleReminder}
            label="Daily reminder"
          />
        </Row>
        {store.reminder.enabled ? (
          <Row icon={Clock} label="Time" onPress={() => setTimeSheet(true)}>
            <Text style={[type.bodySmall, styles.value]}>{clock(store.reminder.hour, store.reminder.minute)}</Text>
            <Chevron />
          </Row>
        ) : null}
        {store.reminder.enabled && permission === 'denied' ? (
          <Row icon={BellOff} label="Allow notifications" onPress={() => Linking.openSettings()}>
            <Chevron />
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

      <SectionLabel>Motion</SectionLabel>
      <Group>
        <Row icon={Sparkles} label="Always animate">
          <Toggle value={animateAlways} onChange={setAnimationsAlways} label="Always animate, even with Reduce Motion on" />
        </Row>
      </Group>

      <SectionLabel>Privacy</SectionLabel>
      <Group>
        <Row icon={Trophy} label="Show me on Everyone">
          <Toggle
            value={store.showOnEveryone}
            onChange={store.setShowOnEveryone}
            label="Show me on the Everyone leaderboard"
          />
        </Row>
        <Row icon={Ban} label="Blocked users" onPress={() => router.push('/settings/blocked')}>
          {store.blocked.length ? <Text style={[type.bodySmall, styles.value]}>{store.blocked.length}</Text> : null}
          <Chevron />
        </Row>
        <Row
          icon={ShieldCheck}
          label="Privacy policy"
          onPress={() => Linking.openURL(PRIVACY_URL)}
        >
          <Chevron />
        </Row>
        <Row icon={FileText} label="Terms" onPress={() => Linking.openURL(TERMS_URL)}>
          <Chevron />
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
        visible={photoSheet}
        onClose={() => {
          if (photoBusy) return;
          setPhotoSheet(false);
          setPhotoError(null);
        }}
        title="Profile photo"
      >
        <View style={{ gap: space.md }}>
          <Text style={type.bodySmall}>
            Only you and your friends see it. Every photo is checked first, and anything inappropriate is turned away.
          </Text>
          {photoBusy ? (
            <View style={styles.photoBusy} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.text} />
              <Text style={type.bodyStrong}>{photoBusy === 'checking' ? 'Checking your photo…' : 'Removing…'}</Text>
            </View>
          ) : (
            <View>
              <SheetAction icon={ImagePlus} label="Choose from library" onPress={() => choosePhoto('library')} />
              <SheetAction icon={Camera} label="Take a photo" onPress={() => choosePhoto('camera')} />
              {hasPhoto ? <SheetAction icon={Trash2} label="Remove photo" destructive onPress={clearPhoto} /> : null}
            </View>
          )}
          {photoError ? (
            <Text style={[type.bodySmall, { color: colors.leaderText }]} accessibilityLiveRegion="polite">
              {photoError}
            </Text>
          ) : null}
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
          {deleteError ? (
            <Text style={[type.bodySmall, { color: colors.leaderText }]}>
              Couldn’t delete your account. Check your connection and try again.
            </Text>
          ) : null}
          <Button
            label={deleting ? 'Deleting…' : 'Delete account'}
            disabled={confirm.trim() !== store.me.username || deleting}
            onPress={async () => {
              haptic.warn();
              setDeleting(true);
              setDeleteError(false);
              const ok = await store.deleteAccount();
              setDeleting(false);
              if (ok) setDeleteSheet(false);
              else setDeleteError(true);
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

/** Lucide's chevron has ~7 px of empty space on its right; pull it out so its tip lines up with the toggles' right edge. */
function Chevron() {
  return <ChevronRight size={20} color={colors.textMuted} style={{ marginRight: -7 }} />;
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    // iOS 26 draws a bare Switch at the top of the row instead of centering it; a plain
    // wrapper view puts it back in line with the label.
    <View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  photoBusy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, minHeight: 120 },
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
