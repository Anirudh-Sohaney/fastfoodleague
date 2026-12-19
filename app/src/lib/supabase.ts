// Supabase client for the app. Uses only the publishable key, which is safe to ship.
// The secret key lives only in Edge Functions and must never appear in the app or in .env files here.
import 'react-native-url-polyfill/auto';
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import type { Database } from './database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False until app/.env.local has the project URL and publishable key. The app runs on mock data until then. */
export const supabaseConfigured = Boolean(url && publishableKey);

export const supabase = createClient<Database>(
  url ?? 'http://127.0.0.1:54321',
  publishableKey ?? 'not-configured',
  {
    auth: {
      storage: localStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// Refresh the session only while the app is in the foreground.
if (Platform.OS !== 'web' && supabaseConfigured) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
