import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hamming, phash } from '../supabase/functions/_shared/phash.ts';
import { formatFails } from '../supabase/functions/_shared/receiptFormat.ts';

// A fake "receipt photo": light paper with dark text bars, in a gray frame. `seed` changes the
// layout of the bars, like a different receipt.
function photo(seed, { w = 300, h = 500, shift = 0, bright = 0, noise = 0, edit = false } = {}) {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const bars = Array.from({ length: 28 }, (_, i) => ({ y: 60 + i * 14, x: 60 + rand() * 40, len: 60 + rand() * 120 }));
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const X = x - shift, Y = y - shift;
      let v = X > 40 && X < 260 && Y > 30 && Y < 470 ? 235 : 90;
      for (const b of bars) if (Y >= b.y && Y < b.y + 6 && X >= b.x && X < b.x + b.len) v = 30;
      // An edited total: one short bar near the bottom changes.
      if (edit && Y >= 440 && Y < 446 && X >= 200 && X < 240) v = 235;
      v = Math.max(0, Math.min(255, v + bright + (noise ? (rand() - 0.5) * noise : 0)));
      const i = (y * w + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = 255;
    }
  }
  return phash(px, w, h);
}

test('pHash: same receipt re-shot or edited stays within 6 bits', () => {
  const base = photo(7);
  assert.equal(hamming(base, photo(7)), 0);
  assert.ok(hamming(base, photo(7, { bright: 20, noise: 30 })) <= 6, 'lighting and sensor noise');
  assert.ok(hamming(base, photo(7, { shift: 3 })) <= 6, 'slightly moved');
  assert.ok(hamming(base, photo(7, { edit: true })) <= 6, 'edited total');
});

test('pHash: different receipts are far apart', () => {
  for (const seed of [1, 2, 3, 99]) assert.ok(hamming(photo(7), photo(seed)) > 6, `seed ${seed}`);
});

test('pHash fits a Postgres bigint', () => {
  const h = photo(3);
  assert.equal(BigInt.asIntN(64, h), h);
});

const text = `TACO BELL #031245
1234 Main St
12/19/2026 2:13 AM
Crunchwrap Supreme 6.49
Baja Blast 5.00
Subtotal 11.49
Tax 0.98
Total 12.47`;

test('format: a normal receipt passes', () => {
  assert.equal(formatFails({ chain: 'Taco Bell', storeNumber: '031245', orderNumber: '4471', text }), false);
  assert.equal(formatFails({ chain: "Wendy's", storeNumber: null, orderNumber: null, text: text.replace('TACO BELL', "WENDY'S") }), false);
});

test('format: holds receipts that do not look like the chain', () => {
  const ok = { chain: 'Taco Bell', storeNumber: '031245', orderNumber: '4471', text };
  assert.ok(formatFails({ ...ok, text: null }), 'no text');
  assert.ok(formatFails({ ...ok, text: 'TACO BELL\nTotal 12.47' }), 'too short');
  assert.ok(formatFails({ ...ok, chain: 'Chipotle' }), 'chain name not printed');
  assert.ok(formatFails({ ...ok, text: text.replace('Total', 'Due') }), 'no total line');
  assert.ok(formatFails({ ...ok, storeNumber: '12345678' }), 'store number shape');
  assert.ok(formatFails({ ...ok, orderNumber: 'DROP TABLE' }), 'order number shape');
  assert.ok(formatFails({ ...ok, chain: "Joe's Diner" }), 'unknown chain');
});

test('Format: a receipt without the name passes when its items name the same chain', () => {
  const text = "Store #8601\nDec 19 2026 5:29 PM\n1x Chick's Meal 3 9.69\nSubtotal 9.44\nTax 0.90\nOrder Total 10.34";
  assert.equal(formatFails({ chain: 'Slim Chickens', storeNumber: '8601', orderNumber: null, text }), false);
  assert.equal(formatFails({ chain: 'Taco Bell', storeNumber: '8601', orderNumber: null, text }), true);
});
