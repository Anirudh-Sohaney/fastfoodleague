import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Camera, Flame, Swords, Trophy, User } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic } from '@/lib/haptics';
import { colors, fonts, outline, radius, type } from '@/theme/tokens';
import { TAB_BAR, tabBarBottom } from './Screen';
import { Press, type Icon } from './ui';

const items: Record<string, { label: string; icon: Icon }> = {
  feed: { label: 'Feed', icon: Flame },
  board: { label: 'Board', icon: Trophy },
  rivals: { label: 'Rivals', icon: Swords },
  you: { label: 'You', icon: User },
};

// Five equal slots: Feed, Board, [Log], Rivals, You.
const SLOT_OF: Record<string, number> = { feed: 0, board: 1, rivals: 3, you: 4 };
const SLOTS = 5;

/**
 * Floating capsule tab bar. Screens scroll underneath it. A mustard pill slides
 * behind the active tab; the red camera button in the middle opens the logger.
 * Reduce Motion: the pill jumps instead of sliding.
 */
export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const routes = state.routes.filter((r) => items[r.name]);
  const activeSlot = SLOT_OF[state.routes[state.index]?.name] ?? 0;

  const [width, setWidth] = useState(0);
  const slotW = width / SLOTS;
  const x = useState(() => new Animated.Value(activeSlot))[0];
  const reduce = useReducedMotion();

  useEffect(() => {
    x.stopAnimation();
    if (reduce) {
      x.setValue(activeSlot);
      return;
    }
    Animated.timing(x, {
      toValue: activeSlot,
      duration: 150,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
    return () => x.stopAnimation();
  }, [activeSlot, reduce, x]);

  const tab = (route: (typeof routes)[number]) => {
    const index = state.routes.indexOf(route);
    const focused = index === state.index;
    const { label, icon: IconCmp } = items[route.name];
    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) {
        haptic.select();
        navigateToTab(route.key);
      }
    };
    const tint = focused ? colors.text : colors.textMuted;
    return (
      <Press
        key={route.key}
        onPress={onPress}
        haptics={false}
        scaleTo={0.92}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        style={styles.item}
      >
        <IconCmp size={24} color={tint} strokeWidth={focused ? 2.4 : 2} />
        <Text style={[type.tab, styles.label, { color: tint }]}>{label}</Text>
      </Press>
    );
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: tabBarBottom(insets.bottom) }]}
    >
      <View style={styles.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width - 2 * BAR_PAD)}>
        {width > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.thumb,
              {
                width: slotW,
                transform: [
                  {
                    translateX: x.interpolate({ inputRange: [0, SLOTS - 1], outputRange: [0, slotW * (SLOTS - 1)] }),
                  },
                ],
              },
            ]}
          />
        ) : null}
        {routes.slice(0, 2).map(tab)}
        <View style={styles.item}>
          <Press
            onPress={() => {
              haptic.shutter();
              router.push('/log');
            }}
            haptics={false}
            scaleTo={0.9}
            accessibilityLabel="Log a receipt"
            style={styles.logButton}
          >
            <Camera size={26} color={colors.onPrimary} strokeWidth={2.25} />
          </Press>
        </View>
        {routes.slice(2).map(tab)}
      </View>
    </View>
  );
}

const BAR_PAD = 6;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  bar: {
    flexDirection: 'row',
    height: TAB_BAR.height,
    padding: BAR_PAD,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    ...outline,
    // Floating element: one soft shadow so it lifts off content scrolling underneath.
    shadowColor: colors.text,
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  thumb: {
    position: 'absolute',
    top: BAR_PAD - outline.borderWidth,
    bottom: BAR_PAD - outline.borderWidth,
    left: BAR_PAD - outline.borderWidth,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSoft,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontFamily: fonts.medium },
  logButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...outline,
  },
});
