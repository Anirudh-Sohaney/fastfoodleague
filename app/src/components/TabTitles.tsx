import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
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
import Svg, { Ellipse, G, Path, Rect } from 'react-native-svg';
import { space } from '@/theme/tokens';
import { TitleWord, useIntroOnce, useIntroPending } from './TitleArt';

// Animated "Feed" and "Rivals" titles, traced from the Feed-Rivals reference GIF.
// All art coordinates are that GIF's pixels (it was drawn at 1.716 px per point), so
// every number below can be checked against the frame it came from.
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

// ---------- Feed: fries holding up a receipt ----------

const FEED = { x0: 18.26, base: 103.5, extent: 316 - 18.26, canvas: { x: 14, y: 18, w: 306, h: 142 } };
// The receipt starts 18 px low, rises 3 px past its spot, then settles.
const RECEIPT_START = 18;

export function FeedTitle({ right }: { right?: ReactNode }) {
  const { frame, ready, onRightLayout, size } = useTitleFrame(FEED.x0, FEED.base, FEED.canvas, FEED.extent, !!right);
  const pending = useIntroPending('feed');
  const dash = useSharedValue(pending ? DASH : 0);
  const hop = useSharedValue(0);
  const receipt = useSharedValue(pending ? RECEIPT_START : 0);
  const ping = useSharedValue(pending ? 0 : 1);
  useIntroOnce(
    'feed',
    () => {
      drawUnderline(dash);
      // The fries bob once: up 6.5 px by 200 ms, back down by 400 ms (a half sine).
      hop.set(withSequence(
        withTiming(-6.5, { duration: 200, easing: Easing.out(Easing.sin) }),
        withTiming(0, { duration: 200, easing: Easing.in(Easing.sin) }),
      ));
      receipt.set(withDelay(90, withSequence(
        withTiming(-3, { duration: 360, easing: Easing.out(Easing.quad) }),
        withDelay(70, withTiming(0, { duration: 100, easing: Easing.inOut(Easing.quad) })),
      )));
      ping.set(withDelay(320, withTiming(1, { duration: 160, easing: Easing.out(Easing.quad) })));
    },
    () => {
      dash.set(0);
      hop.set(0);
      receipt.set(0);
      ping.set(1);
    },
    ready,
  );

  const { s } = frame;
  const friesStyle = useAnimatedStyle(() => ({ transform: [{ translateY: hop.value * s }] }));
  const receiptStyle = useAnimatedStyle(() => ({ transform: [{ translateY: receipt.value * s }] }));
  const pingStyle = useAnimatedStyle(() => ({
    opacity: ping.value > 0.001 ? 1 : 0,
    transform: [{ scale: ping.value }],
  }));

  return (
    <TitleRow label="Feed" size={size} ready={ready} right={right} onRightLayout={onRightLayout}>
      <Layer frame={frame}>
        <TitleWord word="Feed" x={FEED.x0} y={FEED.base} {...TITLE} />
        <Underline d="M23 121.5Q80 113.5 141 119.5" dash={dash} />
      </Layer>
      {/* The fries and carton from the Stamp of Shame art, tilted the other way and smiling. */}
      <Layer frame={frame} style={friesStyle}>
        <G
          transform="translate(217.7 87.7) rotate(-7) scale(0.88)"
          stroke={INK}
          strokeWidth={4.6}
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <Path fill={FRIES} d="M-30 4L-44 -40L-31 -44L-20 -24L-23 -53L-8 -54L-5 -22L3 -61L18 -58L13 -25L25 -49L39 -44L22 9Z" />
          <Path fill={CARTON} d="M-41 -12Q0 9 39 -12L29 45H-30Z" />
          <Path fill="none" d="M-10 13v5m19 -5v5M-7 27q7 6 14 0" />
        </G>
      </Layer>
      <Layer frame={frame} style={receiptStyle}>
        <G stroke={INK} strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round">
          <Path fill={CREAM} d="M249 74L301 85L291 140L286 134L281 139L275 133L270 138L264 132L258 136L252 129L246 128Z" />
          <Path fill="none" d="M261 89L285 95M259 99L274 103M256 111L262 112.5M276 116L282 117.5" />
          <Ellipse cx={246} cy={107} rx={6.8} ry={8.4} fill={CREAM} />
        </G>
      </Layer>
      <Layer frame={frame} style={[pingStyle, { transformOrigin: frame.at(287, 57) }]}>
        <Path d="M290 45L287 59M311 53L301 62" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />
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

export function RivalsTitle({ right }: { right?: ReactNode }) {
  const { frame, ready, onRightLayout, size } = useTitleFrame(RIVALS.x0, RIVALS.base, RIVALS.canvas, RIVALS.extent, !!right);
  const pending = useIntroPending('rivals');
  const dash = useSharedValue(pending ? DASH : 0);
  // 0 = upright, 1 = crossed.
  const cross = useSharedValue(pending ? 0 : 1);
  const rays = useSharedValue(pending ? 0 : 1);
  useIntroOnce(
    'rivals',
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
  // Same footprint as ScreenTitle, so nothing below moves.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    marginBottom: space.xl,
  },
});
