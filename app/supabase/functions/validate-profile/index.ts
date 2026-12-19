// Creates or updates the caller's profile after server-side checks (docs/PRD.md, Safety):
// first name and username filter, unique username, and the birth-year gate for email sign-ups.
// Apple and Google sign-ups get no age question, so birth_year stays null for them.
import { checkFirstName, checkUsername, oldEnough } from '../_shared/filter.ts';
import { adminClient, caller, cors, json } from '../_shared/server.ts';

const TONES = ['primary', 'win', 'highlight', 'soft', 'ink'] as const;

type Body = { firstName?: unknown; username?: unknown; birthYear?: unknown };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const user = await caller(req, admin);
  if (!user) return json({ error: 'unauthorized' }, 401);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';

  const nameProblem = checkFirstName(firstName);
  if (nameProblem) return json({ error: 'bad_first_name', message: nameProblem }, 422);
  const usernameProblem = checkUsername(username);
  if (usernameProblem) return json({ error: 'bad_username', message: usernameProblem }, 422);

  const { data: existing } = await admin.from('profiles').select('id').eq('id', user.id).maybeSingle();

  // Birth year: required once, for email sign-ups only. Store only the year.
  let birthYear: number | null = null;
  if (!existing && user.app_metadata?.provider === 'email') {
    const year = Number(body.birthYear);
    if (!Number.isInteger(year)) return json({ error: 'birth_year_required' }, 422);
    if (!oldEnough(year)) return json({ error: 'too_young' }, 403);
    birthYear = year;
  }

  if (existing) {
    const { error } = await admin.from('profiles')
      .update({ first_name: firstName, username })
      .eq('id', user.id);
    if (error) return error.code === '23505' ? json({ error: 'username_taken' }, 409) : json({ error: 'server' }, 500);
  } else {
    const { error } = await admin.from('profiles').insert({
      id: user.id,
      first_name: firstName,
      username,
      avatar_tone: TONES[Math.floor(Math.random() * TONES.length)],
    });
    if (error) return error.code === '23505' ? json({ error: 'username_taken' }, 409) : json({ error: 'server' }, 500);
    const { error: privateError } = await admin.from('profile_private').insert({ id: user.id, birth_year: birthYear });
    if (privateError) {
      await admin.from('profiles').delete().eq('id', user.id);
      return json({ error: 'server' }, 500);
    }
  }

  return json({ ok: true });
});
