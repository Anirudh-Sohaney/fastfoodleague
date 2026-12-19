import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Field } from '@/components/Field';
import { StackScreen } from '@/components/StackScreen';
import { Button } from '@/components/ui';
import { useStore } from '@/data/store';
import { space, type } from '@/theme/tokens';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Email() {
  const params = useLocalSearchParams<{ email?: string; name?: string; mode?: 'signin' | 'signup' }>();
  const { signIn } = useStore();
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(!!params.email);

  // TODO(auth): a returning account goes straight in; mock it with the seeded test user.
  const verified = () =>
    params.mode === 'signin'
      ? signIn({ firstName: 'Alex', username: 'alexeats', birthYear: 2007 })
      : router.push({ pathname: '/birth-year', params: { name: params.name ?? '' } });

  // TODO(auth): supabase.auth.signInWithOtp / verifyOtp.
  return (
    <StackScreen
      title={sent ? 'Check your email' : 'What’s your email?'}
      onBack={sent && !params.email ? () => setSent(false) : undefined}
      footer={
        sent ? (
          <>
            <Button label="Continue" disabled={code.length !== 6} onPress={verified} />
            {/* DEV ONLY until Supabase sends real codes; stripped from release builds. */}
            {__DEV__ ? <Button label="Skip code (dev)" variant="soft" onPress={verified} /> : null}
          </>
        ) : (
          <Button label="Send code" disabled={!EMAIL.test(email.trim())} onPress={() => setSent(true)} />
        )
      }
    >
      {sent ? (
        <>
          <Text style={[type.bodySmall, { marginTop: -space.md, marginBottom: space.xl }]}>
            Enter the 6-digit code sent to {email.trim()}.
          </Text>
          <Field
            label="Code"
            hideLabel
            big
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            placeholder="000000"
            style={{ letterSpacing: 8 }}
          />
          <Button
            label="Send a new code"
            variant="surface"
            compact
            style={{ alignSelf: 'flex-start', marginTop: space.lg }}
            onPress={() => setCode('')}
          />
        </>
      ) : (
        <Field
          label="Email"
          hideLabel
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          autoFocus
          placeholder="you@school.edu"
        />
      )}
    </StackScreen>
  );
}
