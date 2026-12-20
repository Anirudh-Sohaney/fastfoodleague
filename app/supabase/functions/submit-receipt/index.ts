// Log a receipt. The app reads the receipt with on-device OCR, uploads the photo to
// receipts/{user_id}/{uuid}.jpg, then calls this with the capture token, the photo path and the
// fields it read. This function runs the request checks (rate limit, capture token, photo) and the
// line-item math, then public.record_receipt runs the rest (chain, 48-hour window, $1 minimum,
// exact reuse, shared receipt, strikes) and scores it. See docs/PRD.md "Fake receipt defense".
//
// Also here: the photo's perceptual hash (check 7, compared in record_receipt) and the receipt
// format (check 12).
//
// Phase 1: the fields and text come from the phone. Before public launch the server reads the
// photo itself (check 5, serverRead below) and only its fields are used; device attestation
// (check 2), recapture (9) and AI-image detection (10) come with it.
//
// Responses never say which check failed: { status: 'counted' | 'held', points, ... },
// { error: 'duplicate' } (the only specific message) or { error: 'unverified' }.
import jpeg from 'npm:jpeg-js@0.4.4';
import { phash } from '../_shared/phash.ts';
import { formatFails } from '../_shared/receiptFormat.ts';
import { adminClient, caller, cors, json } from '../_shared/server.ts';

const HOURLY_SUBMISSIONS = 10;
const TOKEN_MINUTES = 5;
const MIN_BYTES = 20 * 1024;
const MAX_BYTES = 400 * 1024;
const PHOTO = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\.jpg$/;
const UUID = /^[0-9a-f-]{36}$/;

type Admin = ReturnType<typeof adminClient>;
type Fields = {
  chain: string;
  storeNumber: string | null;
  purchasedAt: string;
  totalCents: number;
  subtotalCents: number | null;
  taxCents: number | null;
  orderNumber: string | null;
  lines: { label: string; amount: string }[];
  /** The receipt's text, row by row, for the format check. */
  text: string | null;
};

const cents = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 10_000_00 ? (v as number) : null);
const text = (v: unknown, max = 40) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null);

/** The fields the app sent, or null if the shape is wrong. */
function readFields(raw: unknown): Fields | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const chain = text(r.chain);
  const totalCents = cents(r.totalCents);
  const purchasedAt = typeof r.purchasedAt === 'string' ? r.purchasedAt : '';
  if (!chain || totalCents === null || Number.isNaN(Date.parse(purchasedAt))) return null;
  const lines = Array.isArray(r.lines) ? r.lines.slice(0, 80) : [];
  return {
    chain,
    storeNumber: text(r.storeNumber, 12),
    purchasedAt: new Date(purchasedAt).toISOString(),
    totalCents,
    subtotalCents: cents(r.subtotalCents),
    taxCents: cents(r.taxCents),
    orderNumber: text(r.orderNumber, 20),
    lines: lines
      .filter((l): l is { label: string; amount: string } =>
        !!l && typeof l.label === 'string' && typeof l.amount === 'string' && /^\d{1,4}\.\d{2}$/.test(l.amount))
      .map((l) => ({ label: l.label.slice(0, 60), amount: l.amount })),
    text: typeof r.text === 'string' ? r.text.slice(0, 8000) : null,
  };
}

/**
 * Check 5 slot: the server's own OCR read of the photo, parsed with src/lib/receipt/parse.ts.
 * Returns null until a provider is set up; then its fields replace the app's and any disagreement
 * is a tampering reject.
 */
async function serverRead(_photo: Uint8Array): Promise<Fields | null> {
  return null;
}

/** Check 11: items + tax = total within $0.05, tax 0–12% of the subtotal, at least one item. */
function mathFails(f: Fields): boolean {
  if (f.lines.length === 0 || f.taxCents === null) return true;
  const items = f.lines.reduce((sum, l) => sum + Math.round(Number(l.amount) * 100), 0);
  const subtotal = f.subtotalCents ?? items;
  if (Math.abs(items + f.taxCents - f.totalCents) > 5 && Math.abs(subtotal + f.taxCents - f.totalCents) > 5) return true;
  return subtotal <= 0 || f.taxCents > subtotal * 0.12;
}

/** Check 7's hash, as a string so the 64 bits survive JSON. null if the JPEG won't decode. */
function photoHash(photo: Uint8Array): string | null {
  try {
    const image = jpeg.decode(photo, { useTArray: true, maxMemoryUsageInMB: 64 });
    return phash(image.data, image.width, image.height).toString();
  } catch {
    return null;
  }
}

/**
 * Photos are kept 24 hours, or 7 days for held visits so a review can see them. There's no
 * pg_net on this project for a scheduled HTTP job, so each submission tidies up a batch.
 */
async function deleteExpiredPhotos(admin: Admin) {
  const day = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const week = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const { data } = await admin
    .from('visit_details')
    .select('visit_id, photo_path, visits!inner(status, created_at)')
    .not('photo_path', 'is', null)
    .lt('visits.created_at', day)
    // Filter before LIMIT so 50 held photos can't starve every expired receipt.
    .or(`status.neq.held,created_at.lt.${week}`, { referencedTable: 'visits' })
    .limit(50);
  const expired = (data ?? []).filter((row) => {
    const v = row.visits as unknown as { status: string; created_at: string };
    return v.status !== 'held' || v.created_at < week;
  });
  if (expired.length === 0) return;
  const { error } = await admin.storage.from('receipts').remove(expired.map((r) => r.photo_path as string));
  if (error) return;
  await admin
    .from('visit_details')
    .update({ photo_path: null })
    .in('visit_id', expired.map((r) => r.visit_id));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const user = await caller(req, admin);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const body = await req.json().catch(() => ({}));

  const attempt = (outcome: string) => admin.from('receipt_attempts').insert({ user_id: user.id, outcome });
  const path = typeof body.path === 'string' ? body.path : '';
  const ownPhoto = PHOTO.exec(path)?.[1] === user.id;
  const discard = () => (ownPhoto ? admin.storage.from('receipts').remove([path]) : Promise.resolve());
  const reject = async (reason: string) => {
    await Promise.all([attempt(`rejected:${reason}`), discard()]);
    return json({ error: 'unverified' }, 400);
  };

  // Check 1: at most 10 submissions an hour.
  const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const { count } = await admin
    .from('receipt_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', hourAgo);
  if ((count ?? 0) >= HOURLY_SUBMISSIONS) {
    await discard();
    return json({ error: 'too_many' }, 429);
  }

  // Check 3: a capture token for this user, unused, under 5 minutes old. Spent either way.
  const token = typeof body.token === 'string' && UUID.test(body.token) ? body.token : null;
  if (!token) return reject('token');
  const { data: spent } = await admin
    .from('capture_tokens')
    .update({ used_at: new Date().toISOString() })
    .eq('id', token)
    .eq('user_id', user.id)
    .is('used_at', null)
    .gte('issued_at', new Date(Date.now() - TOKEN_MINUTES * 60 * 1000).toISOString())
    .select('issued_at')
    .maybeSingle();
  if (!spent) return reject('token');

  // Check 4: the photo is in the caller's folder, uploaded after the token, a JPEG of 20–400 KB.
  if (!ownPhoto) return reject('photo');
  const name = path.split('/')[1];
  const { data: listed } = await admin.storage.from('receipts').list(user.id, { search: name, limit: 1 });
  const object = listed?.find((o) => o.name === name);
  if (!object?.created_at || !(Date.parse(object.created_at) >= Date.parse(spent.issued_at))) return reject('photo');
  const { data: file } = await admin.storage.from('receipts').download(path);
  if (!file) return reject('photo');
  const photo = new Uint8Array(await file.arrayBuffer());
  if (photo.length < MIN_BYTES || photo.length > MAX_BYTES || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) {
    return reject('photo');
  }

  const sent = readFields(body.receipt);
  if (!sent) return reject('fields');
  const fields = (await serverRead(photo)) ?? sent;

  const failures: string[] = [];
  if (mathFails(fields)) failures.push('line_math');
  if (formatFails(fields)) failures.push('format');

  const { data: result, error } = await admin.rpc('record_receipt', {
    who: user.id,
    chain: fields.chain,
    store_number: fields.storeNumber,
    purchased_at: fields.purchasedAt,
    total_cents: fields.totalCents,
    order_number: fields.orderNumber,
    photo_path: path,
    failures,
    photo_hash: photoHash(photo),
  });

  if (error) {
    if (error.message.includes('duplicate_receipt')) {
      await Promise.all([attempt('duplicate'), discard()]);
      return json({ error: 'duplicate' }, 409);
    }
    if (error.message.includes('invalid_receipt')) return reject('rules');
    await discard();
    return json({ error: 'server' }, 500);
  }

  await Promise.all([attempt(result.status), deleteExpiredPhotos(admin).catch(() => {})]);
  return json(result);
});
