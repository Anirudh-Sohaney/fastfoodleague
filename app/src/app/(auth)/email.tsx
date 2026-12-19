import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Text } from 'react-native';
import { Field } from '@/components/Field';
import { StackScreen } from '@/components/StackScreen';
import { Button } from '@/components/ui';
import { useStore } from '@/data/store';
import { sendCode, verifyCode } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { supabaseConfigured } from '@/lib/supabase';
import { space, type } from '@/theme/tokens';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CODE_LENGTH = 6;

export default function Email() {
  const params = useLocalSearchParams<{ email?: string; name?: string; mode?: 'signin' | 'signup' }>();
  const mode = params.mode ?? 'signup';
  const { signIn, refreshProfile } = useStore();
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(!!params.email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  // Autofill submits on its own; this stops a Continue tap in the same moment from verifying twice.
  const verifying = useRef(false);

  const address = email.trim().toLowerCase();
  const toBirthYear = () => router.push({ pathname: '/birth-year', params: { name: params.name ?? '' } });

  // Mock flow (no Supabase project configured, or the dev skip).
  const mockVerified = () =>
    mode === 'signin'
      ? signIn({ firstName: 'Alex', username: 'alexeats', birthYear: 2007 })
      : toBirthYear();

  const send = async () => {
    if (!supabaseConfigured) return setSent(true);
    setBusy(true);
    setError(null);
    const res = await sendCode(address, mode, params.name);
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(res.message);
  };

  const resend = async () => {
    setCode('');
    setResent(false);
    if (!supabaseConfigured) return;
    setBusy(true);
    const res = await sendCode(address, mode, params.name);
    setBusy(false);
    if (res.ok) {
      setError(null);
      setResent(true);
    } else setError(res.message);
  };

  const verify = async (value = code) => {
    if (!supabaseConfigured) return mockVerified();
    if (verifying.current) return;
    verifying.current = true;
    setBusy(true);
    setError(null);
    const res = await verifyCode(address, value);
    if (!res.ok) {
      verifying.current = false;
      setBusy(false);
      haptic.warn();
      setError(res.message);
      return;
    }
    // A finished account is signed in by the store (the guard swaps to the tabs). Otherwise
    // sign-up continues; email accounts give a birth year first.
    const next = await refreshProfile();
    verifying.current = false;
    setBusy(false);
    if (next === 'needsProfile') toBirthYear();
    else if (next === 'error') setError('Signed in, but couldn’t load your profile. Check your connection.');
  };

  return (
    <StackScreen
      title={sent ? 'Check your email' : 'What’s your email?'}
      onBack={sent && !params.email ? () => setSent(false) : undefined}
      footer={
        sent ? (
          <>
            <Button
              label={busy ? 'Checking…' : 'Continue'}
              disabled={code.length !== CODE_LENGTH || busy}
              onPress={() => verify()}
            />
            {/* DEV ONLY: mock sign-in without a code; stripped from release builds. */}
            {__DEV__ ? <Button label="Skip code (dev)" variant="soft" onPress={mockVerified} /> : null}
          </>
        ) : (
          <Button label={busy ? 'Sending…' : 'Send code'} disabled={!EMAIL.test(address) || busy} onPress={send} />
        )
      }
    >
      {sent ? (
        <>
          <Text style={[type.bodySmall, { marginTop: -space.md, marginBottom: space.xl }]}>
            Enter the {CODE_LENGTH}-digit code sent to {address}, or open the email on this phone and tap the link.
          </Text>
          <Field
            label="Code"
            hideLabel
            big
            value={code}
            onChangeText={(t) => {
              const digits = t.replace(/\D/g, '').slice(0, CODE_LENGTH);
              setCode(digits);
              setError(null);
              // Pasted or autofilled codes go straight through.
              if (digits.length === CODE_LENGTH && t.length > 1 && code.length < CODE_LENGTH - 1 && !busy) verify(digits);
            }}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            placeholder="000000"
            style={{ letterSpacing: 8 }}
            hint={error ?? (resent ? 'New code sent.' : null)}
            error={!!error}
          />
          <Button
            label="Send a new code"
            variant="surface"
            compact
            disabled={busy}
            style={{ alignSelf: 'flex-start', marginTop: space.lg }}
            onPress={resend}
          />
        </>
      ) : (
        <Field
          label="Email"
          hideLabel
          value={email}
          onChangeText={(t) => {
            setEmail(t);
            setError(null);
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          autoFocus
          placeholder="you@school.edu"
          hint={error}
          error={!!error}
        />
      )}
    </StackScreen>
  );
}
