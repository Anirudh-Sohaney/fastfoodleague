import { Stack } from 'expo-router';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors } from '@/theme/tokens';

export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  const reducedMotion = useReducedMotion();
  return (
    <Stack screenOptions={{
      headerShown: false,
      contentStyle: { backgroundColor: colors.bg },
      animation: reducedMotion ? 'fade' : 'default',
      animationDuration: 220,
    }} />
  );
}
