import { memo } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { neighborhood } from '@/lib/block';
import { blockTerrain } from '@/theme/tokens';

type Town = ReturnType<typeof neighborhood>;
// Size of each piece in the art's units, and the point (ax, ay) where it meets the ground.
type Art = { w: number; h: number; ax: number; ay: number; src: number };
const piece = (w: number, h: number, src: number): Art => ({ w, h, ax: w / 2, ay: h - 34, src });
const scenery = [
  [piece(150, 94, require('../../assets/block/woods.png')), piece(150, 94, require('../../assets/block/woods-night.png'))],
  [piece(150, 103, require('../../assets/block/park.png')), piece(150, 103, require('../../assets/block/park-night.png'))],
  [piece(150, 94, require('../../assets/block/pond.png')), piece(150, 94, require('../../assets/block/pond-night.png'))],
  [piece(150, 94, require('../../assets/block/glen.png')), piece(150, 94, require('../../assets/block/glen-night.png'))],
];
const lamp: Art = { w: 20, h: 48.5, ax: 4.75, ay: 46, src: require('../../assets/block/lamp.png') };
const lampNight: Art = { w: 37.5, h: 58, ax: 9.75, ay: 56, src: require('../../assets/block/lamp-night.png') };

/**
 * Day and night art are both mounted and crossfaded by one shared opacity, so switching
 * modes never swaps an image source (which makes every image reload and flash).
 */
export type DayNight = { day: Animated.AnimatedInterpolation<number>; night: Animated.Value };

export type Prop = { key: string; x: number; y: number; kind: number; size: number; flip: boolean };

// Scenery stands on the ground, so the map draws it with the shops in order of
// ground y: anything nearer the viewer covers what is behind it. Pieces fit
// inside their own diamond so nothing spills onto a street or into the stream.
export function sceneryProps(town: Town) {
  const { left, top, right, bottom, lots } = town;
  const occupied = new Set(lots.map((p) => p.x + ',' + p.y));
  const props: Prop[] = [];
  for (let i = Math.floor(left / 150); i <= Math.ceil(right / 150); i++) {
    for (let j = Math.floor(top / 88); j <= Math.ceil(bottom / 88); j++) {
      const x = i * 150,
        y = j * 88;
      if ((i + j) % 2 !== 0 || occupied.has(x + ',' + y)) continue;
      const variant = (Math.imul(i + 17, 73856093) ^ Math.imul(j + 83, 19349663)) >>> 0;
      // Diamonds that border the stream get a smaller piece pushed away from the bank.
      const bank = Math.abs(Math.abs(88 * x + 150 * y - 150 * 88) - 150 * 88) < 1;
      const away = bank ? Math.sign(88 * x + 150 * y - 150 * 88) : 0;
      const kind = bank ? 3 : [0, 3, 0, 1, 3, 0, 2, 3, 1, 3, 0, 0, 2][variant % 13];
      const size = bank ? 0.6 : 0.66 + (variant % 21) / 100;
      props.push({
        key: i + ',' + j,
        x: x + (variant % 11) - 5 + away * 10,
        y: y + (variant % 7) - 3 + away * 12,
        kind,
        size,
        flip: variant % 2 === 0,
      });
    }
  }
  // One street lamp per shop, on the corner of its lot, clear of the curb.
  lots.forEach((lot, index) => {
    const side = index % 2 ? 1 : -1;
    props.push({ key: 'lamp' + index, x: lot.x + side * 98, y: lot.y + 2, kind: -1, size: 1, flip: side > 0 });
  });
  return props;
}

export const SceneryProp = memo(function SceneryProp({
  prop,
  town,
  unit,
  fade,
}: {
  prop: Prop;
  town: Town;
  unit: number;
  fade: DayNight;
}) {
  const [dayArt, nightArt] = prop.kind < 0 ? [lamp, lampNight] : scenery[prop.kind];
  const draw = (art: Art, opacity: DayNight['day']) => {
    const ax = (prop.flip ? art.w - art.ax : art.ax) * prop.size;
    return (
      <Animated.Image
        accessible={false}
        pointerEvents="none"
        source={art.src}
        style={{
          position: 'absolute',
          left: (prop.x - ax - town.left) * unit,
          top: (prop.y - art.ay * prop.size - town.top) * unit,
          width: art.w * prop.size * unit,
          height: art.h * prop.size * unit,
          opacity,
          transform: [{ scaleX: prop.flip ? -1 : 1 }],
        }}
      />
    );
  };
  return (
    <>
      {draw(dayArt, fade.day)}
      {draw(nightArt, fade.night)}
    </>
  );
});

// Shops sit at the centers of diamonds. Join the edges to build continuous
// streets, leaving one diagonal open for the stream and its crossings.
function streets(town: Town) {
  const edges = new Set<string>();
  for (const { x, y } of town.lots) {
    for (const side of [-1, 1]) {
      const a = x + side * 150;
      for (const end of [-1, 1]) {
        const b = y + end * 88;
        if (side === end && 88 * x + 150 * b === 150 * 88) continue;
        edges.add(`M${a} ${y} L${x} ${b}`);
        // Continue past the water when the opposite bank is still undeveloped.
        if (88 * a + 150 * y === 150 * 88) edges.add(`M${a} ${y} l${side * 92} ${-end * 54}`);
        if (88 * x + 150 * b === 150 * 88) edges.add(`M${x} ${b} l${-side * 92} ${end * 54}`);
      }
    }
  }
  const main = (x: number) => 88 + (x * 88) / 150;
  edges.add(`M${town.left - 60} ${main(town.left - 60)} L${town.right + 60} ${main(town.right + 60)}`);
  return [...edges].join(' ');
}

export const BlockLandscape = memo(function BlockLandscape({
  town,
  unit,
  fade,
}: {
  town: Town;
  unit: number;
  fade: DayNight;
}) {
  const { left, top, right, bottom } = town;
  const tiles: { key: string; style: object }[] = [];
  const roads = streets(town);
  let river = '';
  for (let x = Math.floor(left / 300) * 300; x <= right; x += 300) {
    const y = 88 - (x * 88) / 150;
    river += `M${x} ${y} c105 -10 175 -166 300 -176 `;
  }

  for (let x = Math.floor(left / 600) * 600; x < right; x += 600) {
    for (let y = Math.floor(top / 528) * 528; y < bottom; y += 528) {
      tiles.push({
        key: x + ',' + y,
        style: {
          position: 'absolute',
          left: (x - left) * unit,
          top: (y - top) * unit,
          width: 600 * unit + 0.5,
          height: 528 * unit + 0.5,
        },
      });
    }
  }
  const layer = (mode: 'day' | 'night') => {
    const palette = blockTerrain[mode];
    const ground = mode === 'day' ? require('../../assets/block/day.png') : require('../../assets/block/night.png');
    return (
      // The ground is opaque: day stays put and night fades over it, so nothing shows through mid-fade.
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: mode === 'day' ? 1 : fade.night }]}>
        {tiles.map((t) => (
          <Animated.Image accessible={false} key={t.key} source={ground} style={t.style} />
        ))}
        <Svg
          style={StyleSheet.absoluteFill}
          width="100%"
          height="100%"
          viewBox={`${left} ${top} ${right - left} ${bottom - top}`}
        >
        <Path d={river} fill="none" stroke={palette.bank} strokeWidth={59} strokeLinecap="round" />
        <Path d={river} fill="none" stroke={palette.water} strokeWidth={50} strokeLinecap="round" />
        <Path
          d={river}
          fill="none"
          stroke={palette.glint}
          strokeWidth={3}
          strokeDasharray="12 47 6 20"
          strokeLinecap="round"
        />
        <Path d={roads} stroke={palette.curb} strokeWidth={45} strokeLinecap="round" />
        <Path d={roads} stroke={palette.bank} strokeWidth={41} strokeLinecap="round" />
        <Path d={roads} stroke={palette.road} strokeWidth={29} strokeLinecap="round" />
        <Path d={roads} stroke={palette.marking} strokeWidth={2} strokeDasharray="11 12" />
        </Svg>
      </Animated.View>
    );
  };
  return (
    <>
      {layer('day')}
      {layer('night')}
    </>
  );
});
