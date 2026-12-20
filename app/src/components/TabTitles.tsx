import type { ComponentProps, ReactNode } from 'react';
import { useContext, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { blockColors, space } from '@/theme/tokens';
import { SplashRevealContext } from './SplashReveal';
import { TitleWord, useIntroOnce, useIntroPending } from './TitleArt';

// Rivals uses the original reference coordinates (1.716 pixels per point).
const K = 1.716;
const TITLE = { size: 32 * K, tracking: -K }; // ScreenTitle: 32 pt, -1 letter spacing.
// ScreenTitle's row: 56 pt tall with the text baseline 39.5 pt down.
const ROW_H = 56 * K;
const BASELINE = 39.5 * K;

const INK = '#100e09';
const FRIES = '#ffbe2a';
const CARTON = '#eb4736';
const CREAM = '#fff9df';
const SHINE = '#fff1a4';
const RED = '#ce1109';

// Underlines draw on at the same pace on both tabs: a 200 px dash, out-cubic, 300 ms.
const DASH = 200;

type Canvas = { x: number; y: number; w: number; h: number };
type Frame = {
  /** Points per GIF pixel at the current size. */
  s: number;
  layer: { position: 'absolute'; left: number; top: number; width: number; height: number };
  viewBox: string;
  /** A GIF-space point as a transform origin inside a layer. */
  at: (x: number, y: number) => [number, number, number];
};

/**
 * Lays out a title row like ScreenTitle (art left, `right` control on the right) and
 * shrinks the art when a narrow phone can't fit both.
 */
function useTitleFrame(x0: number, base: number, canvas: Canvas, extent: number, hasRight: boolean) {
  const { width } = useWindowDimensions();
  const [rightW, setRightW] = useState<number | null>(hasRight ? null : 0);
  const avail = width - 2 * space.screen - (rightW ?? 0) - space.md;
  const s = Math.min(1, avail / (extent / K)) / K;
  const frame: Frame = {
    s,
    layer: {
      position: 'absolute',
      left: (canvas.x - x0) * s,
      top: (canvas.y - (base - BASELINE)) * s,
      width: canvas.w * s,
      height: canvas.h * s,
    },
    viewBox: `${canvas.x} ${canvas.y} ${canvas.w} ${canvas.h}`,
    at: (x, y) => [(x - canvas.x) * s, (y - canvas.y) * s, 0],
  };
  return {
    frame,
    // Hidden until the right control is measured, so the art never shows at the wrong size.
    ready: rightW !== null,
    onRightLayout: (e: LayoutChangeEvent) => setRightW(e.nativeEvent.layout.width),
    size: { width: extent * s, height: ROW_H * s },
  };
}

function TitleRow({
  label,
  size,
  ready,
  right,
  onRightLayout,
  children,
}: {
  label: string;
  size: { width: number; height: number };
  ready: boolean;
  right?: ReactNode;
  onRightLayout: (e: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View
        style={[size, { opacity: ready ? 1 : 0 }]}
        accessible
        accessibilityRole="header"
        accessibilityLabel={label}
      >
        {children}
      </View>
      {right ? <View onLayout={onRightLayout}>{right}</View> : null}
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Red marker underline that draws itself left to right. */
function Underline({ d, dash }: { d: string; dash: SharedValue<number> }) {
  const props = useAnimatedProps(() => ({
    strokeDashoffset: dash.value,
    // Hidden until it starts, or the round cap would show as a dot.
    strokeOpacity: dash.value < DASH - 0.5 ? 1 : 0,
  }));
  return (
    <AnimatedPath
      d={d}
      fill="none"
      stroke={RED}
      strokeWidth={6}
      strokeLinecap="round"
      strokeDasharray={[DASH, DASH * 2]}
      animatedProps={props}
    />
  );
}

const drawUnderline = (dash: SharedValue<number>) =>
  dash.set(withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) }));

// The Block uses a 216 × 60 canvas in points. The road follows the same
// 300 ms underline timing as Rivals, with the same arrival and ray keyframes.
const ROAD = 'M5 49 C59 39 102 56 151 48 Q181 43 201 46';
const BLOCK_WIDTH = 216;

export function BlockTitle({ night }: { night: boolean }) {
  const [width, setWidth] = useState(0);
  return (
    <View
      style={styles.block}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="header"
      accessibilityLabel="The Block"
    >
      {width > 0 && <BlockArt night={night} s={Math.min(width / BLOCK_WIDTH, 1)} />}
    </View>
  );
}

function BlockArt({ night, s }: { night: boolean; s: number }) {
  const revealed = useContext(SplashRevealContext);
  const { dash, cross: arrival, rays } = useTitleMotion('feed', revealed);
  const road = useAnimatedStyle(() => ({
    width: `${100 * (1 - dash.value / DASH)}%` as const,
  }));
  const car = useAnimatedStyle(() => ({
    opacity: Math.min(1, arrival.value * 3),
    transform: [
      { translateX: -25 * (1 - arrival.value) * s },
      { translateY: -4 * Math.sin(Math.PI * arrival.value) * s },
      { rotate: `${(arrival.value - 1) * 12}deg` },
      { scale: 0.65 + 0.35 * arrival.value },
    ],
  }));
  const burst = useAnimatedStyle(() => ({
    opacity: rays.value > 0.001 ? 1 : 0,
    transform: [{ scale: rays.value }],
  }));
  const frame: Frame = {
    s,
    layer: { position: 'absolute', left: 0, top: 0, width: BLOCK_WIDTH * s, height: 60 * s },
    viewBox: '0 0 216 60',
    at: (x, y) => [x * s, y * s, 0],
  };

  return (
    <View pointerEvents="none" style={{ width: frame.layer.width, height: frame.layer.height }}>
      <Layer frame={frame}>
        <TitleWord word="The" x={0} y={37} size={32} tracking={-1} fill={night ? CREAM : INK} />
        <TitleWord word="Block" x={66} y={37} size={32} tracking={-1} fill={night ? CREAM : INK} />
      </Layer>
      <Animated.View style={[styles.road, road]}>
        <Layer frame={frame}>
          <Path d={ROAD} stroke={INK} strokeWidth={8.5} fill="none" strokeLinecap="round" />
          <Path d={ROAD} stroke={CREAM} strokeWidth={1.8} fill="none" strokeDasharray={[7, 6]} strokeLinecap="round" />
        </Layer>
      </Animated.View>
      <Layer frame={frame} style={[car, { transformOrigin: frame.at(186, 42) }]}>
        <G stroke={INK} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
          <Path
            fill={FRIES}
            d="M173 26L166 10L172 8L177 17L175 4L182 3L184 15L187 5L193 7L191 19L197 12L202 16L195 27Z"
          />
          <Path d="M179 6L180 14M189 8L188 13" stroke={SHINE} strokeWidth={1.8} />
          <Path fill={CARTON} d="M166 20Q181 26 197 19L196 30L202 31Q206 32 206 38L170 39Z" />
          <Path d="M178 28v1m9-1v1m-7 4q3 3 6 0" fill="none" strokeWidth={2.1} />
          <Circle cx={176} cy={39} r={4.6} fill={CREAM} />
          <Circle cx={197} cy={39} r={4.6} fill={CREAM} />
        </G>
      </Layer>
      <Layer frame={frame} style={[burst, { transformOrigin: frame.at(201, 11) }]}>
        <Path
          d="M200 8l1-5m4 9 5-5m-3 10 6-1"
          stroke={night ? SHINE : RED}
          strokeWidth={2.7}
          fill="none"
          strokeLinecap="round"
        />
      </Layer>
    </View>
  );
}

// ---------- You: a snapshot of the fries mascot ----------

const YOU = { x0: 0, base: BASELINE, extent: 232, canvas: { x: -4, y: -24, w: 250, h: 150 } };

export function YouTitle({ right }: { right: ReactNode }) {
  const { frame, ready, onRightLayout, size } = useTitleFrame(YOU.x0, YOU.base, YOU.canvas, YOU.extent, true);
  const { dash, cross: arrival, rays } = useTitleMotion('you', ready);
  const { s } = frame;
  const photo = useAnimatedStyle(() => ({
    opacity: Math.min(1, arrival.value * 3),
    transform: [
      { translateY: 18 * (1 - arrival.value) * s },
      { rotate: `${-13 + 21 * arrival.value}deg` },
      { scale: 0.5 + 0.5 * arrival.value },
    ],
  }));
  const flash = useAnimatedStyle(() => ({
    opacity: rays.value > 0.001 ? 1 : 0,
    transform: [{ scale: rays.value }],
  }));

  return (
    <TitleRow label="You" size={size} ready={ready} right={right} onRightLayout={onRightLayout}>
      <Layer frame={frame}>
        <TitleWord word="You" x={YOU.x0} y={YOU.base} {...TITLE} />
        <Underline d="M3 85Q46 77 90 83" dash={dash} />
      </Layer>
      <Layer frame={frame} style={[photo, { transformOrigin: frame.at(161, 49) }]}>
        <G transform="translate(161 49)" stroke={INK} strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round">
          <Rect x={-42} y={-47} width={84} height={94} rx={5} fill={CREAM} />
          <Rect x={-33} y={-38} width={66} height={66} rx={2} fill={blockColors.day} strokeWidth={3.5} />
          <Path fill={FRIES} d="M-18 1L-29-23L-21-26L-13-15L-16-34L-7-35L-3-16L2-40L12-38L8-14L17-30L26-26L16 2Z" />
          <Path d="M5-34L2-21M-12-30L-10-22" stroke={SHINE} strokeWidth={3} />
          <Path fill={CARTON} d="M-26-8Q0 3 26-8L20 28H-20Z" />
          <Path d="M-9 6v4M6 9l5-3M-5 17q6 6 12-1" fill="none" strokeWidth={4} />
          <Path d="M-10 37h20" stroke={RED} strokeWidth={4} />
        </G>
      </Layer>
      <Layer frame={frame} style={[flash, { transformOrigin: frame.at(211, 10) }]}>
        <Path d="M209 0l3-12m6 18 10-9m-6 19 12-2" fill="none" stroke={RED} strokeWidth={5} strokeLinecap="round" />
      </Layer>
    </TitleRow>
  );
}

// ---------- Rivals: two fries cross like swords ----------

const RIVALS = { x0: 22, base: 237.5, extent: 336 - 22, canvas: { x: 18, y: 150, w: 327, h: 140 } };
// Each fry swings about its own center from upright to a 45° X; the left one ends on top.
const LEFT = { from: { x: 254, y: 221.5 }, to: { x: 281.42, y: 222.82 }, turn: -45 };
const RIGHT = { from: { x: 314.5, y: 221.5 }, to: { x: 286.18, y: 221.42 }, turn: 45 };
const CSS_EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
const CSS_EASE_IN_OUT = Easing.bezier(0.42, 0, 0.58, 1);
// Rays burst from just above the cross.
const RAYS_ORIGIN = { x: 284.5, y: 187.3 };

function useTitleMotion(key: 'feed' | 'rivals' | 'you', ready: boolean) {
  const pending = useIntroPending(key);
  const dash = useSharedValue(pending ? DASH : 0);
  // Move to the landing point, overshoot slightly, then settle.
  const cross = useSharedValue(pending ? 0 : 1);
  const rays = useSharedValue(pending ? 0 : 1);
  useIntroOnce(
    key,
    () => {
      drawUnderline(dash);
      // Swing in, hold, then clash: open 12% wider and settle back.
      cross.set(withSequence(
        withTiming(1, { duration: 180, easing: CSS_EASE_OUT }),
        withDelay(60, withTiming(1.12, { duration: 90, easing: CSS_EASE_OUT })),
        withTiming(1, { duration: 110, easing: CSS_EASE_IN_OUT }),
      ));
      rays.set(withDelay(225, withSequence(
        withTiming(1.3, { duration: 190, easing: Easing.out(Easing.cubic) }),
        withTiming(1, { duration: 185, easing: Easing.inOut(Easing.quad) }),
      )));
    },
    () => {
      dash.set(0);
      cross.set(1);
      rays.set(1);
    },
    ready,
  );

  return { dash, cross, rays };
}

export function RivalsTitle({ right }: { right?: ReactNode }) {
  const { frame, ready, onRightLayout, size } = useTitleFrame(RIVALS.x0, RIVALS.base, RIVALS.canvas, RIVALS.extent, !!right);
  const { dash, cross, rays } = useTitleMotion('rivals', ready);

  const { s } = frame;
  const leftStyle = useAnimatedStyle(() => swing(LEFT, cross.value, s));
  const rightStyle = useAnimatedStyle(() => swing(RIGHT, cross.value, s));
  const raysStyle = useAnimatedStyle(() => ({
    opacity: rays.value > 0.001 ? 1 : 0,
    transform: [{ scale: rays.value }],
  }));

  return (
    <TitleRow label="Rivals" size={size} ready={ready} right={right} onRightLayout={onRightLayout}>
      <Layer frame={frame}>
        <TitleWord word="Rivals" x={RIVALS.x0} y={RIVALS.base} {...TITLE} />
        <Underline d="M24 255.5Q115 247.5 206 253.5" dash={dash} />
      </Layer>
      <Layer frame={frame} style={[rightStyle, { transformOrigin: frame.at(RIGHT.from.x, RIGHT.from.y) }]}>
        <Fry x={RIGHT.from.x} y={RIGHT.from.y} />
      </Layer>
      <Layer frame={frame} style={[leftStyle, { transformOrigin: frame.at(LEFT.from.x, LEFT.from.y) }]}>
        <Fry x={LEFT.from.x} y={LEFT.from.y} />
      </Layer>
      <Layer frame={frame} style={[raysStyle, { transformOrigin: frame.at(RAYS_ORIGIN.x, RAYS_ORIGIN.y) }]}>
        <Path
          d="M284.5 171.5V185.5M265 177L272 188.5M304 177L297 188.5"
          stroke={RED}
          strokeWidth={5.5}
          strokeLinecap="round"
          fill="none"
        />
      </Layer>
    </TitleRow>
  );
}

function swing(fry: typeof LEFT, p: number, s: number) {
  'worklet';
  return {
    transform: [
      { translateX: (fry.to.x - fry.from.x) * p * s },
      { translateY: (fry.to.y - fry.from.y) * p * s },
      { rotate: `${fry.turn * p}deg` },
    ],
  };
}

/** One upright fry centered on (x, y): chiseled top, shine stripe, ketchup-dipped end. */
function Fry({ x, y }: { x: number; y: number }) {
  return (
    <G transform={`translate(${x} ${y})`} stroke={INK} strokeWidth={4.5} strokeLinejoin="round">
      <Path fill={FRIES} d="M-8.75 -45.5L-2.5 -50.25H4.5L8.75 -47V40H-8.75Z" />
      <Rect x={-5.5} y={-43} width={4} height={68} rx={2} fill={SHINE} stroke="none" />
      <Path fill={CARTON} d="M-9.75 29L-3 26.5L1 31.5L9.75 33V48Q9.75 50.5 7.25 50.5H-7.25Q-9.75 50.5 -9.75 48Z" />
    </G>
  );
}

/** A full-canvas SVG layer; animated layers move as a whole on the UI thread. */
function Layer({
  frame,
  style,
  children,
}: {
  frame: Frame;
  style?: ComponentProps<typeof Animated.View>['style'];
  children: ReactNode;
}) {
  return (
    <Animated.View pointerEvents="none" style={[frame.layer, style]}>
      <Svg width={frame.layer.width} height={frame.layer.height} viewBox={frame.viewBox}>
        {children}
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  block: { flex: 1, height: 56, justifyContent: 'center' },
  road: { position: 'absolute', top: 0, left: 0, bottom: 0, overflow: 'hidden' },
  // Same footprint as ScreenTitle, so nothing below moves.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    marginBottom: space.xl,
  },
});
