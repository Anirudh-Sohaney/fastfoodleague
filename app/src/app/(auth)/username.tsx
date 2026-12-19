import { useLocalSearchParams } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Field } from '@/components/Field';
import { StackScreen } from '@/components/StackScreen';
import { Button, Press } from '@/components/ui';
import { seedProfiles, seedStrangers } from '@/data/mock';
import { useStore } from '@/data/store';
import { haptic } from '@/lib/haptics';
import { colors, fonts, radius, space } from '@/theme/tokens';

const TAKEN = new Set([...seedProfiles, ...seedStrangers].map((p) => p.username));

// Quick client check for instant feedback. The real gate is the
// `validate-profile` Edge Function (look-alikes, repeats, slurs, joke names).
function check(u: string): string | null {
  if (u.length < 3) return 'At least 3 characters';
  if (u.length > 20) return '20 characters max';
  if (!/^[a-z0-9_.]+$/.test(u)) return 'Letters, numbers, _ and . only';
  if (TAKEN.has(u)) return 'Taken';
  return null;
}

export default function Username() {
  // birthYear only comes from the email sign-up; Apple and Google skip it.
  const { birthYear, name: given } = useLocalSearchParams<{ birthYear?: string; name?: string }>();
  const { signIn } = useStore();
  const [name, setName] = useState(given ?? '');
  const [username, setUsername] = useState('');
  const problem = username ? check(username) : null;
  const ok = name.trim().length > 0 && username.length > 0 && !problem;

  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const suggestions = base ? [`${base}nuggets`, `${base}eats`, `${base}.fries`].filter((s) => !check(s)) : [];

  return (
    <StackScreen
      title="Pick your name"
      footer={
        <Button
          label="Let’s eat"
          disabled={!ok}
          onPress={() => {
            haptic.success();
            signIn({ firstName: name.trim(), username, birthYear: Number(birthYear) || null }, { isNew: true });
          }}
        />
      }
    >
      <View style={{ gap: space.xl }}>
        <Field
          label="First name"
          hideLabel
          value={name}
          onChangeText={setName}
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
          onChangeText={(t) => setUsername(t.toLowerCase().replace(/\s/g, ''))}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus={!!given}
          placeholder="username"
          hint={problem}
          error={!!problem}
          trailing={
            username ? (
              <View style={[styles.status, { backgroundColor: problem ? colors.loss : colors.win }]}>
                {problem ? (
                  <X size={16} color={colors.text} strokeWidth={3} />
                ) : (
                  <Check size={16} color={colors.text} strokeWidth={3} />
                )}
              </View>
            ) : null
          }
        />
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
