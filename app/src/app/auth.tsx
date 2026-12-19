import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { useStore } from '@/data/store';
import { sessionFromUrl } from '@/lib/auth';
import { colors, space, type } from '@/theme/tokens';

// Landing route for the sign-in link in the email: fastfoodleague://auth#access_token=…
export default function AuthCallback() {
  const url = Linking.useURL();
  const { refreshProfile, auth } = useStore();
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (!url || handled.current) return;
    handled.current = true;
    (async () => {
      const res = await sessionFromUrl(url);
      if (!res.ok) return setError(res.message);
      const next = await refreshProfile();
      if (next === 'error') setError('Signed in, but couldn’t load your profile. Check your connection.');
      // 'signedIn': the guard swaps to the tabs; 'needsProfile': finish sign-up below.
      else if (next === 'signedIn') router.replace('/feed');
    })();
  }, [url, refreshProfile]);

  useEffect(() => {
    if (auth.needsProfile && handled.current) {
      router.replace(auth.needsProfile === 'email' ? '/birth-year' : '/username');
    }
  }, [auth.needsProfile]);

  return (
    <View style={styles.root}>
      {error ? (
        <>
          <Text style={[type.body, { textAlign: 'center' }]}>{error}</Text>
          <Button label="Back to sign in" onPress={() => router.replace('/welcome')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.text} />
          <Text style={type.bodySmall}>Signing you in…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xl, backgroundColor: colors.bg },
});
