// The app's half of the receipt pipeline (docs/PRD.md "Receipt pipeline"): get a capture token,
// read the photo with ML Kit on the phone, then upload it and let submit-receipt decide. The app
// never scores anything; it only shows the server's answer.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ParsedReceipt } from '@/data/types';
import { supabase } from '@/lib/supabase';
import { uuid } from '@/lib/uuid';
import { parseReceipt, toRows, type Missing, type OcrLine, type ParseResult, type ReadReceipt } from './parse';

export type CaptureToken = { token: string; expiresAt: number };
export type Outcome =
  | { kind: 'counted'; points: number }
  | { kind: 'held' }
  | { kind: 'duplicate' }
  | { kind: 'unverified' }
  | { kind: 'error'; message: string };

const NETWORK = 'Couldn’t send the receipt. Check your connection and try again.';
const WIDTH = 1000;
const MAX_BYTES = 400 * 1024;

/** One-time token for this camera session: single use, 5 minutes. */
export async function captureToken(): Promise<CaptureToken | null> {
  const { data, error } = await supabase.rpc('capture_token');
  const issued = data as { token?: string; expiresAt?: string } | null;
  if (error || !issued?.token || !issued.expiresAt) return null;
  return { token: issued.token, expiresAt: Date.parse(issued.expiresAt) };
}

/** The Power Day multiplier for a receipt logged now, for the confirm sheet's preview. */
export async function previewMultiplier(): Promise<number> {
  const { data, error } = await supabase.rpc('receipt_multiplier');
  return error || typeof data !== 'number' ? 1 : data;
}

/**
 * Read a photo on the phone. 'unavailable' when ML Kit isn't in this build (Expo Go, or an older
 * dev build); null when it found no text. `text` is the receipt row by row, which the server's
 * format check reads.
 */
export async function readPhoto(
  uri: string,
  now = new Date(),
): Promise<{ parsed: ParseResult; text: string } | null | 'unavailable'> {
  let recognizeText: typeof import('@infinitered/react-native-mlkit-text-recognition').recognizeText;
  try {
    // Loaded on first use so a build without the native module still opens the camera.
    ({ recognizeText } = await import('@infinitered/react-native-mlkit-text-recognition'));
  } catch {
    return 'unavailable';
  }
  let lines: OcrLine[];
  try {
    const result = await recognizeText(uri);
    lines = result.blocks.flatMap((b) => b.lines.map((l) => ({ text: l.text, frame: l.frame, words: l.elements.map((e) => e.frame) })));
  } catch {
    return null;
  }
  if (lines.length === 0) return null;
  const parsed = parseReceipt(lines, now);
  // TESTING ONLY (local test builds): keep what was read so a misread can be replayed. Never blocks the scan.
  if (process.env.EXPO_PUBLIC_DEV_SKIP === '1') {
    void supabase.from('scan_debug').insert({ lines, parsed }).then(() => {}, () => {});
  }
  return { parsed, text: toRows(lines).join('\n') };
}

/** What the confirm sheet shows. */
export function toParsed(r: ReadReceipt): ParsedReceipt {
  return {
    chain: r.chain,
    storeNumber: r.storeNumber ?? '',
    purchasedAt: r.purchasedAt,
    totalCents: r.totalCents,
    orderNumber: r.orderNumber,
    lines: r.lines,
  };
}

/** About 1000 px wide, under 400 KB. Re-encoding drops EXIF, including location. */
async function prepare(uri: string, width: number) {
  const context = ImageManipulator.manipulate(uri);
  if (width > WIDTH) context.resize({ width: WIDTH });
  const image = await context.renderAsync();
  for (const compress of [0.7, 0.5, 0.35]) {
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
    const bytes = Uint8Array.from(atob(saved.base64!), (c) => c.charCodeAt(0));
    if (bytes.length <= MAX_BYTES) return bytes;
  }
  throw new Error('too_big');
}

/** Upload the photo to receipts/{user}/…, then ask submit-receipt to check and score it. */
export async function submitReceipt(
  userId: string,
  token: string,
  photo: { uri: string; width: number },
  receipt: ReadReceipt,
  text: string,
): Promise<Outcome> {
  let bytes: Uint8Array;
  try {
    bytes = await prepare(photo.uri, photo.width);
  } catch {
    return { kind: 'error', message: 'Couldn’t prepare the photo. Try again.' };
  }
  const path = `${userId}/${uuid()}.jpg`;
  const upload = await supabase.storage.from('receipts').upload(path, bytes, { contentType: 'image/jpeg' });
  if (upload.error) return { kind: 'error', message: NETWORK };

  const { data, error } = await supabase.functions.invoke('submit-receipt', { body: { token, path, receipt: { ...receipt, text } } });
  if (error) {
    if (!(error instanceof FunctionsHttpError)) return { kind: 'error', message: NETWORK };
    const body = await error.context.json().catch(() => ({}));
    if (body.error === 'duplicate') return { kind: 'duplicate' };
    if (body.error === 'unverified') return { kind: 'unverified' };
    if (body.error === 'too_many') return { kind: 'error', message: 'You can log 10 receipts an hour. Try again in a bit.' };
    return { kind: 'error', message: NETWORK };
  }
  if (data?.status === 'counted') return { kind: 'counted', points: data.points };
  if (data?.status === 'held') return { kind: 'held' };
  return { kind: 'error', message: NETWORK };
}

export type Problem = { title: string; body: string };

const HOLD_STEADY = 'Lay it flat in good light, fill the frame and hold steady.';

/** What to tell the user when the photo couldn't be read, by the first field that's missing. */
export function readProblem(missing: Missing[]): Problem {
  if (missing.length >= 3) return { title: 'Couldn’t read the receipt', body: HOLD_STEADY };
  switch (missing[0]) {
    case 'chain':
      return {
        title: 'Couldn’t find the restaurant',
        body: 'Get the restaurant name at the top of the receipt in frame. Only supported chains count, like McDonald’s, Taco Bell and Chick-fil-A.',
      };
    case 'date':
      return { title: 'Couldn’t read the date', body: `Get the date on the receipt in frame. ${HOLD_STEADY}` };
    case 'time':
      return { title: 'Couldn’t read the time', body: `Get the time printed by the date in frame. ${HOLD_STEADY}` };
    default:
      return { title: 'Couldn’t read the total', body: `Get the line that says TOTAL in frame. ${HOLD_STEADY}` };
  }
}

/**
 * The server's public receipt rules, checked on the phone first so the user hears exactly
 * what's wrong. Keep in step with record_receipt. The anti-cheat checks stay server-only.
 */
export function ruleProblem(r: ReadReceipt, now = Date.now()): Problem | null {
  const at = Date.parse(r.purchasedAt);
  if (at > now + 10 * 60_000) {
    return { title: 'The date looks wrong', body: 'The receipt reads as a future date. Rescan with the date and time in focus.' };
  }
  if (at < now - 48 * 3600_000) {
    return { title: 'This receipt is too old', body: 'Receipts count for 48 hours after the order. Log your next one sooner.' };
  }
  if (r.totalCents < 100) return readProblem(['total']);
  return null;
}

/**
 * Asks the server whether this receipt was already logged or the hourly limit is reached,
 * before the confirm sheet. A failed check returns null: submit-receipt still decides.
 */
export async function precheckProblem(r: ReadReceipt): Promise<Problem | null> {
  const { data } = await supabase.rpc('check_receipt', {
    chain: r.chain,
    store_number: r.storeNumber,
    purchased_at: r.purchasedAt,
    total_cents: r.totalCents,
    order_number: r.orderNumber,
  });
  if (data === 'duplicate') return { title: 'Already logged', body: 'This receipt was already logged. Each receipt counts once.' };
  if (data === 'too_many') return { title: 'That’s 10 this hour', body: 'You can log 10 receipts an hour. Try again in a bit.' };
  return null;
}
