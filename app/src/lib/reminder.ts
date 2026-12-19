import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

export type Reminder = { enabled: boolean; hour: number; minute: number };
export type ReminderPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

const ID = 'daily-reminder';
const CHANNEL = 'reminders';
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

if (supported) {
  // Show the reminder even if it fires while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

function toStatus(p: Notifications.NotificationPermissionsStatus): ReminderPermission {
  if (p.granted) return 'granted';
  const ios = p.ios?.status;
  if (
    ios === IosAuthorizationStatus.PROVISIONAL ||
    ios === IosAuthorizationStatus.EPHEMERAL
  ) {
    return 'granted';
  }
  return p.canAskAgain ? 'undetermined' : 'denied';
}

export async function reminderPermission(): Promise<ReminderPermission> {
  if (!supported) return 'unsupported';
  return toStatus(await Notifications.getPermissionsAsync());
}

/**
 * Make the phone's schedule match the reminder setting. Pass `ask` only at the
 * moments the PRD allows a permission prompt: after the first logged receipt,
 * or when the user turns the reminder on in Settings.
 */
export async function syncReminder(r: Reminder, ask = false): Promise<ReminderPermission> {
  if (!supported) return 'unsupported';
  try {
    await Notifications.cancelScheduledNotificationAsync(ID);
    if (!r.enabled) return reminderPermission();

    let status = await reminderPermission();
    if (status === 'undetermined' && ask) {
      status = toStatus(await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return status;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Daily reminder',
        importance: AndroidImportance.DEFAULT,
      });
    }
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: {
        title: 'Fast Food League',
        body: 'Any runs yesterday? Log the receipt before it gets lost.',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: r.hour,
        minute: r.minute,
        channelId: CHANNEL,
      },
    });
    return status;
  } catch {
    return 'unsupported';
  }
}

export async function clearReminder() {
  if (!supported) return;
  await Notifications.cancelScheduledNotificationAsync(ID).catch(() => {});
}
