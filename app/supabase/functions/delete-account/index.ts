// Settings → Delete account. Deleting the auth user cascades to the profile, visits, feed posts,
// badges, friendships, rivalries and reports (see the core migration's foreign keys).
// Profile and receipt photos are removed below.
import { adminClient, caller, cors, json } from '../_shared/server.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const user = await caller(req, admin);
  if (!user) return json({ error: 'unauthorized' }, 401);

  // Photos live in Storage, which doesn't cascade: remove the user's folders first.
  for (const bucket of ['avatars', 'avatar-uploads', 'receipts']) {
    const { data: files } = await admin.storage.from(bucket).list(user.id, { limit: 1000 });
    if (files?.length) await admin.storage.from(bucket).remove(files.map((f) => `${user.id}/${f.name}`));
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json({ error: 'server' }, 500);
  return json({ ok: true });
});
