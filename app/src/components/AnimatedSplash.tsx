import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from 'react-native';
import { colors, space } from '@/theme/tokens';

/*
 * Launch sequence, played once per cold start over the first real screen.
 *
 *   0 ms     mustard fill rises from the bottom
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
const FILL = 520;
const LINE_IN = 340;
const LINE_STAGGER = 90;
const FAN_START = 520;
const POP_STAGGER = 65;
const HOLD = 260;
const EXIT = 380;

const arrive = Easing.bezier(0.16, 1, 0.3, 1);
const leave = Easing.bezier(0.7, 0, 0.84, 0);

export function AnimatedSplash({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const { height } = useWindowDimensions();
  const [reduce, setReduce] = useState<boolean | null>(null);

  const rise = useState(() => new Animated.Value(height))[0]; // panel translateY
  const fade = useState(() => new Animated.Value(0))[0]; // panel opacity (reduce-motion path)
  const lines = useState(() => LOGO.map(() => new Animated.Value(0)))[0];
  const pops = useState(() => FAN.map(() => new Animated.Value(0)))[0];

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduce)
      .catch(() => setReduce(false));
  }, []);

  useEffect(() => {
    if (reduce === null) return;

    const pop = (v: Animated.Value) =>
      // Fixed-length pop with a small overshoot: reads as a pop, never a wobble, and keeps the splash short.
      Animated.timing(v, {
        toValue: 1,
        duration: POP,
        easing: Easing.bezier(0.34, 1.5, 0.64, 1),
        useNativeDriver: true,
      });

    const entrance = reduce
      ? Animated.parallel([
          Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }),
          ...lines.map((v) => Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true })),
          ...pops.map((v) => Animated.timing(v, { toValue: 1, duration: 260, delay: 120, useNativeDriver: true })),
        ])
      : Animated.parallel([
          Animated.timing(rise, { toValue: 0, duration: FILL, easing: arrive, useNativeDriver: true }),
          Animated.sequence([
            Animated.delay(120),
            Animated.stagger(
              LINE_STAGGER,
              lines.map((v) =>
                Animated.timing(v, { toValue: 1, duration: LINE_IN, easing: arrive, useNativeDriver: true }),
              ),
            ),
          ]),
          Animated.sequence([Animated.delay(FAN_START), Animated.stagger(POP_STAGGER, pops.map(pop))]),
        ]);

    const exit = reduce
      ? Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true })
      : Animated.timing(rise, { toValue: -height, duration: EXIT, easing: leave, useNativeDriver: true });

    if (reduce) rise.setValue(0);
    else fade.setValue(1);

    // The screen underneath starts its entrance the moment the panel starts to leave.
    let cancelled = false;
    const run = Animated.sequence([entrance, Animated.delay(HOLD)]);
    run.start(({ finished }) => {
      if (!finished || cancelled) return;
      onReveal();
      exit.start(({ finished: done }) => done && !cancelled && onDone());
    });
    return () => {
      cancelled = true;
      run.stop();
      exit.stop();
    };
  }, [reduce, height, rise, fade, lines, pops, onReveal, onDone]);

  // Same yellow as the native splash, so launch flows straight into the animation.
  if (reduce === null) return <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.highlight }]} />;

  const step = SPREAD / (FAN.length - 1);
  const half = ((SPREAD / 2) * Math.PI) / 180;
  const fanW = 2 * RADIUS * Math.sin(half) + ITEM;
  const fanH = RADIUS * (1 - Math.cos(half)) + ITEM;
  const pivotX = fanW / 2;
  const pivotY = ITEM / 2 + RADIUS;

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLabel="Fast Food League"
      style={[StyleSheet.absoluteFill, styles.panel, { opacity: fade, transform: [{ translateY: rise }] }]}
    >
      <View style={{ width: fanW, height: fanH }}>
        {FAN.map((src, i) => {
          const deg = -SPREAD / 2 + i * step;
          const rad = (deg * Math.PI) / 180;
          const v = pops[i];
          return (
            <Animated.Image
              key={i}
              source={src}
              resizeMode="contain"
              style={[
                styles.item,
                {
                  left: pivotX + RADIUS * Math.sin(rad) - ITEM / 2,
                  top: pivotY - RADIUS * Math.cos(rad) - ITEM / 2,
                  opacity: v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
                  transform: [
                    { rotate: `${deg * 0.6}deg` },
                    { scale: reduce ? 1 : v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
                  ],
                },
              ]}
            />
          );
        })}
      </View>

      <View style={{ width: LOGO_W, height: LOGO_H }}>
        {LOGO.map((src, i) => {
          const v = lines[i];
          // FAST streaks in sideways; FOOD and LEAGUE settle up into place under it.
          const move = reduce
            ? []
            : i === 0
              ? [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-64, 0] }) }]
              : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }];
          return (
            <Animated.Image
              key={i}
              source={src}
              resizeMode="contain"
              style={[StyleSheet.absoluteFill, { width: LOGO_W, height: LOGO_H, opacity: v, transform: move }]}
            />
          );
        })}
      </View>
    </Animated.View>
  );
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
