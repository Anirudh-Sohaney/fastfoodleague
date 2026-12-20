// Settings → Profile photo. The app uploads a resized JPEG to avatar-uploads/{user_id}/{uuid}.jpg,
// then calls this function. Every photo goes through AWS Rekognition content moderation before
// anyone can see it. Approved photos are copied into the avatars bucket (readable by the owner and
// friends only); flagged ones are deleted and logged. Body: { path } to set, { remove: true } to clear.
//
// Secrets (Supabase → Edge Functions → Secrets): AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
// AWS_REGION. The IAM user needs only rekognition:DetectModerationLabels.
import { DetectModerationLabelsCommand, RekognitionClient } from 'npm:@aws-sdk/client-rekognition@3';
import { adminClient, caller, cors, json } from '../_shared/server.ts';

const DAILY_ATTEMPTS = 10;
const MAX_BYTES = 2 * 1024 * 1024;
// Rekognition reports a label only when it's at least this sure. Kept low on purpose: for a 13+
// app a false "no" costs the user one retry, a false "yes" shows something bad to their friends.
const MIN_CONFIDENCE = 50;
const UPLOAD = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\.jpg$/;

function rekognition() {
  const accessKeyId = Deno.env.get('AWS_ACCESS_KEY_ID');
  const secretAccessKey = Deno.env.get('AWS_SECRET_ACCESS_KEY');
  if (!accessKeyId || !secretAccessKey) return null;
  return new RekognitionClient({
    region: Deno.env.get('AWS_REGION') ?? 'us-east-1',
    credentials: { accessKeyId, secretAccessKey },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const user = await caller(req, admin);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const body = await req.json().catch(() => ({}));

  const { data: profile } = await admin.from('profiles').select('avatar_path').eq('id', user.id).single();
  if (!profile) return json({ error: 'not_found' }, 404);

  if (body.remove === true) {
    if (profile.avatar_path) {
      await admin.from('profiles').update({ avatar_path: null }).eq('id', user.id);
      await admin.storage.from('avatars').remove([profile.avatar_path]);
    }
    return json({ ok: true, path: null });
  }

  const path = typeof body.path === 'string' ? body.path : '';
  const match = UPLOAD.exec(path);
  if (!match || match[1] !== user.id) return json({ error: 'bad_path' }, 400);
  const discard = () => admin.storage.from('avatar-uploads').remove([path]);

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from('avatar_checks')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_ATTEMPTS) {
    await discard();
    return json({ error: 'too_many' }, 429);
  }

  const { data: file } = await admin.storage.from('avatar-uploads').download(path);
  if (!file) return json({ error: 'missing_upload' }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  // JPEG only (the app always sends one), and small: the app resizes to 512 px.
  if (bytes.length > MAX_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    await discard();
    return json({ error: 'bad_image' }, 400);
  }

  const client = rekognition();
  // Fail closed: without moderation nothing is published.
  if (!client) {
    await discard();
    return json({ error: 'not_configured' }, 503);
  }
  let labels: string[];
  try {
    const result = await client.send(
      new DetectModerationLabelsCommand({ Image: { Bytes: bytes }, MinConfidence: MIN_CONFIDENCE }),
    );
    // Any label at all rejects: explicit or suggestive content, swimwear/underwear, violence,
    // gore, drugs, tobacco, alcohol, gambling, rude gestures and hate symbols.
    labels = [...new Set((result.ModerationLabels ?? []).map((l) => l.ParentName || l.Name || 'unknown'))];
  } catch {
    await discard();
    return json({ error: 'check_failed' }, 502);
  }

  const approved = labels.length === 0;
  await admin.from('avatar_checks').insert({ user_id: user.id, approved, labels });
  if (!approved) {
    await discard();
    return json({ ok: false, error: 'rejected' });
  }

  const finalPath = `${user.id}/${crypto.randomUUID()}.jpg`;
  const { error: copyError } = await admin.storage
    .from('avatars')
    .upload(finalPath, bytes, { contentType: 'image/jpeg', upsert: false });
  await discard();
  if (copyError) return json({ error: 'server' }, 500);

  const { error: saveError } = await admin.from('profiles').update({ avatar_path: finalPath }).eq('id', user.id);
  if (saveError) {
    await admin.storage.from('avatars').remove([finalPath]);
    return json({ error: 'server' }, 500);
  }
  if (profile.avatar_path) await admin.storage.from('avatars').remove([profile.avatar_path]);
  return json({ ok: true, path: finalPath });
});
