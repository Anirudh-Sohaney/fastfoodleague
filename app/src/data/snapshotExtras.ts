import type { supabase } from '@/lib/supabase';
import type { Snapshot } from './serverState';
import type { Photo } from './types';

export type SigningCache = Map<string, { uri: string; until: number }>;

async function photos(
  client: typeof supabase,
  rows: Snapshot['avatars'],
  signed: SigningCache,
  signal: AbortSignal,
) {
  const out = new Map<string, Photo>();
  if (!rows) {
    const result = await client.rpc('friend_avatars').abortSignal(signal);
    if (result.error) return out;
    rows = result.data;
  }
  if (signal.aborted) return out;
  const now = Date.now();
  const stale = rows.map((r) => r.avatar_path).filter((path) => (signed.get(path)?.until ?? 0) < now + 3600_000);
  if (stale.length) {
    const { data: urls } = await client.storage.from('avatars').createSignedUrls(stale, 86400);
    if (signal.aborted) return out;
    urls?.forEach((u) => {
      if (u.path && u.signedUrl) signed.set(u.path, { uri: u.signedUrl, until: now + 86400_000 });
    });
  }
  rows.forEach((r) => {
    const url = signed.get(r.avatar_path);
    if (url && url.until > now) out.set(r.id, { uri: url.uri, key: r.avatar_path });
  });
  return out;
}

/** Fill only gaps in this response. Recheck previously searched players on every refresh. */
export async function snapshotExtras(
  client: typeof supabase,
  snapshot: Snapshot,
  searches: string[],
  signed: SigningCache,
  signal: AbortSignal,
) {
  const known = new Set([...snapshot.cards, ...snapshot.candidates].map((c) => c.id));
  const missing = searches.filter((id) => !known.has(id));
  const ids = [...new Set([...snapshot.candidates.map((c) => c.id), ...searches])].filter(
    (id) => !snapshot.records[id],
  );
  // Storage signing has no AbortSignal option. Don't let a hung request block the league.
  const empty = new Map<string, Photo>();
  const [records, cards, faces] = await Promise.all([
    ids.length ? client.rpc('rivalry_records', { ids }).abortSignal(signal) : null,
    missing.length ? client.rpc('public_cards', { ids: missing }).abortSignal(signal) : null,
    Promise.race([
      photos(client, snapshot.avatars, signed, signal).catch(() => empty),
      new Promise<Map<string, Photo>>((resolve) => {
        signal.addEventListener('abort', () => resolve(empty), { once: true });
      }),
    ]),
  ]);
  if (records?.error || cards?.error) throw records?.error ?? cards?.error;
  return {
    cards: cards ? [...snapshot.cards, ...cards.data] : snapshot.cards,
    records: records ? { ...snapshot.records, ...(records.data as Snapshot['records']) } : snapshot.records,
    faces,
  };
}
