// Sends one friends-chat message after the checks in docs/PRD.md (section 6, Friends chat):
// friends only, limits, slur filter, contact info, then OpenAI's free Moderation API.
// Only this function writes messages. Refusals are logged without the text.
import { checkMessage } from '../_shared/filter.ts';
import { adminClient, caller, cors, json } from '../_shared/server.ts';

const MAX_LENGTH = 300;
const PER_MINUTE = 20;
// This many refused messages in 10 minutes pauses sending until the oldest is 10 minutes old.
const PAUSE_AFTER = 5;
const KEEP_DAYS = 30;
// Delivered anyway, so a friend asking for help reaches their friend; the sender gets a 988 note.
// Self-harm instructions are still refused.
const SUPPORT = ['self-harm', 'self-harm/intent'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Verdict = { flagged: string[]; support: boolean };

/** OpenAI moderation. 'off' without a key; null when the check failed (the message isn't sent). */
async function moderate(text: string): Promise<Verdict | 'off' | null> {
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return 'off';
  try {
    const res = await fetch('https://api.openai.com/v1/moderations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'omni-moderation-latest', input: text }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const result = (await res.json())?.results?.[0];
    if (!result?.categories) return null;
    const hits = Object.entries(result.categories as Record<string, boolean>)
      .filter(([, on]) => on)
      .map(([category]) => category);
    return { flagged: hits.filter((c) => !SUPPORT.includes(c)), support: hits.some((c) => SUPPORT.includes(c)) };
  } catch {
    return null;
  }
}

function clean(text: string): string {
  return text
    .replace(/[​-‏‪-‮⁠-⁤﻿]/g, '') // invisible characters used to dodge filters
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const user = await caller(req, admin);
  if (!user) return json({ error: 'unauthorized' }, 401);

  let body: { to?: unknown; text?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const to = typeof body.to === 'string' && UUID.test(body.to) ? body.to : null;
  const text = typeof body.text === 'string' ? clean(body.text) : '';
  if (!to || !text) return json({ error: 'bad_request' }, 400);
  if (text.length > MAX_LENGTH) return json({ error: 'too_long' }, 422);
  const me = user.id;

  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const [friendship, sent, refused] = await Promise.all([
    admin.from('friendships').select('id').eq('status', 'accepted')
      .or(`and(requester_id.eq.${me},addressee_id.eq.${to}),and(requester_id.eq.${to},addressee_id.eq.${me})`)
      .maybeSingle(),
    admin.from('messages').select('id', { count: 'exact', head: true })
      .eq('sender_id', me).gte('created_at', since(60_000)),
    admin.from('message_rejections').select('id', { count: 'exact', head: true })
      .eq('sender_id', me).gte('created_at', since(600_000)),
  ]);
  if (friendship.error || sent.error || refused.error) return json({ error: 'server' }, 500);
  if (!friendship.data) return json({ error: 'not_friends' }, 403);
  if ((refused.count ?? 0) >= PAUSE_AFTER) return json({ error: 'paused' }, 429);
  if ((sent.count ?? 0) >= PER_MINUTE) return json({ error: 'slow_down' }, 429);

  const refuse = async (step: 'slur' | 'contact' | 'ai', categories: string[] = []) => {
    await admin.from('message_rejections').insert({ sender_id: me, recipient_id: to, step, categories });
    return json({ error: 'refused', reason: step }, 422);
  };
  const word = checkMessage(text);
  if (word) return refuse(word);
  const verdict = await moderate(text);
  if (verdict === null) return json({ error: 'moderation_unavailable' }, 503);
  if (verdict !== 'off' && verdict.flagged.length) return refuse('ai', verdict.flagged);

  const { data: message, error } = await admin.from('messages')
    .insert({ sender_id: me, recipient_id: to, body: text })
    .select('id, sender_id, recipient_id, body, created_at, read_at')
    .single();
  if (error) return json({ error: 'server' }, 500);

  // No scheduled jobs for this: every tenth send clears expired messages and refusal logs.
  if (Math.random() < 0.1) {
    const cutoff = since(KEEP_DAYS * 86_400_000);
    await Promise.allSettled([
      admin.from('messages').delete().lt('created_at', cutoff),
      admin.from('message_rejections').delete().lt('created_at', cutoff),
    ]);
  }

  return json({ message, support: verdict !== 'off' && verdict.support });
});
