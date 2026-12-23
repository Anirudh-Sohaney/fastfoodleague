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
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatedSplash, SPLASH_IMAGES } from '@/components/AnimatedSplash';
import { SplashRevealContext } from '@/components/SplashReveal';
import { PointsRevealProvider } from '@/components/PointsReveal';
import { StoreProvider, useGameplayStore, useStore } from '@/data/store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { clearReminder, syncReminder } from '@/lib/reminder';
import { colors, radius, space, type } from '@/theme/tokens';
import { Button, Press } from '@/components/ui';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';
import { useAnimationsAlways } from '@/lib/motion';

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

/**
 * The native splash is a plain bg-colored screen. Keep it up until the saved sign-in is checked and the
 * screens underneath have mounted, then start the animated splash. Starting it earlier lets that mount
 * work stall the JS-timed letter stagger, so letters pop in late or all at once.
 */
function SplashLayer({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const { auth, session, backend } = useGameplayStore();
  const [start, setStart] = useState(false);
  // Wait for the first data too: The Block mounting mid-splash froze slower phones long enough
  // for the splash to skip ahead. Capped so slow Wi-Fi never holds the launch.
  const [dataWaitOver, setDataWaitOver] = useState(false);
  useEffect(() => {
    const cap = setTimeout(() => setDataWaitOver(true), 4000);
    return () => clearTimeout(cap);
  }, []);
  const dataReady = dataWaitOver || !session.signedIn || !backend?.loading;
  const [imagesReady, setImagesReady] = useState(false);
  useEffect(() => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        setImagesReady(true);
      }
    };
    // resolveAssetSource is native-only; on web the browser loads the images itself.
    const resolve = typeof Image.resolveAssetSource === 'function' ? Image.resolveAssetSource : null;
    const uris = resolve
      ? SPLASH_IMAGES.map((src) => resolve(src)?.uri).filter((u): u is string => !!u)
      : [];
    Promise.all(uris.map((u) => (u.startsWith('http') ? Image.prefetch(u).catch(() => false) : true))).then(finish);
    const cap = setTimeout(finish, 1500); // never hold the launch for slow Wi-Fi
    return () => clearTimeout(cap);
  }, []);

  useEffect(() => {
    if (!auth.ready || !imagesReady || !dataReady) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        SplashScreen.hideAsync().catch(() => {});
        setStart(true);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [auth.ready, imagesReady, dataReady]);
  // Until it starts, a plain cover in the splash color: dev reloads have no native splash, so
  // without it the loading spinner and The Block flash first.
  return start ? <AnimatedSplash onReveal={onReveal} onDone={onDone} /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.highlight, zIndex: 100 }]} />;
}

function RootStack() {
  const { session, auth, backend, signOut } = useGameplayStore();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  // Wait (under the splash) until the saved sign-in is checked, so a signed-in user never sees Welcome flash.
  if (!auth.ready) return null;
  // Full-screen error only before any data exists; a failed background refresh keeps the screens.
  if (session.signedIn && backend && (backend.loading || (backend.error && !backend.ready))) {
    return <View style={{ flex: 1, justifyContent: 'center', padding: space.screen, gap: space.lg }}>
      {backend.loading ? <ActivityIndicator color={colors.primary} /> : <>
        <Text style={type.body}>{backend.error}</Text>
        <Button label="Try again" onPress={() => { void backend.refresh(); }} />
        <Button label="Sign out" variant="soft" onPress={signOut} />
      </>}
    </View>;
  }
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
              // Keep the points overlay above the scanner during dismissal.
              presentation: 'card',
              gestureEnabled: false,
              animation: reducedMotion ? 'fade' : 'slide_from_bottom',
              contentStyle: { backgroundColor: colors.camera },
            }}
          />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="friends" />
          <Stack.Screen name="friend/[id]" />
          <Stack.Screen name="chats" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen
            name="rivalry/new"
            options={{ presentation: 'modal', animation: reducedMotion ? 'fade' : 'slide_from_bottom' }}
          />
          <Stack.Screen
            name="rivalry/accepted"
            options={{ presentation: 'fullScreenModal', animation: 'fade', animationDuration: 260, gestureEnabled: false }}
          />
          <Stack.Screen name="settings/index" />
          <Stack.Screen name="settings/blocked" />
        </Stack.Protected>
      </Stack>
      {session.signedIn && backend?.error && backend.ready ? (
        <Press
          onPress={() => { void backend.refresh(); }}
          accessibilityRole="button"
          accessibilityLabel="Couldn't refresh. Try again"
          style={{ position: 'absolute', top: insets.top + space.sm, alignSelf: 'center', backgroundColor: colors.text, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm }}
        >
          <Text style={[type.bodySmall, { color: colors.surface }]}>Couldn’t refresh · Try again</Text>
        </Press>
      ) : null}
    </>
  );
}

/** Settings → Animations: Reanimated skips animations under Reduce Motion unless told not to. */
function MotionConfig() {
  return <ReducedMotionConfig mode={useAnimationsAlways() ? ReduceMotion.Never : ReduceMotion.System} />;
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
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

  // A font that fails to load falls back to the system font rather than holding the splash forever.
  if (!loaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <SplashRevealContext.Provider value={revealed}>
          <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <StatusBar style="dark" />
            <ReminderSync />
            <MotionConfig />
            <PointsRevealProvider>
              <RootStack />
            </PointsRevealProvider>
            {splashDone ? null : <SplashLayer onReveal={reveal} onDone={finishSplash} />}
          </View>
        </SplashRevealContext.Provider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
