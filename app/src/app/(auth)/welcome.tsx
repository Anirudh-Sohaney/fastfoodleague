import { router } from 'expo-router';
import { Check } from '@/components/icons';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutRectangle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Field } from '@/components/Field';
import { Reveal } from '@/components/SplashReveal';
import { STICKER, StickerButton } from '@/components/Sticker';
import { Press } from '@/components/ui';
import { useStore } from '@/data/store';
import { resumeParked, sendCode } from '@/lib/auth';
import { supabaseConfigured } from '@/lib/supabase';
import { PRIVACY_URL, TERMS_URL } from '@/lib/links';
import { colors, fonts, radius, space } from '@/theme/tokens';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Resolve to the task's result, or null if it takes longer than `ms`. */
function within<T>(ms: number, task: () => Promise<T>): Promise<T | null> {
  return Promise.race([task(), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

type Mode = 'signin' | 'signup';
const MODES: { key: Mode; label: string }[] = [
  { key: 'signin', label: 'Sign in' },
  { key: 'signup', label: 'Sign up' },
];

let resumedThisLaunch = false;

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** Name field folds in and out while the form below slides to its new spot. */
const FORM_SWAP = {
  duration: 280,
  create: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity, duration: 220 },
  update: { type: LayoutAnimation.Types.easeOut },
  delete: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity, duration: 140 },
};
const FORM_SWAP_REDUCED = {
  duration: 200,
  create: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
  delete: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity, duration: 120 },
};

// Mock: the first name Apple or Google would hand back for a new account.
const MOCK_PROVIDER_NAME = 'Riley';

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { signIn, auth, refreshProfile } = useStore();
  const [mode, setMode] = useState<Mode>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  // Signed in with Supabase but sign-up never finished (app closed mid-way): on launch, pick up
  // where it stopped. Once per launch, so backing out to here isn't undone.
  useEffect(() => {
    if (!auth.resume || !auth.needsProfile || resumedThisLaunch) return;
    resumedThisLaunch = true;
    router.push(auth.needsProfile === 'email' ? '/birth-year' : '/username');
  }, [auth.resume, auth.needsProfile]);
  const reduceMotion = useReduceMotion();

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    LayoutAnimation.configureNext(reduceMotion ? FORM_SWAP_REDUCED : FORM_SWAP);
    setMode(next);
    setEmailError(null);
  };

  const signup = mode === 'signup';
  const emailOk = EMAIL.test(email.trim());
  const ready = emailOk && (!signup || name.trim().length > 0) && !sending;
  const cta = signup ? 'Sign up' : 'Sign in';

  // Sends the 6-digit code here so a problem (no account, too many tries) shows on this screen;
  // /email handles the code step.
  const submit = async () => {
    const address = email.trim().toLowerCase();
    const next = { pathname: '/email' as const, params: { email: address, name: name.trim(), mode } };
    if (!supabaseConfigured) return router.push(next);
    setSending(true);
    setEmailError(null);
    try {
      // Signed out on this phone in the last couple of days with the same email: no code needed.
      // Never let this hold the button: after a few seconds fall back to sending a code.
      if (!signup) {
        const resumed = await within(8000, async () => (await resumeParked(address)) && (await refreshProfile()) === 'signedIn');
        if (resumed) return;
      }
      const res = await within(20000, () => sendCode(address, mode, name.trim()));
      if (res?.ok) router.push(next);
      else setEmailError(res?.message ?? 'Couldn’t reach the server. Try again.');
    } catch {
      setEmailError('Couldn’t send the code. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };
  // Apple and Google ask for nothing beyond their own sheet: Google's account picker, or
  // the Apple ID prompt. No email code and no birth year; the name comes from the account.
  // TODO(auth): expo-apple-authentication / Google Sign-In, then supabase.auth.signInWithIdToken.
  // A new account goes on to pick a username; an existing one goes straight in, whichever
  // tab (Sign in / Sign up) the user tapped from.
  const social = () => {
    // TODO(auth): needs a development build plus Apple and Google keys in the Supabase dashboard.
    if (supabaseConfigured) {
      setEmailError('Apple and Google sign-in aren’t ready yet. Use your email for now.');
      return;
    }
    if (signup) router.push({ pathname: '/username', params: { name: MOCK_PROVIDER_NAME } });
    else signIn({ firstName: 'Alex', username: 'alexeats', birthYear: null });
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Reveal order={0} style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.side} />
        <ModeSwitch mode={mode} onChange={switchMode} reduceMotion={reduceMotion} />
        {/* DEV ONLY: debug builds, or a local test build made with EXPO_PUBLIC_DEV_SKIP=1 (never set for
            store builds). Sign in: the seeded test account.
            Sign up: a brand-new empty account, which starts on the invite screen. */}
        {__DEV__ || process.env.EXPO_PUBLIC_DEV_SKIP === '1' ? (
          <Press
            onPress={() =>
              signup
                ? signIn(
                    { firstName: name.trim() || 'Riley', username: 'newplayer', birthYear: 2007 },
                    { isNew: true },
                  )
                : signIn({ firstName: 'Alex', username: 'alexeats', birthYear: 2007 })
            }
            accessibilityLabel={signup ? 'Skip sign-up (dev)' : 'Skip login (dev)'}
            style={[styles.side, styles.skip]}
          >
            <Text style={styles.skipText}>Skip</Text>
          </Press>
        ) : (
          <View style={styles.side} />
        )}
      </Reveal>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Reveal order={1} style={styles.brand}>
          <Image
            source={require('../../../assets/splash/logo.png')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityRole="header"
            accessibilityLabel={signup ? 'Fast Food League. Join the league' : 'Fast Food League. Welcome back'}
          />
        </Reveal>

        <Reveal order={2} style={{ gap: space.xl }}>
          {signup ? (
            <Field
              label="First name"
              sticker
              value={name}
              trailing={name.trim() ? <Ok /> : null}
              onChangeText={setName}
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              placeholder="Alex"
              maxLength={30}
            />
          ) : null}
          <Field
            label="Email"
            sticker
            value={email}
            trailing={emailOk ? <Ok /> : null}
            onChangeText={(t) => {
              setEmail(t);
              setEmailError(null);
            }}
            hint={emailError}
            error={!!emailError}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            placeholder="you@school.edu"
            returnKeyType="go"
            onSubmitEditing={() => ready && submit()}
          />
        </Reveal>

        <Reveal order={3}>
          <StickerButton label={sending ? 'Sending code…' : cta} disabled={!ready} onPress={submit} />
        </Reveal>

        {/* Hidden for real accounts until Apple and Google sign-in work (needs the device build). */}
        {supabaseConfigured ? null : <Reveal order={4} style={{ gap: space.md }}>
          <View style={styles.or}>
            <View style={styles.rule} />
            <Text style={styles.orText}>or</Text>
            <View style={styles.rule} />
          </View>
          <StickerButton
            label="Continue with Google"
            onPress={social}
            icon={<GoogleLogo />}
            fill={colors.surface}
            fg={colors.text}
          />
          <StickerButton
            label="Continue with Apple"
            onPress={social}
            icon={<AppleLogo />}
            fill={colors.text}
            fg={colors.surface}
            style={{ marginTop: space.sm }}
          />
        </Reveal>}

        <Reveal order={5}>
          <Text style={styles.legal}>
            By continuing you agree to our{' '}
            <Text style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)}>
              Terms
            </Text>{' '}
            and{' '}
            <Text style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)}>
              Privacy Policy
            </Text>
            .
          </Text>
        </Reveal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduce)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

/**
 * Sign in / Sign up pill. The red thumb slides under the chosen label and the
 * label colors cross over with it. Reduce Motion: the thumb jumps, colors still fade.
 */
function ModeSwitch({
  mode,
  onChange,
  reduceMotion,
}: {
  mode: Mode;
  onChange: (m: Mode) => void;
  reduceMotion: boolean;
}) {
  const at = mode === 'signup' ? 1 : 0;
  const progress = useState(() => new Animated.Value(at))[0];
  const [frames, setFrames] = useState<Partial<Record<Mode, LayoutRectangle>>>({});

  useEffect(() => {
    // Color and position share one JS-driven value; the thumb is tiny, so this stays cheap.
    Animated.timing(progress, {
      toValue: at,
      duration: reduceMotion ? 150 : 260,
      easing: EASE_OUT,
      useNativeDriver: false,
    }).start();
  }, [at, progress, reduceMotion]);

  // onLayout frames are measured from the segment's outer edge, but an absolute
  // child is placed from inside its border, so shift back by the border width.
  const inset = STICKER.border;
  const a = frames.signin;
  const b = frames.signup;
  const measured = a && b;
  // Reduce Motion: snap the thumb, keep the color fade.
  const pos = progress.interpolate(
    reduceMotion
      ? { inputRange: [0, 0.5, 0.5001, 1], outputRange: [0, 0, 1, 1] }
      : { inputRange: [0, 1], outputRange: [0, 1] },
  );

  return (
    <View accessibilityRole="tablist" style={styles.segment}>
      {measured ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              top: a.y - inset,
              height: a.height,
              width: pos.interpolate({ inputRange: [0, 1], outputRange: [a.width, b.width] }),
              transform: [{ translateX: pos.interpolate({ inputRange: [0, 1], outputRange: [a.x - inset, b.x - inset] }) }],
            },
          ]}
        />
      ) : null}
      {MODES.map((m) => {
        const on = mode === m.key;
        const color = progress.interpolate({
          inputRange: [0, 1],
          outputRange: m.key === 'signin' ? [colors.onPrimary, colors.text] : [colors.text, colors.onPrimary],
        });
        return (
          <Press
            key={m.key}
            onPress={() => onChange(m.key)}
            onLayout={(e) => {
              const f = e.nativeEvent.layout;
              setFrames((prev) => ({ ...prev, [m.key]: f }));
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={m.label}
            style={[styles.segItem, !measured && on && styles.segOn]}
          >
            <Animated.Text style={[styles.segText, { color }]}>{m.label}</Animated.Text>
          </Press>
        );
      })}
    </View>
  );
}

/** Green tick once a field is good to go. */
function Ok() {
  return (
    <View style={styles.ok}>
      <Check size={14} color={colors.text} strokeWidth={3.5} />
    </View>
  );
}

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <Path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <Path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <Path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </Svg>
  );
}

function AppleLogo() {
  return (
    <Svg width={18} height={22} viewBox="0 0 814 1000">
      <Path
        fill={colors.surface}
        d="M788 341c-6 4-108 62-108 190 0 149 131 202 135 203-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-164-40c-77 0-104 41-166 41s-106-57-156-127C46 792 0 666 0 546c0-193 125-295 249-295 66 0 121 43 162 43 39 0 101-46 176-46 29 0 131 3 201 93zM555 159c31-37 53-88 53-139 0-7-1-14-2-20-50 2-110 34-146 76-28 32-55 83-55 135 0 8 1 16 2 18 3 1 8 1 13 1 45 0 102-30 135-71z"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.highlight },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.screen,
    paddingBottom: space.sm,
  },
  side: { width: 56 },
  skip: { minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { fontFamily: fonts.medium, fontSize: 15, color: colors.text, textDecorationLine: 'underline' },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: STICKER.border,
    borderColor: colors.text,
    padding: 3,
  },
  segItem: { minHeight: 38, paddingHorizontal: space.lg, borderRadius: radius.pill, justifyContent: 'center' },
  segOn: { backgroundColor: colors.primary },
  thumb: { position: 'absolute', left: 0, borderRadius: radius.pill, backgroundColor: colors.primary },
  segText: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  content: { paddingHorizontal: space.screen, paddingTop: space.md, gap: space.xl },
  brand: { alignItems: 'center' },
  logo: { width: 170, height: Math.round((170 * 706) / 900) },
  or: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.xs },
  rule: { flex: 1, height: STICKER.border, backgroundColor: colors.text, borderRadius: 1 },
  orText: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  legal: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted, textAlign: 'center', marginTop: space.lg },
  link: { fontFamily: fonts.medium, color: colors.text, textDecorationLine: 'underline' },
  ok: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.win,
    borderWidth: STICKER.border,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
