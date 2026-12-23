import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type EasingFunction,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors, space } from '@/theme/tokens';
import { reduceMotionNow } from '@/lib/motion';

/*
 * Launch sequence, played once per cold start over the first real screen.
 *
 *   0 ms     mustard panel already covers the screen (same color as the native splash)
 *   120 ms   logo lines land in order: FAST streaks in from the left, FOOD and LEAGUE rise in
 *   520 ms   food pops in one by one, left to right, fanned out like an open hand fan
 *   ~1.3 s   short hold
 *   then     the panel keeps travelling up and off the top, revealing the app underneath
 *
 * Reduce Motion: no travel. The panel and icons crossfade in, then crossfade out.
 */

// Flat food stickers from OpenMoji (CC BY-SA 4.0, see assets/splash/ATTRIBUTION.txt), recoloured to the logo's palette.
const FAN: ImageSourcePropType[] = [
  require('../../assets/splash/fries.png'),
  require('../../assets/splash/taco.png'),
  require('../../assets/splash/burger.png'),
  require('../../assets/splash/hotdog.png'),
  require('../../assets/splash/pizza.png'),
];

// The logo, cut into its three lines on one shared canvas so they stack back pixel-exact.
const LOGO: ImageSourcePropType[] = [
  require('../../assets/splash/logo-fast.png'),
  require('../../assets/splash/logo-food.png'),
  require('../../assets/splash/logo-league.png'),
];
/** Everything the splash draws. In development Metro serves these over Wi-Fi on first use, so load them
 * before the animation starts or the logo lines pop in late. Release builds bundle them, so this is instant. */
export const SPLASH_IMAGES = [...LOGO, ...FAN];

const LOGO_W = 280;
const LOGO_H = Math.round((LOGO_W * 706) / 900);

// Open-fan geometry: items sit on an arc around a pivot below the group, each tilted
// along its radius and overlapping the one before it, like an opened folding fan.
const ITEM = 94; // rendered size of each food image
const RADIUS = 124; // pivot to item centre
const SPREAD = 116; // total fan angle in degrees
const POP = 240;

// Timing (ms). Entrance is authored; exit is quicker than entrance.
const LINE_START = 120;
const LINE_IN = 340;
const LINE_STAGGER = 90;
const FAN_START = 520;
const POP_STAGGER = 65;
const HOLD = 260;
const EXIT = 380;
// Reduce Motion: crossfades only.
const FADE = 220;
const R_POP_START = 120;
const R_POP = 260;

const arrive = Easing.bezierFn(0.16, 1, 0.3, 1);
const leave = Easing.bezierFn(0.7, 0, 0.84, 0);
// Fixed-length pop with a small overshoot: reads as a pop, never a wobble.
const popEase = Easing.bezierFn(0.34, 1.5, 0.64, 1);

/** Eased 0..1 progress of a step that starts at `from` ms and lasts `dur` ms on the clock. */
function seg(t: number, from: number, dur: number, ease?: EasingFunction) {
  'worklet';
  const x = Math.min(1, Math.max(0, (t - from) / dur));
  return ease ? ease(x) : x;
}

function timeline(reduce: boolean) {
  const lineEnd = LINE_START + (LOGO.length - 1) * LINE_STAGGER + LINE_IN;
  const fanEnd = FAN_START + (FAN.length - 1) * POP_STAGGER + POP;
  const reveal = reduce ? R_POP_START + R_POP + HOLD : Math.max(lineEnd, fanEnd) + HOLD;
  return { reveal, end: reveal + (reduce ? FADE : EXIT) };
}

/*
 * One clock drives everything on the UI thread. The old JS-timed delays and staggers queued up
 * while the app was busy loading (dev reloads especially) and then fired all at once.
 */
export function AnimatedSplash({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const { height } = useWindowDimensions();
  const [reduce, setReduce] = useState<boolean | null>(null);
  const clock = useSharedValue(0);
  // Start only once every image has decoded, or the lines and food land after the entrance is over.
  const [loads, setLoads] = useState(0);
  const [loadWaitOver, setLoadWaitOver] = useState(false);
  const loaded = useCallback(() => setLoads((n) => n + 1), []);
  const ready = reduce !== null && (loadWaitOver || loads >= SPLASH_IMAGES.length);
  useEffect(() => {
    const cap = setTimeout(() => setLoadWaitOver(true), 1500);
    return () => clearTimeout(cap);
  }, []);

  useEffect(() => {
    reduceMotionNow()
      .then(setReduce)
      .catch(() => setReduce(false));
  }, []);

  const { reveal, end } = timeline(!!reduce);
  useEffect(() => {
    if (!ready) return;
    clock.value = withTiming(end, { duration: end, easing: Easing.linear });
  }, [ready, end, clock]);

  // The screen underneath starts its entrance the moment the panel starts to leave.
  useAnimatedReaction(
    () => (!ready ? 0 : clock.value >= end ? 2 : clock.value >= reveal ? 1 : 0),
    (stage, prev) => {
      if (stage >= 1 && (prev ?? 0) < 1) scheduleOnRN(onReveal);
      if (stage === 2 && (prev ?? 0) < 2) scheduleOnRN(onDone);
    },
    [ready, reveal, end, onReveal, onDone],
  );

  // A tap jumps past the entrance straight to the exit, which still plays so the reveal isn't a cut.
  const skip = () => {
    if (!ready || clock.get() >= reveal) return;
    cancelAnimation(clock);
    clock.set(reveal);
    clock.set(withTiming(end, { duration: end - reveal, easing: Easing.linear }));
  };

  const panel = useAnimatedStyle(() => {
    const t = clock.value;
    if (reduce) return { opacity: seg(t, 0, FADE) - seg(t, reveal, FADE), transform: [{ translateY: 0 }] };
    // Starts in place: rising from below showed the screen underneath for a frame.
    const up = -seg(t, reveal, EXIT, leave) * height;
    return { opacity: 1, transform: [{ translateY: up }] };
  });

  // Same yellow as the native splash, so launch flows straight into the animation.
  if (reduce === null) return <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.highlight }]} />;

  const step = SPREAD / (FAN.length - 1);
  const half = ((SPREAD / 2) * Math.PI) / 180;
  const fanW = 2 * RADIUS * Math.sin(half) + ITEM;
  const fanH = RADIUS * (1 - Math.cos(half)) + ITEM;
  const pivotX = fanW / 2;
  const pivotY = ITEM / 2 + RADIUS;

  return (
    <Animated.View onTouchEnd={skip} accessibilityLabel="Fast Food League" style={[StyleSheet.absoluteFill, styles.panel, panel]}>
      <View style={{ width: fanW, height: fanH }}>
        {FAN.map((src, i) => {
          const deg = -SPREAD / 2 + i * step;
          const rad = (deg * Math.PI) / 180;
          return (
            <FanItem
              key={i}
              src={src}
              clock={clock}
              start={reduce ? R_POP_START : FAN_START + i * POP_STAGGER}
              reduce={reduce}
              deg={deg}
              left={pivotX + RADIUS * Math.sin(rad) - ITEM / 2}
              top={pivotY - RADIUS * Math.cos(rad) - ITEM / 2}
              onLoad={loaded}
            />
          );
        })}
      </View>
      <View style={{ width: LOGO_W, height: LOGO_H }}>
        {LOGO.map((src, i) => (
          <LogoLine key={i} src={src} clock={clock} index={i} reduce={reduce} onLoad={loaded} />
        ))}
      </View>
    </Animated.View>
  );
}

function FanItem({ src, clock, start, reduce, deg, left, top, onLoad }: {
  src: ImageSourcePropType; clock: SharedValue<number>; start: number; reduce: boolean; deg: number; left: number; top: number; onLoad: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const v = reduce ? seg(clock.value, start, R_POP) : seg(clock.value, start, POP, popEase);
    return {
      opacity: reduce ? v : Math.min(1, v * 4),
      transform: [{ rotate: `${deg * 0.6}deg` }, { scale: reduce ? 1 : 0.2 + 0.8 * v }],
    };
  });
  return <Animated.Image source={src} resizeMode="contain" onLoad={onLoad} style={[styles.item, { left, top }, style]} />;
}

function LogoLine({ src, clock, index, reduce, onLoad }: {
  src: ImageSourcePropType; clock: SharedValue<number>; index: number; reduce: boolean; onLoad: () => void;
}) {
  const style = useAnimatedStyle(() => {
    if (reduce) return { opacity: seg(clock.value, 0, FADE), transform: [{ translateX: 0 }, { translateY: 0 }] };
    const v = seg(clock.value, LINE_START + index * LINE_STAGGER, LINE_IN, arrive);
    // FAST streaks in sideways; FOOD and LEAGUE settle up into place under it.
    return {
      opacity: v,
      transform: [{ translateX: index === 0 ? -64 * (1 - v) : 0 }, { translateY: index === 0 ? 0 : 20 * (1 - v) }],
    };
  });
  return <Animated.Image source={src} resizeMode="contain" onLoad={onLoad} style={[StyleSheet.absoluteFill, { width: LOGO_W, height: LOGO_H }, style]} />;
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.highlight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    zIndex: 100,
  },
  item: {
    position: 'absolute',
    width: ITEM,
    height: ITEM,
  },
});
