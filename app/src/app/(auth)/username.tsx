import { router, useLocalSearchParams } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Field } from '@/components/Field';
import { StackScreen } from '@/components/StackScreen';
import { Button, Press } from '@/components/ui';
import { seedProfiles, seedStrangers } from '@/data/mock';
import { useStore } from '@/data/store';
import { pendingFirstName, saveProfile, usernameAvailable } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { supabaseConfigured } from '@/lib/supabase';
import { colors, fonts, radius, space, type } from '@/theme/tokens';

const TAKEN = new Set([...seedProfiles, ...seedStrangers].map((p) => p.username));

// Quick client check for instant feedback. The real gate is the
// `validate-profile` Edge Function (look-alikes, repeats, slurs, joke names).
function check(u: string): string | null {
  if (u.length < 3) return 'At least 3 characters';
  if (u.length > 20) return '20 characters max';
  if (!/^[a-z0-9_.]+$/.test(u)) return 'Letters, numbers, _ and . only';
  if (/^[._]|[._]$/.test(u) || /[._]{2}/.test(u)) return 'Start and end with a letter or number';
  if (!supabaseConfigured && TAKEN.has(u)) return 'Taken';
  return null;
}

export default function Username() {
  // birthYear only comes from the email sign-up; Apple and Google skip it.
  const { birthYear, name: given } = useLocalSearchParams<{ birthYear?: string; name?: string }>();
  const { signIn, refreshProfile } = useStore();
  const [name, setName] = useState(given ?? '');
  const [username, setUsername] = useState('');
  const [taken, setTaken] = useState<Record<string, boolean>>({});
  const [serverError, setServerError] = useState<{ field?: 'name' | 'username'; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const local = username ? check(username) : null;
  const problem = local ?? (taken[username] ? 'Taken' : null);
  const usernameError = problem ?? (serverError?.field === 'username' ? serverError.message : null);
  const nameError = serverError?.field === 'name' ? serverError.message : null;
  const ok = name.trim().length > 0 && username.length > 0 && !problem && !busy;

  // Coming back through the email link (or after a relaunch) loses the route params; use the
  // first name saved at sign-up instead.
  useEffect(() => {
    if (!supabaseConfigured || given) return;
    pendingFirstName().then((n) => n && setName((cur) => cur || n));
  }, [given]);

    // Live availability, a moment after typing stops.
  useEffect(() => {
    if (!supabaseConfigured || !username || check(username) || username in taken) return;
    const t = setTimeout(() => {
      usernameAvailable(username).then((free) => {
        if (free !== null) setTaken((m) => ({ ...m, [username]: !free }));
      });
    }, 350);
    return () => clearTimeout(t);
  }, [username, taken]);

  const submit = async () => {
    const birth = Number(birthYear) || null;
    if (!supabaseConfigured) {
      haptic.success();
      signIn({ firstName: name.trim(), username, birthYear: birth }, { isNew: true });
      return;
    }
    setBusy(true);
    setServerError(null);
    const res = await saveProfile({ firstName: name.trim(), username, birthYear: birth });
    if (!res.ok) {
      setBusy(false);
      haptic.warn();
      if (res.tooYoung) return router.replace('/birth-year');
      if (res.field === 'username' && res.message === 'Taken') setTaken((m) => ({ ...m, [username]: true }));
      else setServerError({ field: res.field === 'name' ? 'name' : res.field === 'username' ? 'username' : undefined, message: res.message });
      return;
    }
    haptic.success();
    const next = await refreshProfile({ isNew: true });
    setBusy(false);
    if (next !== 'signedIn') setServerError({ message: 'Your account is ready, but it didn’t load. Try again.' });
  };

  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const suggestions = base ? [`${base}nuggets`, `${base}eats`, `${base}.fries`].filter((s) => !check(s) && !taken[s]) : [];

  return (
    <StackScreen
      title="Pick your name"
      footer={
        <Button
          label={busy ? 'Saving…' : 'Let’s eat'}
          disabled={!ok}
          onPress={submit}
        />
      }
    >
      <View style={{ gap: space.xl }}>
        <Field
          label="First name"
          hideLabel
          value={name}
          onChangeText={(t) => {
            setName(t);
            if (serverError?.field !== 'username') setServerError(null);
          }}
          hint={nameError}
          error={!!nameError}
          autoCapitalize="words"
          autoComplete="given-name"
          textContentType="givenName"
          autoFocus={!given}
          placeholder="First name"
          maxLength={30}
        />
        <Field
          label="Username"
          hideLabel
          prefix="@"
          value={username}
          onChangeText={(t) => {
            setUsername(t.toLowerCase().replace(/\s/g, ''));
            if (serverError?.field !== 'name') setServerError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus={!!given}
          placeholder="username"
          hint={usernameError}
          error={!!usernameError}
          trailing={
            username && (usernameError || !supabaseConfigured || taken[username] === false) ? (
              <View style={[styles.status, { backgroundColor: usernameError ? colors.loss : colors.win }]}>
                {usernameError ? (
                  <X size={16} color={colors.text} strokeWidth={3} />
                ) : (
                  <Check size={16} color={colors.text} strokeWidth={3} />
                )}
              </View>
            ) : null
          }
        />
        {serverError && !serverError.field ? (
          <Text style={[type.bodySmall, { color: colors.leaderText }]}>{serverError.message}</Text>
        ) : null}
        {suggestions.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
            {suggestions.map((s) => (
              <Press key={s} onPress={() => setUsername(s)} style={styles.chip} accessibilityLabel={`Use @${s}`}>
                <Text style={styles.chipText}>@{s}</Text>
              </Press>
            ))}
          </ScrollView>
        ) : null}
      </View>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  status: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chip: {
    backgroundColor: colors.divider,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    minHeight: 40,
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
});
