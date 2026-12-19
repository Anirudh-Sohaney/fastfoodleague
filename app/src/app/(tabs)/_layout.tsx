import { Redirect, Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useGameplayStore } from '@/data/store';
import { colors } from '@/theme/tokens';

export const unstable_settings = { anchor: 'feed' };

export default function TabsLayout() {
  const { session } = useGameplayStore();
  // A brand-new account sees the invite screen before anything else.
  if (!session.onboarded) return <Redirect href="/invite" />;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg }, animation: 'none' }}
    >
      <Tabs.Screen name="feed" options={{ title: 'Feed' }} />
      <Tabs.Screen name="board" options={{ title: 'Board' }} />
      <Tabs.Screen name="rivals" options={{ title: 'Rivals' }} />
      <Tabs.Screen name="you" options={{ title: 'You' }} />
    </Tabs>
  );
}
