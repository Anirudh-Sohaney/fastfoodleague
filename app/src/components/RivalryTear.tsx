import MaskedViewLib from '@react-native-masked-view/masked-view';
import { useEffect, useState, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Polygon, Polyline } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { colors, space } from '@/theme/tokens';

// MaskedView's native class declaration predates React 19 JSX types.
const MaskedView = MaskedViewLib as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

// Both masks share the same irregular edge, in percentages of the live card.
const seam = Array.from({ length: 93 }, (_, i) => [
  50 + Math.sin(i * 0.24) + Math.sin(i * 1.63) * 0.7 + Math.cos(i * 3.04) * 0.55,
  i * 100 / 92,
]);
const edge = seam.map(([x, y]) => `${x},${y}`).join(' ');

function progress(t: number, start: number, duration: number) {
  'worklet';
  return Math.min(1, Math.max(0, (t - start) / duration));
}

function PaperScrap({ index, clock }: { index: number; clock: SharedValue<number> }) {
  const motion = useAnimatedStyle(() => {
    const t = progress(clock.get(), 160 + index * 42, 265);
    const side = index % 2 ? 1 : -1;
    return {
      opacity: t === 0 ? 0 : 1 - t * t,
      transform: [
        { translateX: side * (28 + index * 3) * t },
        { translateY: 58 * t * t - 24 * t },
        { rotate: `${side * 430 * t}deg` },
      ],
    };
  });
  return <Animated.View style={[styles.scrap, { top: `${5 + index * 11}%` }, motion]} />;
}

function Half({ side, clock, height, children }: {
  side: -1 | 1; clock: SharedValue<number>; height: number; children: ReactNode;
}) {
  const wall = side < 0 ? 0 : 100;

  const motion = useAnimatedStyle(() => {
    const t = clock.get();
    const rip = progress(t, 145, 360);
    const fall = progress(t, 505, side < 0 ? 525 : 580);
    const jump = 1 - (1 - Math.min(1, fall * 2.6)) ** 3;
    // Shear around the moving end of the tear. The paper below it stays intact.
    const shear = 0.092 * Math.min(1, rip * 2);
    return {
      opacity: t < 145 ? 0 : 1 - progress(fall, 0.6, 0.4),
      transform: [
        { translateX: side * (height * (rip - 0.5) * shear + 21 * jump + 36 * fall) },
        { translateY: height * 1.3 * fall * fall - 19 * jump },
        { rotate: `${side * (side < 0 ? 31 : 39) * fall}deg` },
        { skewX: `${-side * Math.atan(shear)}rad` },
      ],
    };
  });
  const paper = (
    <>
      {children}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Polyline points={edge} stroke={colors.onPrimary} strokeWidth={1.1} fill="none" />
      </Svg>
    </>
  );
  // The web implementation of MaskedView doesn't clip its children.
  const points = [[wall, 0], ...seam, [wall, 100]];
  const clipPath = `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(',')})`;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, motion]}>
      {Platform.OS === 'web' ? (
        <View style={{ clipPath } as ViewStyle}>{paper}</View>
      ) : (
        <MaskedView style={StyleSheet.absoluteFill} maskElement={
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <Polygon points={`${wall},0 ${edge} ${wall},100`} fill={colors.text} />
          </Svg>
        }>
          {paper}
        </MaskedView>
      )}
    </Animated.View>
  );
}

export function RivalryTear({ children, replacement, onDone }: {
  children: ReactNode; replacement: ReactNode; onDone: () => void;
}) {
  const [height, setHeight] = useState(0);
  const [nextHeight, setNextHeight] = useState(0);
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!height || !nextHeight) return;
    // Let the confirmation sheet clear the card first.
    clock.set(withDelay(175, withTiming(1160, { duration: 1160, easing: Easing.linear }, finished => {
      if (finished) scheduleOnRN(onDone);
    })));
    return () => cancelAnimation(clock);
  }, [clock, height, nextHeight, onDone]);

  // A tap finishes it at once. Cancelling first means the timing callback never calls onDone twice.
  const skip = () => {
    cancelAnimation(clock);
    clock.set(1160);
    onDone();
  };

  const slot = useAnimatedStyle(() => {
    const remaining = (1 - progress(clock.get(), 800, 360)) ** 3;
    return height && nextHeight ? { height: nextHeight + (height - nextHeight) * remaining } : {};
  });
  const reveal = useAnimatedStyle(() => {
    const remaining = (1 - progress(clock.get(), 800, 360)) ** 3;
    return { opacity: 1 - remaining, transform: [{ translateY: 48 * remaining }] };
  });
  const tension = useAnimatedStyle(() => {
    const stretch = Math.sin(Math.PI * progress(clock.get(), 0, 145));
    return { transform: [{ scaleX: 1 + 0.022 * stretch }, { scaleY: 1 - 0.018 * stretch }] };
  });
  const curtain = useAnimatedStyle(() => ({
    transform: [{ translateY: height * progress(clock.get(), 145, 360) }],
    opacity: clock.get() >= 505 ? 0 : 1,
  }));
  const intact = useAnimatedStyle(() => ({
    transform: [{ translateY: -height * progress(clock.get(), 145, 360) }],
  }));

  return (
    <Animated.View style={[styles.stage, slot]} pointerEvents="box-only" onTouchEnd={skip} aria-hidden>
      <Animated.View style={[styles.next, reveal]} onLayout={e => setNextHeight(e.nativeEvent.layout.height)}>
        {replacement}
      </Animated.View>
      <Animated.View style={tension}>
        {height > 0 && ([-1, 1] as const).map(side => (
          <Half key={side} side={side} height={height} clock={clock}>{children}</Half>
        ))}
        <Animated.View style={[styles.clip, curtain]}>
          <Animated.View style={intact} onLayout={e => setHeight(e.nativeEvent.layout.height)}>
            {children}
          </Animated.View>
        </Animated.View>
        {Array.from({ length: 9 }, (_, i) => <PaperScrap key={i} index={i} clock={clock} />)}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { marginHorizontal: -space.screen, paddingHorizontal: space.screen, overflow: 'hidden' },
  next: { position: 'absolute', left: space.screen, right: space.screen, top: 0 },
  clip: { overflow: 'hidden' },
  scrap: { position: 'absolute', left: '50%', width: 2, height: 5, backgroundColor: colors.onPrimary },
});
