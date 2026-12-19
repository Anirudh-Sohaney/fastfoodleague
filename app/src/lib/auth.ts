// Supabase Auth and profile calls for the sign-in flow. Screens show the messages returned here;
// none of them reveal anything a server check found beyond what the user can fix.
import { FunctionsHttpError, isAuthApiError } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { supabase } from './supabase';
import type { Database } from './database.types';

export type MyProfile = Database['public']['Functions']['get_my_profile']['Returns'][number];
export type Result = { ok: true } | { ok: false; field?: 'name' | 'username' | 'email' | 'code'; message: string; tooYoung?: boolean };

const NETWORK = 'Can’t reach the server. Check your connection and try again.';

function authMessage(e: unknown, fallback: string): string {
  if (!isAuthApiError(e)) return NETWORK;
  // The project-wide email cap (a few an hour on Supabase's built-in mailer) is different from
  // the once-a-minute limit per address, so say which one it is.
  if (e.code === 'over_email_send_rate_limit') {
    return 'We’ve hit our email limit for now. Try again in an hour.';
  }
  if (e.status === 429 || e.code === 'over_request_rate_limit') {
    return 'Too many tries. Wait a minute, then try again.';
  }
  return fallback;
}

/** Email a 6-digit code. Sign-in never creates an account; sign-up does. */
// Where the sign-in link in the email lands: this app (exp://… in Expo Go, fastfoodleague://… in builds).
export const AUTH_REDIRECT = Linking.createURL('auth');

/**
 * Email a sign-in code (and link). Sign-in never creates an account; sign-up does, and keeps the
 * first name so the username step can prefill it if the user comes back through the link.
 */
export async function sendCode(email: string, mode: 'signin' | 'signup', firstName?: string): Promise<Result> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: mode === 'signup',
      emailRedirectTo: AUTH_REDIRECT,
      data: mode === 'signup' && firstName ? { first_name: firstName } : undefined,
    },
  });
  if (!error) return { ok: true };
  if (mode === 'signin' && isAuthApiError(error) && (error.code === 'otp_disabled' || error.status === 422)) {
    return { ok: false, field: 'email', message: 'No account with that email. Sign up instead?' };
  }
  if (isAuthApiError(error) && error.code === 'email_address_invalid') {
    return { ok: false, field: 'email', message: 'That email doesn’t look right. Check for typos?' };
  }
  if (isAuthApiError(error) && error.code === 'email_address_not_authorized') {
    // Supabase's built-in mailer only reaches the project team until a custom SMTP sender is set up.
    return { ok: false, field: 'email', message: 'We can’t send codes to that email yet.' };
  }
  return { ok: false, field: 'email', message: authMessage(error, 'Couldn’t send a code to that email.') };
}

export async function verifyCode(email: string, code: string): Promise<Result> {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
  if (!error) return { ok: true };
  return { ok: false, field: 'code', message: authMessage(error, 'That code didn’t work. Check it or send a new one.') };
}

/** The signed-in user's profile, or null when they haven't finished sign-up. Throws on network errors. */
export async function fetchMyProfile(): Promise<MyProfile | null> {
  const { data, error } = await supabase.rpc('get_my_profile');
  if (error) throw error;
  return data?.[0] ?? null;
}

export async function usernameAvailable(username: string): Promise<boolean | null> {
  const { data, error } = await supabase.rpc('username_available', { name: username });
  return error ? null : data;
}

/** Create (or rename) the profile through validate-profile, which runs the real name checks. */
export async function saveProfile(input: { firstName: string; username: string; birthYear: number | null }): Promise<Result> {
  const { error } = await supabase.functions.invoke('validate-profile', { body: input });
  if (!error) return { ok: true };
  if (!(error instanceof FunctionsHttpError)) return { ok: false, message: NETWORK };
  const body = await error.context.json().catch(() => ({}));
  switch (body.error) {
    case 'username_taken':
      return { ok: false, field: 'username', message: 'Taken' };
    case 'bad_username':
      return { ok: false, field: 'username', message: body.message ?? 'Pick a different username.' };
    case 'bad_first_name':
      return { ok: false, field: 'name', message: body.message ?? 'Use your real first name.' };
    case 'too_young':
      return { ok: false, message: 'Not available', tooYoung: true };
    case 'birth_year_required':
      return { ok: false, message: 'Add your birth year first.' };
    default:
      return { ok: false, message: 'Something went wrong. Try again.' };
  }
}

/** Deletes the auth user and everything that cascades from it, then clears the local session. */
export async function deleteAccount(): Promise<boolean> {
  const { error } = await supabase.functions.invoke('delete-account', { body: {} });
  if (error) return false;
  await supabase.auth.signOut({ scope: 'local' });
  return true;
}

export async function signOut() {
  await supabase.auth.signOut();
}

/** Sign in from the email link's redirect (tokens arrive in the URL fragment). */
export async function sessionFromUrl(url: string): Promise<Result> {
  const raw = url.includes('#') ? url.split('#')[1] : (url.split('?')[1] ?? '');
  const params = new URLSearchParams(raw);
  const err = params.get('error_description') ?? params.get('error');
  if (err) {
    return { ok: false, message: /expired|invalid/i.test(err) ? 'That link expired. Request a new code.' : 'That link didn’t work.' };
  }
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  if (!access_token || !refresh_token) return { ok: false, message: 'That link didn’t work.' };
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  return error ? { ok: false, message: authMessage(error, 'That link didn’t work.') } : { ok: true };
}

/** First name given at sign-up, kept on the auth user until the profile exists. */
export async function pendingFirstName(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const name = data.session?.user.user_metadata?.first_name;
  return typeof name === 'string' ? name : '';
}
