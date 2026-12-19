import { CourierPrime_400Regular, CourierPrime_700Bold } from '@expo-google-fonts/courier-prime';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnimatedSplash } from '@/components/AnimatedSplash';
import { SplashRevealContext } from '@/components/SplashReveal';
import { StoreProvider, useGameplayStore, useStore } from '@/data/store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { clearReminder, syncReminder } from '@/lib/reminder';
import { colors } from '@/theme/tokens';

export const unstable_settings = { anchor: '(tabs)' };

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Keeps the phone's scheduled daily reminder in step with the setting. Never prompts. */
function ReminderSync() {
  const { session, reminder } = useStore();
  const { enabled, hour, minute } = reminder;
  useEffect(() => {
    if (session.signedIn) syncReminder({ enabled, hour, minute });
    else clearReminder();
  }, [session.signedIn, enabled, hour, minute]);
  return null;
}

function RootStack() {
  const { session, auth } = useGameplayStore();
  const reducedMotion = useReducedMotion();
  // Wait (under the splash) until the saved sign-in is checked, so a signed-in user never sees Welcome flash.
  if (!auth.ready) return null;
  return (
    <>
      <Stack screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: reducedMotion ? 'fade' : 'default',
        animationDuration: 220,
      }}>
        {/* The URL landing redirect must never become a visible auth fallback. */}
        <Stack.Protected guard={false}>
          <Stack.Screen name="index" />
        </Stack.Protected>
        {/* The email sign-in link lands here whether or not the user is signed in yet. */}
        <Stack.Screen name="auth" options={{ animation: 'fade' }} />
        <Stack.Protected guard={!session.signedIn}>
          <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={session.signedIn}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen
            name="log"
            options={{
              presentation: 'fullScreenModal',
              animation: reducedMotion ? 'fade' : 'slide_from_bottom',
              contentStyle: { backgroundColor: colors.camera },
            }}
          />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="friends" />
          <Stack.Screen name="invite" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="friend/[id]" />
          <Stack.Screen
            name="rivalry/new"
            options={{ presentation: 'modal', animation: reducedMotion ? 'fade' : 'slide_from_bottom' }}
          />
          <Stack.Screen name="settings/index" />
          <Stack.Screen name="settings/blocked" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
    CourierPrime_400Regular,
    CourierPrime_700Bold,
  });

  const [splashDone, setSplashDone] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  const reveal = useCallback(() => setRevealed(true), []);

  // The native splash is a plain bg-colored screen; hand off to the animated one as soon as fonts are ready.
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <SplashRevealContext.Provider value={revealed}>
          <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <StatusBar style="dark" />
            <ReminderSync />
            <RootStack />
            {splashDone ? null : <AnimatedSplash onReveal={reveal} onDone={finishSplash} />}
          </View>
        </SplashRevealContext.Provider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
