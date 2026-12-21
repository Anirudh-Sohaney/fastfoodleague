import 'expo-sqlite/localStorage/install';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

// "Animations" in Settings: on means the app animates even with iOS Reduce Motion on.
// Off (the default) follows the system setting.
const KEY = 'ffl.animations-always';
const listeners = new Set<() => void>();
let always = localStorage.getItem(KEY) === '1';

export function animationsAlways() {
  return always;
}

export function setAnimationsAlways(on: boolean) {
  always = on;
  localStorage.setItem(KEY, on ? '1' : '0');
  listeners.forEach((l) => l());
}

export function useAnimationsAlways() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => always,
  );
}

/** One-off check for code outside React's render (splash timelines, bar fills). */
export async function reduceMotionNow() {
  return !always && (await AccessibilityInfo.isReduceMotionEnabled().catch(() => false));
}
