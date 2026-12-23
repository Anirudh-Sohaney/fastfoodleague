import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useStore } from '@/data/store';
import { syncReminder } from '@/lib/reminder';
import { colors, fonts } from '@/theme/tokens';
import { useTabClearance } from './Screen';

type Award = { from: number; points: number; chain: string };
const Reveal = createContext<(award: Award) => void>(() => {});
const LoggedChain = createContext<string | null>(null);
export const usePointsReveal = () => useContext(Reveal);
export const useLoggedChain = () => useContext(LoggedChain);

// The overlay spans navigation so the real Block can settle under the count.
export function PointsRevealProvider({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [award, setAward] = useState<Award | null>(null);
  const finish = useCallback(() => setAward(null), []);
  return (
    <Reveal.Provider value={setAward}>
      <LoggedChain.Provider value={award?.chain ?? null}>
        {children}
        {award && <Tally reduced={reduced} award={award} onDone={finish} />}
      </LoggedChain.Provider>
    </Reveal.Provider>
  );
}

function Tally({ award, onDone, reduced }: { reduced: boolean; award: Award; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const clearance = useTabClearance();
  const { reminder } = useStore();
  // Timeline markers: 0 starts the zoom, 1 holds for ticks, 2 settles, 3 reveals the feed.
  const [bounce] = useState(() => new Animated.Value(0));
  const [motion] = useState(() => new Animated.Value(0));
  const [value, setValue] = useState(award.from);
  const skip = useRef(() => {});
  const target = award.from + award.points;
  const length = String(target).length;
  const size = Math.min(150, width * 0.36, width * 1.32 / length);
  const diameter = Math.ceil(Math.hypot(width, height)) + 4;
  // Same center as the selected storefront between the toolbar and visits sheet.
  const offset = (insets.top + 64 - clearance - Math.min(320, height * 0.36) / 2) / 2;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let navigationTimer: ReturnType<typeof setTimeout>;
    let returned = false;
    let final = false;
    let finished = false;
    const returnToFeed = () => {
      if (returned) return;
      returned = true;
      router.dismissTo('/feed');
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      motion.stopAnimation();
      onDone();
      void syncReminder(reminder, true);
    };
    const animate = (toValue: number, duration: number, complete: () => void) => {
      Animated.timing(motion, {
        toValue, duration, easing: Easing.linear, useNativeDriver: true,
      }).start(result => { if (result.finished) complete(); });
    };
    const land = (fast: boolean) => {
      final = true;
      clearTimeout(navigationTimer);
      bounce.setValue(0);
      clearTimeout(timer);
      motion.stopAnimation();
      setValue(target);
      motion.setValue(fast || reduced ? 2 : 1);
      returnToFeed();
      if (!fast && !reduced) animate(2, 405, () => {});
      timer = setTimeout(() => {
        if (reduced) finish();
        else animate(3, fast ? 320 : 715, finish);
      }, fast ? 360 : 625);
    };
    skip.current = () => final ? finish() : land(true);
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      skip.current();
      return true;
    });

    let step = 0;
    function tick() {
      if (final || finished) return;
      const delay = 35 + 160 * (1 - step / award.points) ** 3;
      timer = setTimeout(() => {
        step++;
        if (step >= award.points) return land(false);
        setValue(award.from + step);
        bounce.setValue(1);
        Animated.timing(bounce, {
          toValue: 0, duration: Math.min(105, delay * .76), easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }).start();
        tick();
      }, delay);
    }
    if (reduced || award.points <= 0) land(true);
    else {
      // Dismiss the scanner only once the yellow layer is fully opaque.
      animate(1, 525, tick);
      navigationTimer = setTimeout(returnToFeed, 300);
    }
    return () => {
      finished = true;
      clearTimeout(navigationTimer);
      bounce.stopAnimation();
      back.remove();
      clearTimeout(timer);
      motion.stopAnimation();
    };
  }, [award, bounce, motion, onDone, reduced, reminder, target]);

  const interpolate = (inputRange: number[], outputRange: number[]) =>
    motion.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  const translateY = interpolate([2, 2.18, 2.62, 2.84], [0, offset * .1, offset * .89, offset]);
  const scale = interpolate([0, .39, .65, .85, 1, 1.2, 1.55, 1.8, 2, 2.2, 2.65, 2.84],
    [.39, .39, .87, .99, 1, 1.22, .97, 1.02, 1, .88, .16, .04]);
  return (
    <Pressable style={styles.overlay} onPress={() => skip.current()} accessibilityRole="button"
      accessibilityLabel={`${target} total points. Skip animation`}>
      <Animated.View style={{
        position: 'absolute', width: diameter, height: diameter, borderRadius: diameter / 2,
        backgroundColor: colors.bg, opacity: interpolate([0, .2, .43], [0, 0, 1]),
        transform: [{ translateY }, { scale: interpolate([2, 2.25, 2.68, 2.91], [1, .87, .18, 0]) }],
      }} />
      <Animated.View style={{
        opacity: interpolate([.4, .55, 2.57, 2.79], [0, 1, 1, 0]),
        transform: [{ translateY }, { scale }, { translateY: Animated.multiply(bounce, size * .055) }],
      }}>
        <Text allowFontScaling={false} style={[styles.score, { fontSize: size, letterSpacing: -size * .065 }]}>
          {value}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  score: { fontFamily: fonts.heading, fontVariant: ['tabular-nums'], color: colors.text, includeFontPadding: false },
});
