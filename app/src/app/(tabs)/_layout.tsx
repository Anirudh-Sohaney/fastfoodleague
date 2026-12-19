import { Tabs } from 'expo-router';
import { useState } from 'react';
import Animated, { FadeIn } from 'react-native-reanimated';
import { AddFriends } from '@/components/AddFriends';
import { TabBar } from '@/components/TabBar';
import { useGameplayStore } from '@/data/store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors } from '@/theme/tokens';

export const unstable_settings = { anchor: 'feed' };

export default function TabsLayout() {
  const { session } = useGameplayStore();
  const reducedMotion = useReducedMotion();
  const [fromOnboarding] = useState(!session.onboarded);
  // A brand-new account sees the invite screen before anything else. It renders here, in place
  // of the tabs, rather than redirecting to its own route: sign-up then lands on it in one
  // transition instead of passing through an empty tabs screen first.
  if (!session.onboarded) return <AddFriends onboarding />;
  return (
    <Animated.View
      style={{ flex: 1, backgroundColor: colors.bg }}
      entering={fromOnboarding && !reducedMotion ? FadeIn.duration(220) : undefined}
    >
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg }, animation: 'none' }}
      >
        <Tabs.Screen name="feed" options={{ title: 'Feed' }} />
        <Tabs.Screen name="board" options={{ title: 'Board' }} />
        <Tabs.Screen name="rivals" options={{ title: 'Rivals' }} />
        <Tabs.Screen name="you" options={{ title: 'You' }} />
      </Tabs>
    </Animated.View>
  );
}
