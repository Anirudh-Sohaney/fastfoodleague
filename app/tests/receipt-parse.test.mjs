import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt, toRows } from '../src/lib/receipt/parse.ts';

const NOW = new Date(2026, 11, 19, 12, 0);
const lines = (text) => text.trim().split('\n').map((t) => ({ text: t.trim() }));

test('Taco Bell receipt: chain, store, time, items, subtotal, tax and total', () => {
  const r = parseReceipt(lines(`
    TACO BELL #031245
    1234 Main St
    Bentonville AR
    Store 031245
    12/19/2026 2:13 AM
    Order 4471
    1 CRUNCHWRAP SUPREME 6.49
    1 NACHO FRIES 2.79
    1 LG BAJA BLAST 2.39
    SUBTOTAL 11.67
    TAX 0.80
    TOTAL $12.47
    VISA 12.47
    CHANGE 0.00
  `), NOW);
  assert.equal(r.ok, true);
  const v = r.receipt;
  assert.equal(v.chain, 'Taco Bell');
  assert.equal(v.storeNumber, '031245');
  assert.equal(v.totalCents, 1247);
  assert.equal(v.subtotalCents, 1167);
  assert.equal(v.taxCents, 80);
  assert.equal(v.orderNumber, '4471');
  assert.deepEqual(v.lines.map((l) => l.amount), ['6.49', '2.79', '2.39']);
  const at = new Date(v.purchasedAt);
  assert.deepEqual([at.getMonth() + 1, at.getDate(), at.getHours(), at.getMinutes()], [12, 19, 2, 13]);
  assert.equal(v.delivery, false);
});

test("McDonald's: welcome header, 24-hour time and a total on the next line", () => {
  const r = parseReceipt(lines(`
    Welcome to McDonald's
    Store #1234
    ORDER 87
    2 McChicken 3.98
    1 Large Fries 3.29
    Subtotal 7.27
    Tax 0.58
    Total
    7.85
    Cash Tendered 10.00
    Change 2.15
    2026-12-18 23:41:07
  `), NOW);
  assert.equal(r.ok, true);
  assert.equal(r.receipt.chain, "McDonald's");
  assert.equal(r.receipt.storeNumber, '1234');
  assert.equal(r.receipt.orderNumber, '87');
  assert.equal(r.receipt.totalCents, 785);
  assert.equal(new Date(r.receipt.purchasedAt).getHours(), 23);
});

test('ML Kit splits names and prices into separate lines: rows rejoin them by position', () => {
  const at = (text, left, top) => ({ text, frame: { left, top, right: left + 100, bottom: top + 20 } });
  const input = [
    at('CHICK-FIL-A', 100, 10),
    at('12/19/26', 20, 40), at('12:05 PM', 200, 41),
    at('Order #: 52', 20, 70),
    at('8 ct Nuggets', 20, 100), at('5.65', 300, 102),
    at('Med Waffle Fries', 20, 130), at('2.75', 300, 131),
    at('Subtotal', 20, 160), at('8.40', 300, 159),
    at('Tax', 20, 190), at('0.67', 300, 191),
    at('Total', 20, 220), at('9.07', 300, 221),
  ];
  assert.deepEqual(toRows(input).slice(3, 5), ['8 ct Nuggets 5.65', 'Med Waffle Fries 2.75']);
  const r = parseReceipt(input, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.receipt.chain, 'Chick-fil-A');
  assert.equal(r.receipt.orderNumber, '52');
  assert.equal(r.receipt.totalCents, 907);
  assert.equal(r.receipt.lines.length, 2);
});

test('delivery orders are flagged; "total savings" is not the total', () => {
  const r = parseReceipt(lines(`
    Chipotle Mexican Grill
    Dec 18, 2026 7:30 PM
    Burrito Bowl 10.95
    Delivery Fee 2.99
    Subtotal 13.94
    Tax 1.12
    Total 15.06
    Total Savings 0.00
  `), NOW);
  assert.equal(r.ok, true);
  assert.equal(r.receipt.chain, 'Chipotle');
  assert.equal(r.receipt.totalCents, 1506);
  assert.equal(r.receipt.delivery, true);
});

test('unreadable or unsupported receipts report what is missing', () => {
  const r = parseReceipt(lines(`
    JOE'S DINER
    12/19/2026
    Burger 8.00
  `), NOW);
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing.sort(), ['chain', 'time']);
  const far = parseReceipt(lines(`
    Sonic Drive-In
    01/02/2019 1:00 PM
    Total 4.00
  `), NOW);
  assert.deepEqual(far, { ok: false, missing: ['date'] });
});
