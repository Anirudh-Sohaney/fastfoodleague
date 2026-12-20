// Settings → Delete account. Deleting the auth user cascades to the profile, visits, feed posts,
// badges, friendships, rivalries and reports (see the core migration's foreign keys).
// Receipt photos in Storage get removed here too once the receipt pipeline lands.
import { adminClient, caller, cors, json } from '../_shared/server.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const user = await caller(req, admin);
  if (!user) return json({ error: 'unauthorized' }, 401);

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json({ error: 'server' }, 500);
  return json({ ok: true });
});
