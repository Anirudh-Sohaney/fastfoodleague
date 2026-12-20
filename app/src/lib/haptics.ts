import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const on = Platform.OS === 'ios' || Platform.OS === 'android';

const mediumImpact = () => on && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

export const haptic = {
  select: () => on && Haptics.selectionAsync().catch(() => {}),
  tap: () => on && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  shutter: mediumImpact,
  /** VS landing on the stakes screen. */
  slam: mediumImpact,
  success: () => on && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  warn: () => on && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
};
