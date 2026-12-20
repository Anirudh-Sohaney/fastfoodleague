import { useIsFocused } from 'expo-router';
import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { BlockLandscape, SceneryProp, sceneryProps, type DayNight } from '@/components/BlockLandscape';
import { BlockCamera } from '@/components/BlockCamera';
import { Press } from '@/components/ui';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { neighborhood, type Stop } from '@/lib/block';
import { chainKey } from '@/lib/chains';
import { colors, outline, radius } from '@/theme/tokens';

const shops = [
  [require('../../assets/block/taco.png'), require('../../assets/block/taco-night.png')],
  [require('../../assets/block/chicken.png'), require('../../assets/block/chicken-night.png')],
  [require('../../assets/block/burger.png'), require('../../assets/block/burger-night.png')],
  [require('../../assets/block/fries.png'), require('../../assets/block/fries-night.png')],
];
const faces = [
  require('../../assets/block/face0.png'),
  require('../../assets/block/face1.png'),
  require('../../assets/block/face2.png'),
  require('../../assets/block/face3.png'),
  require('../../assets/block/face4.png'),
];

function hash(value: string) {
  let n = 0;
  for (const char of value) n = (36 * n + char.charCodeAt(0)) >>> 0;
  return n;
}

export function BlockFace({ id, size }: { id: string; size: number }) {
  return <Image accessible={false} source={faces[hash(id) % faces.length]} style={{ width: size, height: size }} />;
}

function storefront(chain: string) {
  if (/taco|burrito|chipotle/i.test(chain)) return 0;
  if (/chick|kfc|popeyes/i.test(chain)) return 1;
  if (/mcdonald|burger|wendy|in-n-out/i.test(chain)) return 2;
  return 3;
}

function useLoop(duration: number, active: boolean) {
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    progress.setValue(0);
    if (!active) return;
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, duration, progress]);
  return progress;
}

type MapProps = {
  width: number;
  height: number;
  /** 0 = day, 1 = night. Animating it crossfades the art without re-rendering the map. */
  nightness: Animated.Value;
  stops: Stop[];
  /** Shop with the open visits popup, or -1 when none is open. */
  selected: number;
  /** Shop the camera centers on; stays put when the popup closes. */
  focus: number;
  onSelect: (chain: string) => void;
  /** Tap on open ground (not a drag) closes the popup. */
  onDismiss: () => void;
  /** Map height covered by UI drawn on top: the camera centers shops in what is left. */
  coverTop?: number;
  coverBottom?: number;
};

export const BlockMap = memo(function BlockMap(props: MapProps) {
  const { width, height, stops, selected, focus, nightness, onSelect, onDismiss, coverTop = 0, coverBottom = 0 } = props;
  const fade = useMemo<DayNight>(
    () => ({ day: nightness.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), night: nightness }),
    [nightness],
  );
  // A shop can move under the finger for the entire drag. Ignore its release as a tap.
  const dragged = useSharedValue(false);
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const move = focused && !reduced;
  const drive = useLoop(14500, move);
  const bounce = useLoop(3200, move);
  // The first shop's identity seeds the layout, so a respelling never reshuffles the town.
  const seed = stops[0] ? chainKey(stops[0].chain) : '';
  const town = useMemo(() => neighborhood(stops.length, seed), [stops.length, seed]);
  const { lots, left, top, right, bottom } = town;
  const pieces = useMemo(() => sceneryProps(town), [town]);
  // Shops and scenery share one layer, drawn back to front by where they meet the ground.
  const order = useMemo(
    () =>
      [
        ...pieces.map((prop) => ({ y: prop.y, prop, index: -1 })),
        ...lots.map((lot, index) => ({ y: lot.y, prop: null, index })),
      ].sort((a, b) => a.y - b.y),
    [pieces, lots],
  );
  // Scale from a width-shaped frame so a tall full-screen map keeps the same shop size.
  const unit = Math.max(width / 500, Math.min(height, width * 1.2) / 600);
  const target = lots[focus] ?? { x: 0, y: 0 };
  const carX = (x: number) => (x - left - 21) * unit;
  const carY = (x: number) => (88 + (x * 88) / 150 - top - 27) * unit;

  return (
    <BlockCamera
      dragged={dragged}
      width={width}
      height={height}
      worldWidth={(right - left) * unit}
      worldHeight={(bottom - top) * unit}
      targetX={(target.x - left) * unit}
      targetY={(target.y - 50 - top) * unit + (coverBottom - coverTop) / 2}
      controlsTop={coverTop + 4}
    >
      <Pressable
        accessible={false}
        style={StyleSheet.absoluteFill}
        onPress={() => {
          if (!dragged.get()) onDismiss();
        }}
      >
        <BlockLandscape town={town} unit={unit} fade={fade} />
      </Pressable>
      {move && (
        <Animated.Image
          accessible={false}
          source={require('../../assets/block/car.png')}
          style={{
            position: 'absolute',
            width: 44 * unit,
            height: 40 * unit,
            transform: [
              {
                translateX: drive.interpolate({ inputRange: [0, 1], outputRange: [carX(left - 40), carX(right + 40)] }),
              },
              {
                translateY: drive.interpolate({ inputRange: [0, 1], outputRange: [carY(left - 40), carY(right + 40)] }),
              },
            ],
          }}
        />
      )}
      {order.map(({ prop, index }) => {
        if (prop) return <SceneryProp key={prop.key} prop={prop} town={town} unit={unit} fade={fade} />;
        const stop = stops[index];
        const x = lots[index].x - left;
        const y = lots[index].y - top;
        const { chain, visits } = stop;
        const kind = storefront(chain);
        const sign = chain.replace(/^Raising Cane['’]s$/i, 'Cane’s').toUpperCase();
        const active = selected === index;
        const first = visits[0]?.userId;
        const second = visits.find((v) => v.userId !== first)?.userId;
        const lift = bounce.interpolate({ inputRange: [0, 0.5, 1], outputRange: index % 2 ? [-4, 0, -4] : [0, -4, 0] });
        return (
          <Press
            key={chain}
            scaleTo={1}
            haptics={false}
            accessibilityLabel={`${chain}, ${visits.length} ${visits.length === 1 ? 'visit' : 'visits'}`}
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!dragged.get()) onSelect(chain);
            }}
            style={{
              position: 'absolute',
              left: (x - 76) * unit,
              top: (y - 142) * unit,
              width: 152 * unit,
              height: 180 * unit,
            }}
          >
            {([0, 1] as const).map((mode) => (
              <Animated.Image
                key={mode}
                accessible={false}
                style={{ width: 152 * unit, height: 132 * unit, position: 'absolute', bottom: 0, opacity: mode ? fade.night : fade.day }}
                source={shops[kind][mode]}
              />
            ))}
            <Text
              numberOfLines={1}
              allowFontScaling={false}
              style={[
                styles.sign,
                {
                  left: 14 * unit,
                  top: 93 * unit,
                  width: 72 * unit,
                  fontSize: Math.min(10, 88 / sign.length) * unit,
                  lineHeight: 14 * unit,
                  color: kind === 3 ? colors.surface : colors.text,
                },
              ]}
            >
              {sign}
            </Text>
            {(first || active) && (
              <Animated.View
                style={[
                  styles.pin,
                  {
                    left: 49 * unit,
                    width: 54 * unit,
                    height: 54 * unit,
                    transform: [{ translateY: move ? lift : 0 }],
                  },
                  active && styles.selected,
                ]}
              >
                {first ? <BlockFace id={first} size={42 * unit} /> : <View style={styles.marker} />}
                {second && (
                  <View style={styles.second}>
                    <BlockFace id={second} size={33 * unit} />
                  </View>
                )}
              </Animated.View>
            )}
          </Press>
        );
      })}
    </BlockCamera>
  );
});

const styles = StyleSheet.create({
  sign: {
    position: 'absolute',
    textAlign: 'center',
    fontWeight: '900',
    includeFontPadding: false,
    transform: [{ rotate: '25deg' }],
  },
  pin: { position: 'absolute', borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  marker: { width: 14, height: 14, backgroundColor: colors.primary, borderRadius: radius.pill },
  selected: { ...outline, backgroundColor: colors.surface },
  second: { position: 'absolute', right: '-22%', top: '23%' },
});
