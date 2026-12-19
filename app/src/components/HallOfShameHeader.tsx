import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
    Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { space } from '@/theme/tokens';
import { TitleWord, useIntroOnce, useIntroPending } from './TitleArt';

// "Hall of [SHAME stamp] [fries]", recreated from the Stamp of Shame motion study
// (Hall-of-Shame.html, option 2). Everything is drawn in that file's 624 x 150 viewBox.
const VIEW_W = 624;
const VIEW_H = 150;

// "Hall of" keeps the app's display title (JetBrains Mono Bold 32, -1 letter spacing):
// the reference sets 60-unit type, so one viewBox unit is 32/60 px at full size.
// Matches ScreenTitle's display text (32 px).
const TITLE_PX = 32;
const MAX_SCALE = TITLE_PX / 60;
// Same 56 px row as ScreenTitle, with the baseline where its text baseline sits.
const ROW_TOP = 22;
const ROW_H = 105;


// The reference's SHAME lettering, outline and fries, unchanged. Our "Hall of" runs
// 9 units wider than the reference's, so both shift right by 9 to keep its gap.
const SHIFT = 9;
const STAMP_RED = '#c7150c';
const INK = '#100e09';
const SHAME = [
  { x: 0, d: 'M1227 1446V1130Q1104 1185 987.0 1213.0Q870 1241 766 1241Q628 1241 562.0 1203.0Q496 1165 496 1085Q496 1025 540.5 991.5Q585 958 702 934L866 901Q1115 851 1220.0 749.0Q1325 647 1325 459Q1325 212 1178.5 91.5Q1032 -29 731 -29Q589 -29 446.0 -2.0Q303 25 160 78V403Q303 327 436.5 288.5Q570 250 694 250Q820 250 887.0 292.0Q954 334 954 412Q954 482 908.5 520.0Q863 558 727 588L578 621Q354 669 250.5 774.0Q147 879 147 1057Q147 1280 291.0 1400.0Q435 1520 705 1520Q828 1520 958.0 1501.5Q1088 1483 1227 1446Z' },
  { x: 1390, d: 'M188 1493H573V924H1141V1493H1526V0H1141V633H573V0H188Z' },
  { x: 3019, d: 'M1094 272H492L397 0H10L563 1493H1022L1575 0H1188ZM588 549H997L793 1143Z' },
  { x: 4519, d: 'M188 1493H678L1018 694L1360 1493H1849V0H1485V1092L1141 287H897L553 1092V0H188Z' },
  { x: 6472, d: 'M188 1493H1227V1202H573V924H1188V633H573V291H1249V0H188Z' },
];

// Animation, straight from the reference's keyframes. CSS animations ease every
// segment with the default `ease` curve.
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);
// .stamp { animation: stamp .46s both; transform-origin: 386px 73px }
// 0% opacity 0, scale 1.32 / 44% opacity 1, scale .96 / 70% scale 1.025 / 100% scale 1
const STAMP_MS = 460;
const STAMP_ORIGIN = { x: 386 + SHIFT, y: 73 };
// .fries { animation: hop .47s .17s both } / 40% translateY(-8px) / 75% translateY(2px)
const HOP_MS = 470;
const HOP_DELAY = 170;

const seg = (from: number, to: number, total: number) => ({ duration: (to - from) * total, easing: EASE });

/** Leaderboard title: "Hall of" plus the SHAME stamp slamming down and the fries flinching. */
export function HallOfShameHeader() {
  const { width } = useWindowDimensions();
  const s = Math.min(MAX_SCALE, (width - 2 * space.screen) / VIEW_W);
  const w = VIEW_W * s;
  const h = VIEW_H * s;

  const pending = useIntroPending('board');
  const opacity = useSharedValue(pending ? 0 : 1);
  const scale = useSharedValue(pending ? 1.32 : 1);
  const hop = useSharedValue(0);
  useIntroOnce(
    'board',
    () => {
      opacity.set(withTiming(1, seg(0, 0.44, STAMP_MS)));
      scale.set(withSequence(
        withTiming(0.96, seg(0, 0.44, STAMP_MS)),
        withTiming(1.025, seg(0.44, 0.7, STAMP_MS)),
        withTiming(1, seg(0.7, 1, STAMP_MS)),
      ));
      hop.set(withDelay(HOP_DELAY, withSequence(
        withTiming(-8, seg(0, 0.4, HOP_MS)),
        withTiming(2, seg(0.4, 0.75, HOP_MS)),
        withTiming(0, seg(0.75, 1, HOP_MS)),
      )));
    },
    () => {
      opacity.set(1);
      scale.set(1);
      hop.set(0);
    },
  );

  const stampStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));
  const friesStyle = useAnimatedStyle(() => ({ transform: [{ translateY: hop.value * s }] }));

  // Each layer is the full viewBox, so the reference's coordinates line up across them.
  const layer = { width: w, height: h, top: -ROW_TOP * s };
  return (
    <View
      style={[styles.row, { width: w, height: ROW_H * s }]}
      accessible
      accessibilityRole="header"
      accessibilityLabel="Hall of Shame"
    >
      <Svg width={w} height={h} style={[styles.layer, layer]} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
        <TitleWord word="Hall of" x={0} y={96} size={60} tracking={-60 / TITLE_PX} />
      </Svg>

      <Animated.View
        pointerEvents="none"
        style={[styles.layer, layer, { transformOrigin: [STAMP_ORIGIN.x * s, STAMP_ORIGIN.y * s, 0] }, stampStyle]}
      >
        <Svg width={w} height={h} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
          <G transform={`translate(${SHIFT} 0) rotate(-5 381 73)`} fill={STAMP_RED}>
            <Rect x={252} y={29} width={251} height={88} fill="none" stroke={STAMP_RED} strokeWidth={6} rx={9} />
            <G transform="translate(266 99) scale(0.028641150783457487 -0.034)">
              {SHAME.map((g) => <Path key={g.x} transform={`translate(${g.x})`} d={g.d} />)}
            </G>
          </G>
        </Svg>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[styles.layer, layer, friesStyle]}>
        <Svg width={w} height={h} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
          <G
            transform={`translate(${566 + SHIFT} 76) rotate(9)`}
            stroke={INK}
            strokeWidth={5}
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <Path fill="#ffbe2a" d="M-30 4L-44 -40L-31 -44L-20 -24L-23 -53L-8 -54L-5 -22L3 -61L18 -58L13 -25L25 -49L39 -44L22 9Z" />
            <Path fill="#eb4736" d="M-41 -12Q0 9 39 -12L29 45H-30Z" />
            <Path fill="none" d="M-10 13v5m19 -5v5M-7 31q7 -6 14 0" />
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Same footprint as ScreenTitle (56 px tall, 20 px below), so nothing under it moves.
  row: { marginBottom: space.xl },
  layer: { position: 'absolute', left: 0 },
});
