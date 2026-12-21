import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { Flame } from '@/components/icons';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { STREAK_FIRE, STREAK_SHOW } from '@/data/rules';
import type { AvatarTone, Photo } from '@/data/types';
import { colors, fonts } from '@/theme/tokens';
import { Avatar } from './ui';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Flame and day count, e.g. next to a name. Renders nothing under STREAK_SHOW days. */
export function StreakBadge({ days, size = 'small' }: { days: number; size?: 'small' | 'large' }) {
  if (days < STREAK_SHOW) return null;
  const large = size === 'large';
  return (
    <View style={[styles.badge, large && styles.badgeLarge]} accessible accessibilityLabel={`${days}-day streak`}>
      <Flame
        size={large ? 18 : 14}
        color={colors.fireRed}
        fill={days >= STREAK_FIRE ? colors.fireOrange : colors.fireMustard}
        strokeWidth={2.25}
      />
      <Text style={[styles.badgeText, large && styles.badgeTextLarge]}>
        {large ? `${days}-day streak` : days}
      </Text>
    </View>
  );
}

// Fire band around the ring: red at the edges, bright in the middle, so rotating it
// reads as flames licking around the avatar.
const RING = [
  colors.fireRed,
  colors.fireOrange,
  colors.fireMustard,
  colors.fireCream,
  colors.fireMustard,
  colors.fireOrange,
  colors.fireRed,
] as const;
const SPIN_MS = 2400;
const GLOW_MS = 900;

/**
 * Avatar with a fire ring once the streak reaches STREAK_FIRE days. `animate` spins the
 * flames and pulses a glow; keep it for one large avatar per screen (profiles). Lists
 * get the still ring. Reduce Motion and off-screen tabs get the still ring too.
 */
export function StreakAvatar({
  name,
  tone,
  size,
  streak,
  animate = false,
  photo,
}: {
  name: string;
  tone: AvatarTone;
  size: number;
  streak: number;
  animate?: boolean;
  photo?: Photo | null;
}) {
  if (streak < STREAK_FIRE) return <Avatar name={name} tone={tone} size={size} photo={photo} />;
  const ring = Math.max(3, Math.round(size * 0.07));
  const outer = size + ring * 2;
  return (
    <View style={{ width: outer, height: outer }} accessible accessibilityLabel={`${name}, on a ${streak}-day streak`}>
      {animate ? <Glow size={outer} /> : null}
      <View style={[styles.ringClip, { width: outer, height: outer, borderRadius: outer / 2 }]}>
        {animate ? <SpinningFlames size={outer} /> : <Flames size={outer} />}
        <Avatar name={name} tone={tone} size={size} photo={photo} />
      </View>
    </View>
  );
}

function useFireLoop() {
  const reduce = useReducedMotion();
  const focused = useIsFocused();
  return !reduce && focused;
}

function SpinningFlames({ size }: { size: number }) {
  const on = useFireLoop();
  const spin = useSharedValue(0);
  useEffect(() => {
    if (!on) return;
    spin.set(withRepeat(withTiming(spin.get() + 1, { duration: SPIN_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(spin);
  }, [on, spin]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  return <Flames size={size} style={style} />;
}

/** Still list rings need no shared value, mapper or navigation focus subscription. */
function Flames({ size, style }: { size: number; style?: ReturnType<typeof useAnimatedStyle> }) {
  // A square larger than the ring's diagonal, so the corners never show while it spins.
  const span = Math.ceil(size * 1.45);
  return (
    <Animated.View style={[styles.flames, { width: span, height: span, left: (size - span) / 2, top: (size - span) / 2 }, style]}>
      <LinearGradient colors={RING} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** Soft orange halo that breathes behind the ring. */
function Glow({ size }: { size: number }) {
  const on = useFireLoop();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!on) {
      pulse.set(0);
      return;
    }
    const half = { duration: GLOW_MS, easing: Easing.inOut(Easing.quad) };
    pulse.set(withRepeat(withSequence(withTiming(1, half), withTiming(0, half)), -1, false));
    return () => cancelAnimation(pulse);
  }, [on, pulse]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.18 + 0.22 * pulse.value,
    transform: [{ scale: 1.06 + 0.06 * pulse.value }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.glow, { width: size, height: size, borderRadius: size / 2 }, style]} />;
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  badgeLarge: { gap: 6 },
  badgeText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 18, color: colors.text, fontVariant: ['tabular-nums'] },
  badgeTextLarge: { fontSize: 15, lineHeight: 20 },
  ringClip: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  flames: { position: 'absolute', transform: [{ rotate: '0deg' }] },
  glow: { position: 'absolute', backgroundColor: colors.fireOrange },
});
