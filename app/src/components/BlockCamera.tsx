import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import { LocateFixed, Minus, Plus } from '@/components/icons';
import { IconButton } from '@/components/ui';
import { colors, outline, radius, space } from '@/theme/tokens';

type Props = {
  width: number;
  height: number;
  worldWidth: number;
  worldHeight: number;
  targetX: number;
  targetY: number;
  dragged: SharedValue<boolean>;
  /** Distance from the top edge to the zoom controls, to clear UI drawn over the map. */
  controlsTop?: number;
  children: ReactNode;
};

const DEFAULT_ZOOM = 0.85;

function bound(offset: number, screen: number, world: number) {
  'worklet';
  if (world <= screen) return (screen - world) / 2;
  return Math.min(0, Math.max(screen - world, offset));
}

export function BlockCamera({
  width,
  height,
  worldWidth,
  worldHeight,
  targetX,
  targetY,
  dragged,
  controlsTop,
  children,
}: Props) {
  // Start a little zoomed out so more of the town is on screen.
  const scale = useSharedValue(DEFAULT_ZOOM);
  const left = useSharedValue(0);
  const top = useSharedValue(0);
  // Cover both axes at the widest view; never expose the color behind the map.
  const minZoom = Math.max(0.34, width / worldWidth, height / worldHeight);
  const pinched = useSharedValue(false);
  const centerX = width / 2;
  const centerY = height / 2;

  // Glide to a newly selected shop; jump on first render and when the frame resizes.
  const lastTarget = useRef<string | null>(null);
  useEffect(() => {
    const key = targetX + ',' + targetY;
    const glide = lastTarget.current !== null && lastTarget.current !== key;
    lastTarget.current = key;
    scale.set(Math.max(scale.get(), minZoom));
    const x = bound(centerX - targetX * scale.get(), width, worldWidth * scale.get());
    const y = bound(centerY - targetY * scale.get(), height, worldHeight * scale.get());
    cancelAnimation(left);
    cancelAnimation(top);
    const timing = { duration: 550, easing: Easing.inOut(Easing.cubic) };
    left.set(glide ? withTiming(x, timing) : x);
    top.set(glide ? withTiming(y, timing) : y);
  }, [targetX, targetY, width, height, worldWidth, worldHeight, centerX, centerY, left, top, scale, minZoom]);

  const zoom = (factor: number, x: number, y: number) => {
    'worklet';
    const next = Math.max(minZoom, Math.min(2.75, scale.get() * factor));
    const ratio = next / scale.get();
    // Keep the point under the fingers still, even away from the screen center.
    left.set(bound(x - (x - left.get()) * ratio, width, worldWidth * next));
    top.set(bound(y - (y - top.get()) * ratio, height, worldHeight * next));
    scale.set(next);
  };
  const pan = usePanGesture({
    minDistance: 6,
    onBegin: () => {
      'worklet';
      cancelAnimation(left);
      cancelAnimation(top);
      pinched.set(false);
      dragged.set(false);
    },
    averageTouches: true,
    onActivate: () => {
      'worklet';
      dragged.set(true);
    },
    onUpdate: (e) => {
      'worklet';
      left.set(bound(left.get() + e.changeX, width, worldWidth * scale.get()));
      top.set(bound(top.get() + e.changeY, height, worldHeight * scale.get()));
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.canceled || pinched.get()) return;
      const glide = (velocity: number, limit: number) =>
        withDecay({
          velocity: Math.min(2800, Math.max(-2800, velocity)),
          deceleration: 0.996,
          clamp: [Math.min(0, limit), 0],
        });
      left.set(glide(e.velocityX, width - worldWidth * scale.get()));
      top.set(glide(e.velocityY, height - worldHeight * scale.get()));
    },
  });
  const pinch = usePinchGesture({
    onActivate: () => {
      'worklet';
      pinched.set(true);
      cancelAnimation(left);
      cancelAnimation(top);
      dragged.set(true);
    },
    onUpdate: (e) => {
      'worklet';
      zoom(e.scaleChange, e.focalX, e.focalY);
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch);
  const camera = useAnimatedStyle(() => ({
    transform: [{ translateX: left.get() }, { translateY: top.get() }, { scale: scale.get() }],
  }));
  const reset = () => {
    const next = Math.max(DEFAULT_ZOOM, minZoom);
    scale.set(next);
    left.set(bound(centerX - targetX * next, width, worldWidth * next));
    top.set(bound(centerY - targetY * next, height, worldHeight * next));
  };
  return (
    <GestureHandlerRootView style={{ width, height, overflow: 'hidden' }}>
      <GestureDetector gesture={gesture} touchAction="none">
        <View style={{ width, height, overflow: 'hidden' }} collapsable={false}>
          <Animated.View style={[{ width: worldWidth, height: worldHeight, transformOrigin: 'top left' }, camera]}>
            {children}
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={[styles.controls, controlsTop !== undefined && { top: controlsTop }]}>
        <IconButton size={42} label="Zoom out" icon={Minus} onPress={() => zoom(0.75, centerX, centerY)} />
        <IconButton size={42} label="Zoom in" icon={Plus} onPress={() => zoom(4 / 3, centerX, centerY)} />
        <IconButton size={42} label="Recenter map" icon={LocateFixed} onPress={reset} />
      </View>
    </GestureHandlerRootView>
  );
}
const styles = StyleSheet.create({
  controls: {
    position: 'absolute',
    top: space.xs,
    left: space.sm,
    flexDirection: 'row',
    backgroundColor: colors.surface,
    ...outline,
    borderRadius: radius.pill,
  },
});
