// The app's half of the receipt pipeline (docs/PRD.md "Receipt pipeline"): get a capture token,
// read the photo with ML Kit on the phone, then upload it and let submit-receipt decide. The app
// never scores anything; it only shows the server's answer.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ParsedReceipt } from '@/data/types';
import { supabase } from '@/lib/supabase';
import { uuid } from '@/lib/uuid';
import { parseReceipt, toRows, type OcrLine, type ParseResult, type ReadReceipt } from './parse';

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
  return { parsed: parseReceipt(lines, now), text: toRows(lines).join('\n') };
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
    if (body.error === 'too_many') return { kind: 'error', message: 'Too many receipts this hour. Try again later.' };
    return { kind: 'error', message: NETWORK };
  }
  if (data?.status === 'counted') return { kind: 'counted', points: data.points };
  if (data?.status === 'held') return { kind: 'held' };
  return { kind: 'error', message: NETWORK };
}
