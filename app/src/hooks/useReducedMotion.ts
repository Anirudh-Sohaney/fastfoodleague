import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useAnimationsAlways } from '@/lib/motion';

/** Prefer gentle motion until the device preference is known. Settings → Animations overrides it. */
export function useReducedMotion() {
  const always = useAnimationsAlways();
  const [reduced, setReduced] = useState(true);

  useEffect(() => {
    let active = true;
    let preferenceChanged = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      preferenceChanged = true;
      setReduced(enabled);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active && !preferenceChanged) setReduced(enabled);
      })
      .catch(() => {});

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduced && !always;
}
