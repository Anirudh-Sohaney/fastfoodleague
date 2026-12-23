// Turns OCR text into receipt fields. Shared by the phone (ML Kit text) and, later, the
// server's own OCR read, so it must stay pure TypeScript with relative imports only.
// The server decides what counts; this only reads.
import { knownChain } from '../chains';
import { chainFromItems } from '../../../supabase/functions/_shared/signatures';
import { chainRules } from './chainRules';

export type OcrRect = { left: number; top: number; right: number; bottom: number };
/** One line of recognized text. The frame lets us pair item names with prices on the same row. */
export type OcrLine = { text: string; frame?: OcrRect; words?: OcrRect[] };

export type ReceiptLine = { label: string; amount: string };
export type ReadReceipt = {
  chain: string;
  storeNumber: string | null;
  /** ISO time, read as the phone's local time. */
  purchasedAt: string;
  totalCents: number;
  subtotalCents: number | null;
  taxCents: number | null;
  orderNumber: string | null;
  /** Item lines with prices, top to bottom. */
  lines: ReceiptLine[];
  /** Delivery or service fees appear (third-party delivery orders). */
  delivery: boolean;
};
export type Missing = 'chain' | 'date' | 'time' | 'total';
export type ParseResult = { ok: true; receipt: ReadReceipt } | { ok: false; missing: Missing[] };

const MONEY = /(?:^|[^\d.])\$?\s?(\d{1,4}(?:,\d{3})*)[.,](\d{2})(?!\d)/g;
const NOT_ITEMS = /\b(sub\s*-?\s*total|total|tax|change|cash|tender|visa|master\s*card|mastercard|amex|discover|debit|credit|card|balance|due|paid|payment|tip|gratuity|savings|discount|rounding|approved|auth|ref|amount)\b/i;
/** Charity add-ons ("Panda Cares Round Up", "Donation"): never the total, but part of what was paid. */
const DONATION = /\b(donat\w*|round\s*-?\s*up|cares)\b/i;
const DELIVERY = /\b(delivery|service fee|doordash|door dash|uber\s*eats|grubhub|postmates)\b/i;

/** Every currency amount in a row, in cents, left to right. */
function amounts(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(MONEY)) out.push(Number(m[1].replace(/,/g, '')) * 100 + Number(m[2]));
  return out;
}

/**
 * Group OCR lines into visual rows. ML Kit often returns the item name and its price as
 * separate lines; lines whose vertical centers sit within half a line height share a row.
 */
export function toRows(lines: OcrLine[]): string[] {
  const framed = lines.filter((l) => l.frame);
  if (framed.length < lines.length * 0.8) return lines.map((l) => l.text.trim()).filter(Boolean);
  // A tilted photo puts a price at the right edge higher or lower than its item name. The
  // tilt is the median slope from first to last word of each line; compare heights with it removed.
  const cx = (f: OcrRect) => (f.left + f.right) / 2;
  const cy = (f: OcrRect) => (f.top + f.bottom) / 2;
  const slopes = framed
    .map((l) => l.words ?? [])
    .filter((w) => w.length >= 2 && cx(w[w.length - 1]) - cx(w[0]) > 20)
    .map((w) => (cy(w[w.length - 1]) - cy(w[0])) / (cx(w[w.length - 1]) - cx(w[0])))
    .sort((a, b) => a - b);
  const slope = slopes.length ? slopes[Math.floor(slopes.length / 2)] : 0;
  const level = (f: OcrRect) => cy(f) - slope * cx(f);
  const sorted = [...framed].sort((a, b) => level(a.frame!) - level(b.frame!));
  const rows: OcrLine[][] = [];
  for (const line of sorted) {
    const f = line.frame!;
    const height = Math.max(1, f.bottom - f.top);
    // Compare with the whole row, not its first line: stray text beside a receipt (a sticker,
    // a screen) otherwise starts a row that steals a price from its label.
    const row = rows.find((r) => {
      const mid = r.reduce((sum, l) => sum + level(l.frame!), 0) / r.length;
      const tall = Math.max(...r.map((l) => l.frame!.bottom - l.frame!.top));
      return Math.abs(mid - level(f)) < Math.max(height, tall) / 2;
    });
    if (row) row.push(line);
    else rows.push([line]);
  }
  return rows.map((r) => r.sort((a, b) => a.frame!.left - b.frame!.left).map((l) => l.text.trim()).join(' ').trim()).filter(Boolean);
}

/** The first supported chain named near the top of the receipt. */
function findChain(rows: string[]): string | null {
  for (const row of rows.slice(0, 12)) {
    const words = row.replace(/[^A-Za-z0-9À-ÿ'’&-]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    // Try every run of up to 5 words: headers say "Welcome to Taco Bell #031245".
    for (let size = Math.min(5, words.length); size >= 1; size--) {
      for (let i = 0; i + size <= words.length; i++) {
        const name = knownChain(words.slice(i, i + size).join(' '));
        if (name) return name;
      }
    }
  }
  // No name printed (some franchises only print a store number): a menu item only one chain sells.
  return chainFromItems(rows.join('\n'));
}

function firstMatch(rows: string[], patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    for (const row of rows) {
      const m = pattern.exec(row);
      if (m?.[1]) return m[1];
    }
  }
  return null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Year, month (1-12) and day from the first date on the receipt, and the row it's on. */
function findDate(rows: string[]): { ymd: [number, number, number]; row: number } | null {
  for (const [i, row] of rows.entries()) {
    const ymd = dateIn(row);
    if (ymd) return { ymd, row: i };
  }
  return null;
}

function dateIn(row: string): [number, number, number] | null {
  let m = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(row);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(row);
  if (m) {
    const year = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return [year, Number(m[1]), Number(m[2])];
  }
  m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(row);
  if (m) return [Number(m[3]), MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2])];
  return null;
}

/** Hours (0-23) and minutes from the first clock time on the receipt. */
function findTime(rows: string[]): [number, number] | null {
  for (const row of rows) {
    // ML Kit often misreads the M of AM/PM as H or N ("5:29 PH").
    const m = /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])\.?\s?[mhn]?\.?(?![a-z])/i.exec(row) ?? /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/.exec(row);
    if (!m) continue;
    let hours = Number(m[1]);
    const minutes = Number(m[2]);
    if (minutes > 59 || hours > 23) continue;
    if (m[3]) {
      const pm = m[3].toLowerCase() === 'p';
      if (hours === 12) hours = pm ? 12 : 0;
      else if (pm) hours += 12;
    }
    return [hours, minutes];
  }
  return null;
}

/** Amount on a labeled row, or on the next row when the price wrapped below its label. */
function labeled(rows: string[], label: RegExp | ((row: string) => boolean), from = 0): { cents: number; index: number } | null {
  const matches = typeof label === 'function' ? label : (row: string) => label.test(row);
  for (let i = from; i < rows.length; i++) {
    if (!matches(rows[i])) continue;
    const here = amounts(rows[i]);
    if (here.length) return { cents: here[here.length - 1], index: i };
    const next = rows[i + 1] ? amounts(rows[i + 1]) : [];
    // Only a bare price counts as wrapped; a row with its own label ("Panda Cares Donation 0.14") doesn't.
    if (next.length && !/[a-z]{2}/i.test(rows[i + 1].replace(MONEY, ''))) return { cents: next[next.length - 1], index: i };
  }
  return null;
}

export function parseReceipt(input: OcrLine[], now = new Date()): ParseResult {
  const rows = toRows(input);
  const chain = findChain(rows);
  const date = findDate(rows);
  // The time printed with the date first: anything else on the photo (a clock) comes second.
  const time = (date && findTime(rows.slice(date.row, date.row + 2))) ?? findTime(rows);

  const subtotal = labeled(rows, /\bsub\s*-?\s*total\b/i);
  const tax = labeled(rows, /\b(?:sales\s+)?tax\b/i);
  // TOTAL, not SUBTOTAL or "total savings"; prefer the first one after the subtotal.
  const totalLabel = (row: string) =>
    !DONATION.test(row) && /\btotal\b(?!\s*(?:savings|items|discount|qty))/i.test(row.replace(/\bsub\s*-?\s*total\b/gi, ''));
  let total = labeled(rows, totalLabel, subtotal ? subtotal.index + 1 : 0) ?? labeled(rows, totalLabel);
  if (!total) {
    // Fallback: the largest amount in the bottom half of the receipt.
    const bottom = rows.slice(Math.floor(rows.length / 2)).flatMap(amounts);
    if (bottom.length) total = { cents: Math.max(...bottom), index: -1 };
  }

  const missing: Missing[] = [];
  if (!chain) missing.push('chain');
  if (!date) missing.push('date');
  if (!time) missing.push('time');
  // The server refuses totals under $1, so a tiny amount means the wrong line was read.
  if (!total || total.cents < 100) missing.push('total');
  if (missing.length) return { ok: false, missing };

  const rule = chainRules[chain!] ?? {};
  const storeNumber = firstMatch(rows.slice(0, 15), [
    ...(rule.store ?? []),
    /\b(?:store|restaurant|rest|unit|location|loc|str)\s*(?:#|no\.?|num(?:ber)?)?\s*:?\s*(\d{2,6})\b/i,
  ]);
  const orderNumber = firstMatch(rows, [
    ...(rule.order ?? []),
    /\b(?:order|ord|check|chk|trans(?:action)?|ticket|tkt)\s*(?:#|no\.?|num(?:ber)?)?\s*:?\s*(\d{1,8})\b/i,
  ]);

  // Items: rows with a price above the subtotal (or total) that aren't payment or tax rows.
  const end = subtotal?.index ?? (total!.index >= 0 ? total!.index : rows.length);
  const lines: ReceiptLine[] = [];
  for (const row of rows.slice(0, end)) {
    const found = amounts(row);
    if (!found.length || NOT_ITEMS.test(row)) continue;
    // MONEY consumes the character before the price; keep it unless it's a space or $.
    const label = row.replace(MONEY, (m) => (/^[^\s$\d]/.test(m) ? m[0] : ' ')).replace(/\s+/g, ' ').trim();
    if (!/[a-z]{2}/i.test(label) || label.toLowerCase().includes(chain!.toLowerCase())) continue;
    const cents = found[found.length - 1];
    lines.push({ label, amount: (cents / 100).toFixed(2) });
  }

  // A donation between the subtotal and the total is part of the total, so count it with the items.
  if (subtotal) {
    const last = total!.index >= 0 ? total!.index : rows.length;
    for (const row of rows.slice(subtotal.index + 1, last)) {
      const found = amounts(row);
      if (found.length && DONATION.test(row)) {
        lines.push({ label: row.replace(MONEY, ' ').replace(/\s+/g, ' ').trim(), amount: (found[found.length - 1] / 100).toFixed(2) });
      }
    }
  }

  const [y, mo, d] = date!.ymd;
  const [h, mi] = time!;
  const purchased = new Date(y, mo - 1, d, h, mi);
  // Two-digit years and day/month swaps are common misreads; a date far from now is wrong.
  if (Number.isNaN(purchased.getTime()) || Math.abs(purchased.getTime() - now.getTime()) > 400 * 86400_000) {
    return { ok: false, missing: ['date'] };
  }

  return {
    ok: true,
    receipt: {
      chain: chain!,
      storeNumber,
      purchasedAt: purchased.toISOString(),
      totalCents: total!.cents,
      subtotalCents: subtotal?.cents ?? null,
      taxCents: tax?.cents ?? null,
      orderNumber,
      lines,
      delivery: rows.some((r) => DELIVERY.test(r)),
    },
  };
}
