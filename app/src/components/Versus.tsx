import { ChevronLeft } from '@/components/icons';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { POWER_DAY } from '@/data/rules';
import type { Profile } from '@/data/types';
import { haptic } from '@/lib/haptics';
import { colors, fonts, radius, space, type } from '@/theme/tokens';
import { PowerBolt, PowerDayText } from './PowerDayText';
import { Button, IconButton } from './ui';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** `name` feeds the avatar initial; `label` is the big name line ("You", "Jake", "@grease_lord"). */
type VsSide = { profile: Profile; name: string; label: string; wins: number; losses: number };

// Entrance timeline in ms. One clock runs 0 → END on the UI thread; every
// animated style below reads it, so skipping is just jumping the clock to END.
const T = {
  slide: 320,
  crackAt: 340,
  crackSeg: 70,
  meAt: 840,
  rivalAt: 940,
  drop: 480,
  vsAt: 1180,
  vs: 360,
  shakeAt: 1320,
  shake: 260,
  cardAt: 1500,
  card: 380,
  termsAt: 1700,
  terms: 300,
  buttonAt: 1750,
  button: 350,
  loopsAt: 1900,
} as const;
const END = T.buttonAt + T.button; // 2100
/** How long an accepted challenge rests on the finished scene before leaving. */
const DONE_HOLD_MS = 1600;

// Jagged crack: 8 points, 7 straight segments, as fractions of the split's width/height.
const CRACK = [
  [0.52, 0],
  [0.45, 0.14],
  [0.56, 0.27],
  [0.46, 0.41],
  [0.56, 0.56],
  [0.45, 0.72],
  [0.55, 0.87],
  [0.5, 1],
] as const;
// VS sits on the crack between the two profiles.
const VS_Y = 0.34;

/** The crack's x (as a fraction) at height fraction y. */
function crackX(y: number) {
  const i = Math.max(1, CRACK.findIndex(([, py]) => py >= y));
  const [x0, y0] = CRACK[i - 1];
  const [x1, y1] = CRACK[i];
  return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
}
const VS_X = crackX(VS_Y);
const VS_SIZE = 64;

const outCubic = Easing.out(Easing.cubic);
const bounce = Easing.out(Easing.back(1.4));
const slam = Easing.out(Easing.back(1.8));

// Only publish changes during this step, so inactive styles and SVG props
// don't keep allocating objects and sending identical updates to native.
function useStep(t: SharedValue<number>, at: number, duration: number) {
  return useDerivedValue(() => Math.min(1, Math.max(0, (t.value - at) / duration)));
}

function useRise(t: SharedValue<number>, at: number, duration: number, distance: number) {
  const progress = useStep(t, at, duration);
  return useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: distance * (1 - outCubic(progress.value)) }],
  }));
}

/**
 * Rivalry challenge as a 1v1 versus screen. Plays a ~2.1 s entrance once per
 * mount (halves slide in, crack draws, profiles drop, VS slams, card rises),
 * then loops the Power Day shimmer. A tap anywhere skips to the end; Reduce
 * Motion shows the end state with no movement.
 */
export function Versus({
  me,
  rival,
  terms,
  onBack,
  onChallenge,
  onDone,
}: {
  me: VsSide;
  rival: VsSide;
  terms: string;
  onBack: () => void;
  /** Sending a challenge: ends on a Challenge button. */
  onChallenge?: () => void;
  /** An accepted challenge: no button; after the intro and a short hold, or a tap, this runs. */
  onDone?: () => void;
}) {
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const [size, setSize] = useState({ w: 0, h: 0 });

  const t = useSharedValue(reduce ? END : 0);
  const skipped = useSharedValue(reduce);
  const ready = size.w > 0;

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
  }, []);

  // Start once the split is measured, so the crack is drawn at its real size.
  useEffect(() => {
    if (reduce || !ready) return;
    t.set(withTiming(END, { duration: END - t.get(), easing: Easing.linear }));
    return () => cancelAnimation(t);
    // `ready` only flips once, so later re-measures never restart the clock.
  }, [reduce, ready, t]);

  // Accepted: hold on the finished scene, then move on by itself.
  const [ended, setEnded] = useState(reduce);
  useAnimatedReaction(
    () => t.value >= END,
    (now, prev) => {
      if (now && !prev) scheduleOnRN(setEnded, true);
    },
  );
  useEffect(() => {
    if (!ended || !onDone) return;
    const id = setTimeout(onDone, DONE_HOLD_MS);
    return () => clearTimeout(id);
  }, [ended, onDone]);

  // Skipping past the landing must not trigger the haptic.
  useAnimatedReaction(
    () => t.value >= T.shakeAt,
    (now, prev) => {
      if (now && prev === false && !skipped.value) scheduleOnRN(haptic.slam);
    },
  );
  const shake = useStep(t, T.shakeAt, T.shake);
  const shakeStyle = useAnimatedStyle(() => {
    const p = shake.value;
    return { transform: [{ translateX: 6 * Math.sin(p * Math.PI * 4) * (1 - p) }] };
  });
  const slide = useStep(t, 0, T.slide);
  const backStyle = useAnimatedStyle(() => ({ opacity: slide.value }));
  const vs = useStep(t, T.vsAt, T.vs);
  const vsStyle = useAnimatedStyle(() => {
    const p = vs.value;
    const e = slam(p);
    return {
      opacity: Math.min(1, p * 2.5),
      transform: [{ scale: 3.2 - 2.2 * e }, { rotate: `${-30 + 22 * e}deg` }],
    };
  });
  const cardStyle = useRise(t, T.cardAt, T.card, 80);
  const termsProgress = useStep(t, T.termsAt, T.terms);
  const termsStyle = useAnimatedStyle(() => ({ opacity: termsProgress.value }));
  const buttonStyle = useRise(t, T.buttonAt, T.button, 40);

  const body = `Winner earns ${POWER_DAY.win}x points for a day. Loser gets ${POWER_DAY.lose}x.`;
  const { w, h } = size;
  const { edge, segments } = useMemo(() => {
    const points = CRACK.map(([x, y]) => [x * w, y * h] as const);
    return {
      edge: points.map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
      segments: points.slice(1).map(([x2, y2], i) => {
        const [x1, y1] = points[i];
        return { x1, y1, x2, y2, len: Math.hypot(x2 - x1, y2 - y1) };
      }),
    };
  }, [w, h]);

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.root, shakeStyle]}>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <View
            onLayout={onLayout}
            style={[styles.split, { minHeight: screenH * 0.6, paddingTop: insets.top + space.sm + 84 }]}
          >
            {ready ? (
              <>
                <Half w={w} h={h} edge={edge} slide={slide} left />
                <Half w={w} h={h} edge={edge} slide={slide} left={false} />
                <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
                  {segments.map((segment, i) => (
                    <CrackSegment key={i} i={i} {...segment} t={t} />
                  ))}
                </Svg>
              </>
            ) : null}

            <View style={styles.sides}>
              <Side side={me} mine t={t} />
              <Side side={rival} mine={false} t={t} />
            </View>

            {ready ? (
              <Animated.View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[styles.vsWrap, { top: h * VS_Y - VS_SIZE / 2, left: VS_X * w - VS_SIZE }, vsStyle]}
              >
                <VsMark />
              </Animated.View>
            ) : null}
          </View>

          <Animated.View
            style={[styles.card, cardStyle]}
            accessible
            accessibilityLabel={`Winner takes a ${POWER_DAY.win}x Power Day. ${body}`}
          >
            <Text style={styles.cardKicker}>WINNER TAKES</Text>
            <Headline t={t} />
            <Text style={styles.cardBody}>{body}</Text>
          </Animated.View>

          <Animated.Text style={[type.bodySmall, styles.terms, termsStyle]}>{terms}</Animated.Text>
        </ScrollView>

        {onChallenge ? (
          <Animated.View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }, buttonStyle]}>
            <Button label={`CHALLENGE ${rival.label.toUpperCase()}`} onPress={onChallenge} />
          </Animated.View>
        ) : null}
        {onDone && ended ? (
          <Pressable style={StyleSheet.absoluteFill} onPress={onDone} accessibilityRole="button" accessibilityLabel="Go to the rivalry" />
        ) : null}

        <Animated.View style={[styles.back, { top: insets.top + space.sm }, backStyle]}>
          <IconButton icon={ChevronLeft} label="Back" onPress={onBack} tint={colors.surface} fill={colors.chromeOnRed} />
        </Animated.View>
        {!reduce ? <SkipIntro t={t} skipped={skipped} /> : null}
      </Animated.View>
    </View>
  );
}

// Keep the two React updates local to the elements that actually change.
function SkipIntro({ t, skipped }: { t: SharedValue<number>; skipped: SharedValue<boolean> }) {
  const [done, setDone] = useState(false);
  useAnimatedReaction(
    () => t.value >= END,
    (now, prev) => {
      if (now && !prev && !skipped.value) scheduleOnRN(setDone, true);
    },
  );
  if (done) return null;
  function skip() {
    skipped.set(true);
    t.set(END);
    setDone(true);
  }
  return <Pressable style={StyleSheet.absoluteFill} onPress={skip} accessibilityRole="button" accessibilityLabel="Skip intro" />;
}

function Headline({ t }: { t: SharedValue<number> }) {
  const reduce = useReducedMotion();
  const [loops, setLoops] = useState(false);
  useAnimatedReaction(
    () => t.value >= T.loopsAt,
    (now, prev) => {
      if (now && !prev && !reduce) scheduleOnRN(setLoops, true);
    },
  );
  return (
    <View style={styles.cardHeadline}>
      <PowerBolt
        play={loops}
        peak={1.18}
        periodMs={1600}
        size={28}
        color={colors.fireMustard}
        fill={colors.fireMustard}
        strokeWidth={2}
      />
      <PowerDayText style={styles.cardTitle} label={`${POWER_DAY.win}x POWER DAY`} intro={false} play={loops} restMs={0} />
    </View>
  );
}

function Half({
  w,
  h,
  edge,
  slide,
  left,
}: {
  w: number;
  h: number;
  edge: string;
  slide: SharedValue<number>;
  left: boolean;
}) {
  const x = left ? 0 : w;
  const offset = left ? -w : w;
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: offset * (1 - outCubic(slide.value)) }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width={w} height={h}>
        <Path d={`M${x},0 ${edge} L${x},${h} Z`} fill={left ? colors.vsLeft : colors.vsRight} />
      </Svg>
    </Animated.View>
  );
}

const AnimatedLine = Animated.createAnimatedComponent(Line);

/** One crack segment, drawn start → end by sliding its dash offset. */
function CrackSegment({
  i,
  len,
  x1,
  y1,
  x2,
  y2,
  t,
}: {
  i: number;
  len: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  t: SharedValue<number>;
}) {
  const progress = useStep(t, T.crackAt + i * T.crackSeg, T.crackSeg);
  const animatedProps = useAnimatedProps(() => {
    const p = progress.value;
    // Hidden until it starts, or the round caps would show as dots.
    return { strokeDashoffset: len * (1 - p), strokeOpacity: p > 0 ? 1 : 0 };
  });
  return (
    <AnimatedLine
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={colors.fireMustard}
      strokeWidth={5}
      strokeLinecap="round"
      strokeDasharray={[len, len]}
      animatedProps={animatedProps}
    />
  );
}

// Eight offset copies behind the fill draw a solid outline around the letters.
const OUTLINE = [-2.5, 0, 2.5].flatMap((x) => [-2.5, 0, 2.5].map((y) => [x, y] as const)).filter(([x, y]) => x || y);

const VsMark = memo(function VsMark() {
  return (
    <View>
      <Text style={[styles.vs, styles.vsShadow]}>VS</Text>
      {OUTLINE.map(([x, y]) => (
        <Text key={`${x},${y}`} style={[styles.vs, styles.vsOutline, { transform: [{ translateX: x }, { translateY: y }] }]}>
          VS
        </Text>
      ))}
      <Text style={styles.vs}>VS</Text>
    </View>
  );
});

function Side({ side, mine, t }: { side: VsSide; mine: boolean; t: SharedValue<number> }) {
  const progress = useStep(t, mine ? T.meAt : T.rivalAt, T.drop);
  const offset = mine ? -420 : 520;
  const style = useAnimatedStyle(() => ({
    opacity: progress.value > 0 ? 1 : 0,
    transform: [{ translateY: offset * (1 - bounce(progress.value)) }],
  }));
  const { profile, name, label, wins, losses } = side;
  const ink = mine ? styles.dark : styles.light;
  return (
    <Animated.View
      style={[styles.side, !mine && styles.rivalCol, style]}
      accessible
      accessibilityLabel={`${label}${profile.title ? `, ${profile.title}` : ''}. ${profile.totalPoints} points. ${wins} and ${losses} in rivalries.`}
    >
      <View style={[styles.avatar, mine ? styles.avatarMe : styles.avatarRival]}>
        <Text style={[styles.initial, mine ? styles.light : styles.dark]}>
          {name.replace(/^@/, '').charAt(0).toUpperCase()}
        </Text>
      </View>
      <Text style={[styles.name, ink]} numberOfLines={1} adjustsFontSizeToFit>
        {label.toUpperCase()}
      </Text>
      {profile.title ? (
        <View style={[styles.chip, mine ? styles.chipMe : styles.chipRival]}>
          <Text style={styles.chipText} numberOfLines={1}>
            {profile.title.toUpperCase()}
          </Text>
        </View>
      ) : null}
      <Text style={[styles.stat, ink, styles.points]}>{profile.totalPoints} pts</Text>
      <Text style={[styles.stat, ink]}>
        {wins}-{losses} rivalries
      </Text>
    </Animated.View>
  );
}

const AVATAR = 96;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: space.lg },
  split: { paddingBottom: 72 },
  sides: { flexDirection: 'row', paddingHorizontal: space.md },
  dark: { color: colors.text },
  light: { color: colors.surface },
  points: { marginTop: space.md },
  chipMe: { backgroundColor: colors.surface },
  chipRival: { backgroundColor: colors.fireMustard },
  rivalCol: { paddingTop: 84 },
  side: { flex: 1, alignItems: 'center' },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMe: { backgroundColor: colors.vsRight, borderColor: colors.surface },
  avatarRival: { backgroundColor: colors.highlight, borderColor: colors.fireRed },
  initial: { fontFamily: fonts.heading, fontSize: 42, lineHeight: 50 },
  name: { fontFamily: fonts.heading, fontSize: 32, lineHeight: 38, letterSpacing: -1, marginTop: space.md },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 1,
    marginTop: space.sm,
    maxWidth: '100%',
  },
  chipText: { fontFamily: fonts.heading, fontSize: 11, lineHeight: 14, color: colors.text },
  stat: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 24 },
  vsWrap: { position: 'absolute', width: VS_SIZE * 2, alignItems: 'center' },
  vs: {
    fontFamily: fonts.heading,
    fontSize: VS_SIZE,
    lineHeight: VS_SIZE + 8,
    letterSpacing: -3,
    color: colors.fireMustard,
  },
  vsOutline: { position: 'absolute', color: colors.vsRight },
  vsShadow: { position: 'absolute', color: colors.vsRight, transform: [{ translateX: 4 }, { translateY: 5 }] },
  back: { position: 'absolute', left: space.screen - 4 },
  card: {
    backgroundColor: colors.text,
    borderRadius: radius.hero,
    borderWidth: 3,
    borderColor: colors.fireMustard,
    marginHorizontal: space.lg,
    // Overlaps the bottom of the split.
    marginTop: -40,
    padding: space.xl,
    gap: space.xs,
    // Keeps the Power Day embers inside the card.
    overflow: 'hidden',
  },
  cardKicker: { ...type.label, color: colors.receiptRule, letterSpacing: 0.5 },
  cardHeadline: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs },
  cardTitle: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 36, letterSpacing: -1, color: colors.surface },
  cardBody: { ...type.body, fontSize: 14, lineHeight: 21, color: colors.surface, marginTop: space.xs },
  terms: { textAlign: 'center', marginTop: space.xxl + space.lg },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, backgroundColor: colors.bg },
});
