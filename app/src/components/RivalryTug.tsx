import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { colors, tugColors as paint, type } from '@/theme/tokens';

export function VersusBadge() {
  return (
    <View style={styles.badge} aria-hidden>
      <Svg width="100%" height="100%" viewBox="0 0 60 54">
        <Path d="M3 8L20 14 27 2 37 13 55 5 51 22 59 30 45 36 48 51 29 43 18 51 16 39 2 41 8 27Z"
          fill={paint.gold} stroke={colors.text} strokeWidth={2.5} strokeLinejoin="round" />
      </Svg>
      <Text allowFontScaling={false} style={styles.vs}>VS</Text>
    </View>
  );
}

function Fries({ right, lead }: { right?: boolean; lead: number }) {
  return (
    <G transform={right ? 'translate(283 0) scale(-1 1)' : 'translate(77 0)'}>
      <Path d="M-14 92l-9 19 5 9M12 92l24 20" strokeWidth={6} />
      <Path d="M-27 108q7 2 12 0 9 0 10 6l3 7h-27q-5-4 2-13ZM29 110l11-5q10-5 15 4l2 5-23 9Z" fill={colors.onPrimary} />
      <Path d="M-29 117h25m37 2 22-9" strokeWidth={2} />
      <G transform="rotate(-12 0 82)">
        <Path d="M-27 67L-42 27l11-4 8 17-3-29 12-2 4 25L-8 5H4l1 29 9-23 11 4-6 24 10-16 10 6-16 36Z" fill={paint.fries} />
        <Path d="M-37 39Q-8 54 33 39L25 97Q-4 103-26 95Z" fill={right ? paint.blue : paint.red} />
        <Path d="M-8 57l9 5m19-7-9 6" strokeWidth={4} />
        <Path d="M-1 64v4m16-5v4" strokeWidth={4.3} />
        <Path d={lead === 0 ? 'M3 74h11' : lead > 0 ? 'M3 72q6 7 12-1' : 'M3 76q6-6 12-2'} />
        <Path d="M-20 76q0 8 14 8L28 77M28 61q8 0 19 10" strokeWidth={5} />
      </G>
      <Path d="M22 79q-5-10 3-12-1-5 4-4 5-3 9 2 7 1 4 9 0 9-12 10-5 1-8-5ZM45 77q-4-11 3-12 3-5 7-2 11-1 9 10-1 10-13 9Z" fill={colors.onPrimary} />
      <Path d="M31 66l1 4m5-3 1 3m15-5v4m5-3v3" strokeWidth={2} />
    </G>
  );
}

export function RivalryTug({ mine, theirs }: { mine: number; theirs: number }) {
  // Limit travel so both players stay in frame even at a shutout.
  const pull = Math.max(-21, Math.min(21, 72 * (theirs - mine) / Math.max(1, mine + theirs)));
  const offset = useSharedValue(pull);
  useEffect(() => {
    offset.set(withTiming(pull, { duration: 540, easing: Easing.out(Easing.back(1.2)) }));
  }, [offset, pull]);
  const motion = useAnimatedStyle(() => ({
    transform: [{ translateX: `${offset.get() / 360 * 100}%` as const }],
  }));

  return (
    <View style={styles.field} aria-hidden>
      <Svg width="100%" height="100%" viewBox="0 0 360 155" strokeLinecap="round">
        <Path d="M12 134H348" stroke={paint.chalk} strokeWidth={1.6} strokeDasharray="4 6" />
        <Path d="M180 44v98" stroke={paint.center} strokeWidth={1.8} strokeDasharray="3 6" />
        <Path d="M174 143l6-9 6 9Z" fill={colors.text} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, motion]}>
        <Svg width="100%" height="100%" viewBox="0 0 360 155" stroke={colors.text}
          strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} fill="none">
          <Path d="M108 72H252" strokeWidth={9} />
          <Path d="M108 72H252" stroke={paint.rope} strokeWidth={4} />
          <Path d="M108 72H252" stroke={paint.braid} strokeWidth={3.5} strokeDasharray="4 6" />
          <Fries lead={mine - theirs} />
          <Fries right lead={theirs - mine} />
          <Path d="M175 74l-6 30 11-5 8 7-2-32" fill={paint.red} />
          <Rect x={172} y={65} width={16} height={13} rx={4} fill={paint.gold} />
          <Path d="M178 65l4 13" strokeWidth={2} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { width: '100%', aspectRatio: 360 / 155 },
  badge: { width: 54, height: 49, alignItems: 'center', justifyContent: 'center', marginTop: 20, transform: [{ rotate: '-10deg' }] },
  vs: { ...type.title, position: 'absolute', fontSize: 17 },
});
