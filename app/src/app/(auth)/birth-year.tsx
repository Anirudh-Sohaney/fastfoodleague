import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Field } from '@/components/Field';
import { StackScreen } from '@/components/StackScreen';
import { Button } from '@/components/ui';
import { deleteAccount } from '@/lib/auth';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { colors, space, type } from '@/theme/tokens';

const MIN_AGE = 13;

export default function BirthYear() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  const [year, setYear] = useState('');
  const [blocked, setBlocked] = useState(false);
  const thisYear = new Date().getFullYear();
  const n = Number(year);
  const valid = year.length === 4 && n >= thisYear - 100 && n <= thisYear;

  if (blocked) {
    return (
      <StackScreen back={false}>
        <View style={styles.blocked}>
          <Text accessibilityRole="header" style={[type.display, { textAlign: 'center' }]}>
            Not yet
          </Text>
          <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>
            Fast Food League isn’t available for you right now.
          </Text>
        </View>
      </StackScreen>
    );
  }

  return (
    <StackScreen
      title="What year were you born?"
      footer={
        <Button
          label="Continue"
          disabled={!valid}
          onPress={() => {
            // Born this year minus 13 could still be 12; only clearly-old-enough years pass.
            if (thisYear - n - 1 < MIN_AGE) {
              setBlocked(true);
              // Don't keep an under-13's email: remove the account the code step just created.
              if (supabaseConfigured) {
                supabase.auth.getSession().then(({ data }) => {
                  if (data.session) deleteAccount().catch(() => {});
                });
              }
            }
            else router.push({ pathname: '/username', params: { birthYear: year, name: name ?? '' } });
          }}
        />
      }
    >
      <Field
        label="Birth year"
        hideLabel
        big
        value={year}
        onChangeText={(t) => setYear(t.replace(/\D/g, '').slice(0, 4))}
        keyboardType="number-pad"
        autoFocus
        placeholder="YYYY"
        hint="Only the year is stored."
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  blocked: { paddingTop: 160, alignItems: 'center', gap: space.md },
});
