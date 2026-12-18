import MaskedViewLib from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import type { LucideProps } from 'lucide-react-native';
import { Zap } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '@/theme/tokens';

// The package's class typings predate React 19's JSX types; same component, usable type.
const MaskedView = MaskedViewLib as unknown as ComponentType<{
  maskElement: ReactElement;
  children?: ReactNode;
  androidRenderingMode?: 'hardware' | 'software';
}>;

// Fire band sits in the middle third of a gradient 3x the text width, so the
// window rests on cream/mustard at both ends of a sweep.
const FIRE = [
  colors.fireCream,
  colors.fireMustard,
  colors.fireOrange,
  colors.fireRed,
  colors.fireMustard,
  colors.fireCream,
] as const;
const FIRE_STOPS = [0, 0.34, 0.44, 0.5, 0.6, 1] as const;
const SWEEP_MS = 2000;
const SWEEP_REST_MS = 600;

const EMBER_COLORS = [colors.fireMustard, colors.fireOrange, colors.fireRed];
const LOOP_EMBERS = 10;
const BURST_EMBERS = 16;

// Reveal timeline: spring in, shake, burst. Loops start once it's over.
const SHAKE_AT = 380;
const SHAKE_STEP = 40;
const BURST_AT = SHAKE_AT;
const REVEAL_MS = SHAKE_AT + SHAKE_STEP * 6 + 50;
const TIMING_EASING = Easing.inOut(Easing.quad);

function shakeAt(elapsed: number) {
  'worklet';
  if (elapsed < SHAKE_AT || elapsed >= REVEAL_MS) return 0;
  const step = Math.min(6, Math.floor((elapsed - SHAKE_AT) / SHAKE_STEP));
  const from = step === 0 ? 0 : step % 2 === 1 ? -4 : 4;
  const to = step >= 6 ? 0 : step % 2 === 0 ? -4 : 4;
  const duration = step >= 6 ? 50 : SHAKE_STEP;
  return from + (to - from) * TIMING_EASING((elapsed - SHAKE_AT - step * SHAKE_STEP) / duration);
}

type EmberSpec = {
  x: number; // 0..1 across the text width
  size: number;
  color: string;
  rise: number;
  drift: number;
  duration: number;
  delay: number;
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function makeEmbers(count: number, burst: boolean): EmberSpec[] {
  return Array.from({ length: count }, (_, i) => ({
    x: burst ? rand(0.2, 0.8) : rand(0.04, 0.96),
    size: Math.round(rand(3, 5)),
    color: EMBER_COLORS[i % EMBER_COLORS.length],
    rise: burst ? rand(30, 60) : rand(30, 50),
    drift: burst ? rand(-28, 28) : rand(-8, 8),
    duration: burst ? rand(700, 1100) : rand(1200, 2200),
    delay: burst ? rand(0, 80) : rand(0, 2000),
  }));
}

/** Loops run only while the screen is focused and Reduce Motion is off. */
function useLoopsActive() {
  const reduce = useReducedMotion();
  const focused = useIsFocused();
  return { reduce, active: focused && !reduce };
}

/**
 * The POWER DAY headline on fire: a gradient shimmer masked by the letters,
 * embers rising behind them, and a one-time reveal (spring, shake, burst).
 * Pass the exact text style the static version used; layout doesn't change.
 */
export function PowerDayText({ style, label = 'POWER DAY' }: { style: StyleProp<TextStyle>; label?: string }) {
  const { reduce, active } = useLoopsActive();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [loopEmbers] = useState(() => makeEmbers(LOOP_EMBERS, false));
  const [burstEmbers] = useState(() => makeEmbers(BURST_EMBERS, true));
  const [burstDone, setBurstDone] = useState(false);
  const burstEnd = BURST_AT + Math.max(...burstEmbers.map((e) => e.delay + e.duration));
  const ready = size.w > 0;
  const width = size.w;

  const sweep = useSharedValue(reduce ? 0.5 : 0);
  const scale = useSharedValue(reduce ? 1 : 1.4);
  // One pausable clock drives the reveal and all 16 one-shot particles.
  const reveal = useSharedValue(0);
  const intro = useDerivedValue(() => Math.min(reveal.value, REVEAL_MS));
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const finishBurst = useCallback(() => {
    if (mounted.current) setBurstDone(true);
  }, []);

  // Keep elapsed time on blur, so returning resumes rather than replays the reveal.
  useEffect(() => {
    if (!active || !ready || burstDone) return;
    const remaining = Math.max(0, burstEnd - reveal.value);
    scale.value = withSpring(1, { damping: 11, stiffness: 180, mass: 0.8 });
    reveal.value = withTiming(burstEnd, { duration: remaining, easing: Easing.linear }, (finished) => {
      if (finished) scheduleOnRN(finishBurst);
    });
    return () => {
      cancelAnimation(scale);
      cancelAnimation(reveal);
    };
  }, [active, ready, burstDone, burstEnd, scale, reveal, finishBurst]);

  // Shimmer loop: starts after the reveal, pauses off screen.
  useEffect(() => {
    if (!active || !ready) return;
    const wait = Math.max(0, REVEAL_MS - reveal.value);
    sweep.value = 0;
    sweep.value = withDelay(
      wait,
      withRepeat(
        withDelay(SWEEP_REST_MS, withTiming(1, { duration: SWEEP_MS, easing: Easing.linear })),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(sweep);
  }, [active, ready, sweep, reveal]);

  const textStyle = useAnimatedStyle(() => ({
    opacity: reduce ? 1 : TIMING_EASING(Math.min(intro.value / 200, 1)),
    transform: [{ translateX: reduce ? 0 : shakeAt(intro.value) }, { scale: scale.value }],
  }));
  const gradientStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: 2 * width * (sweep.value - 1) }],
  }));

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((previous) => width === previous.w && height === previous.h ? previous : { w: width, h: height });
  }, []);

  return (
    <View onLayout={onLayout} style={styles.wrap} accessible accessibilityRole="text" accessibilityLabel="Power day">
      {!reduce && size.w > 0 ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {loopEmbers.map((e, i) => (
            <Ember key={`l${i}`} spec={e} width={size.w} height={size.h} active={active} reveal={reveal} />
          ))}
          {!burstDone ? burstEmbers.map((e, i) => (
            <BurstEmber key={`b${i}`} spec={e} width={size.w} height={size.h} elapsed={reveal} />
          )) : null}
        </View>
      ) : null}

      <Animated.View style={textStyle} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {/* The mask is static; only its content/parent move. Keep Android's hardware path.
            Rasterizing this subtree would invalidate its cache on every gradient frame. */}
        <MaskedView androidRenderingMode="hardware" maskElement={<Text style={[style, styles.mask]}>{label}</Text>}>
          {/* Invisible copy sizes the masked area exactly like the static text. */}
          <Text style={[style, styles.sizer]}>{label}</Text>
          {size.w > 0 ? (
            <Animated.View style={[styles.gradient, { width: size.w * 3 }, gradientStyle]}>
              <LinearGradient
                colors={FIRE}
                locations={FIRE_STOPS}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          ) : null}
        </MaskedView>
      </Animated.View>
    </View>
  );
}

function emberStyle(p: number, rise: number, drift: number) {
  'worklet';
  return {
    opacity: p < 0.08 ? p / 0.08 : (1 - p) / 0.92,
    transform: [{ translateY: -rise * p }, { translateX: drift * p }],
  };
}

function Ember({
  spec,
  width,
  height,
  active,
  reveal,
}: {
  spec: EmberSpec;
  width: number;
  height: number;
  active: boolean;
  reveal: SharedValue<number>;
}) {
  const p = useSharedValue(0);
  const { delay, duration, rise, drift } = spec;
  useEffect(() => {
    if (!active) {
      cancelAnimation(p);
      p.value = 0;
      return;
    }
    const wait = Math.max(0, REVEAL_MS - reveal.value) + delay;
    p.value = 0;
    p.value = withDelay(
      wait,
      withRepeat(withTiming(1, { duration, easing: Easing.out(Easing.quad) }), -1, false),
    );
    return () => cancelAnimation(p);
  }, [active, p, delay, duration, reveal]);
  const style = useAnimatedStyle(() => emberStyle(p.value, rise, drift));
  return <Dot spec={spec} width={width} height={height} style={style} />;
}

function BurstEmber({
  spec,
  width,
  height,
  elapsed,
}: {
  spec: EmberSpec;
  width: number;
  height: number;
  elapsed: SharedValue<number>;
}) {
  const { delay, duration, rise, drift } = spec;
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, Math.min(1, (elapsed.value - BURST_AT - delay) / duration));
    // Same out(cubic) trajectory as the independent timing drivers used previously.
    const remaining = 1 - t;
    return emberStyle(1 - remaining * remaining * remaining, rise, drift);
  });
  return <Dot spec={spec} width={width} height={height} style={style} />;
}

function Dot({
  spec,
  width,
  height,
  style,
}: {
  spec: EmberSpec;
  width: number;
  height: number;
  style: ReturnType<typeof useAnimatedStyle>;
}) {
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: spec.x * width - spec.size / 2,
          top: height * 0.7 - spec.size / 2,
          width: spec.size,
          height: spec.size,
          borderRadius: spec.size / 2,
          backgroundColor: spec.color,
        },
        style,
      ]}
    />
  );
}

/** The ⚡ next to the multiplier: a slow 1 → 1.15 → 1 pulse every 2 s. */
export function PowerBolt(props: LucideProps) {
  const { active } = useLoopsActive();
  const s = useSharedValue(1);
  useEffect(() => {
    if (!active) {
      cancelAnimation(s);
      s.value = 1;
      return;
    }
    const half = { duration: 1000, easing: Easing.inOut(Easing.ease) };
    s.value = withRepeat(withSequence(withTiming(1.15, half), withTiming(1, half)), -1, false);
    return () => cancelAnimation(s);
  }, [active, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={style}>
      <Zap {...props} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Hug the text so the sweep and embers are sized to the letters, not the card.
  wrap: { alignSelf: 'flex-start' },
  mask: { color: colors.text },
  sizer: { opacity: 0 },
  gradient: { position: 'absolute', top: 0, bottom: 0, left: 0 },
});
