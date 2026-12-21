import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { reduceMotionNow } from '@/lib/motion';

/** True once the launch splash starts lifting away (and immediately on later mounts). */
export const SplashRevealContext = createContext(true);

/**
 * Entrance for whatever sits under the launch splash. Each child group rises a
 * short way into place, staggered by `order`, as the red panel leaves upward, so
 * the motion reads as one continuous lift. Reduce Motion: opacity only.
 */
export function Reveal({
  order = 0,
  style,
  children,
  ...rest
}: ViewProps & {
  order?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const revealed = useContext(SplashRevealContext);
  const v = useState(() => new Animated.Value(revealed ? 1 : 0))[0];
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    reduceMotionNow()
      .then(setReduce)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!revealed) return;
    Animated.timing(v, {
      toValue: 1,
      duration: 460,
      delay: 120 + order * 60,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start();
  }, [revealed, order, v]);

  return (
    <Animated.View
      {...rest}
      style={[
        style,
        {
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [reduce ? 0 : 36, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
