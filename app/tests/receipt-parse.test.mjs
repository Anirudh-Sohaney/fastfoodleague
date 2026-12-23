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

test('item labels keep their last letter', () => {
  const r = parseReceipt(lines(`
    TACO BELL #031245
    12/19/2026 2:13 AM
    1 CRUNCHWRAP SUPREME 5.49
    1 LG BAJA BLAST $2.79
    SUBTOTAL 8.28
    TAX 0.70
    TOTAL 8.98
  `), NOW);
  assert.ok(r.ok);
  assert.deepEqual(r.receipt.lines.map((l) => l.label), ['1 CRUNCHWRAP SUPREME', '1 LG BAJA BLAST']);
});

test('tilted photo: prices sitting a line higher still pair with their items', () => {
  // Positions taken from a real tilted capture: each price sits about one line above its name.
  const word = (l, t, r, b) => ({ left: l, top: t, right: r, bottom: b });
  const line = (text, words) => ({
    text,
    words,
    frame: { left: words[0].left, top: Math.min(...words.map((w) => w.top)), right: words.at(-1).right, bottom: Math.max(...words.map((w) => w.bottom)) },
  });
  const r = parseReceipt([
    line('TACO BELL #031245', [word(250, 678, 330, 706), word(348, 676, 430, 703), word(450, 655, 590, 684)]),
    line('12/20/2026 12:15 PM', [word(168, 845, 335, 873), word(350, 838, 432, 864), word(450, 830, 485, 856)]),
    line('ORDER #1984', [word(170, 893, 262, 918), word(272, 884, 352, 910)]),
    line('1 CRUNCHWRAP SUPREME', [word(178, 965, 192, 990), word(210, 952, 378, 980), word(392, 944, 510, 970)]),
    line('5.49', [word(643, 925, 712, 951)]),
    line('1 LG BAJA BLAST', [word(180, 1008, 195, 1032), word(212, 1003, 245, 1027), word(262, 994, 335, 1020), word(345, 991, 428, 1017)]),
    line('2.79', [word(646, 967, 715, 993)]),
    line('1 CINNAMON TWISTS', [word(185, 1050, 200, 1074), word(218, 1038, 352, 1064), word(365, 1030, 466, 1056)]),
    line('1.29', [word(650, 1010, 718, 1036)]),
    line('SUBTOTAL', [word(190, 1112, 322, 1138)]),
    line('9.57', [word(655, 1080, 722, 1106)]),
    line('TAX', [word(193, 1158, 243, 1183)]),
    line('0.93', [word(658, 1123, 726, 1149)]),
    line('TOTAL', [word(197, 1200, 296, 1228)]),
    line('10.50', [word(630, 1166, 728, 1197)]),
  ], new Date(2026, 11, 20, 12, 30));
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(r.receipt.lines, [
    { label: '1 CRUNCHWRAP SUPREME', amount: '5.49' },
    { label: '1 LG BAJA BLAST', amount: '2.79' },
    { label: '1 CINNAMON TWISTS', amount: '1.29' },
  ]);
  assert.equal(r.receipt.subtotalCents, 957);
  assert.equal(r.receipt.taxCents, 93);
  assert.equal(r.receipt.totalCents, 1050);
});

test('photo of a screen: stray text beside the receipt keeps its own row', () => {
  // Line boxes from a real capture of a receipt on a laptop screen: a menu-bar clock above it and
  // side-panel text on the same rows as the prices.
  const r = parseReceipt([{"text": "0:09", "frame": {"right": 142, "bottom": 384, "left": 97, "top": 368}, "words": [{"left": 97, "top": 368, "right": 142, "bottom": 384}, {"right": 142, "left": 97, "top": 368, "bottom": 384}]}, {"text": "Iihl 8 O Sun Dec 20 12:34PM", "frame": {"right": 824, "top": 371, "bottom": 390, "left": 538}, "words": [{"bottom": 390, "left": 538, "right": 581, "top": 371}, {"left": 583, "right": 624, "top": 371, "bottom": 390}, {"right": 659, "bottom": 390, "top": 371, "left": 626}, {"bottom": 390, "left": 662, "right": 695, "top": 371}, {"left": 697, "top": 371, "bottom": 390, "right": 726}, {"top": 371, "bottom": 390, "left": 728, "right": 752}, {"left": 754, "right": 824, "top": 371, "bottom": 390}, {"right": 824, "top": 371, "left": 754, "bottom": 390}]}, {"text": "still", "frame": {"right": 35, "left": 0, "bottom": 928, "top": 912}, "words": [{"right": 35, "top": 912, "left": 0, "bottom": 928}]}, {"text": "ed", "frame": {"right": 22, "top": 959, "bottom": 975, "left": 0}, "words": [{"top": 959, "left": 0, "bottom": 975, "right": 22}]}, {"text": ":33 PM 2У", "frame": {"left": 0, "top": 1054, "bottom": 1063, "right": 79}, "words": [{"bottom": 1063, "left": 0, "right": 27, "top": 1054}, {"right": 61, "top": 1054, "bottom": 1063, "left": 28}, {"right": 79, "bottom": 1063, "top": 1054, "left": 62}]}, {"text": "TACO BELL #031245", "frame": {"right": 654, "left": 340, "bottom": 695, "top": 667}, "words": [{"left": 340, "right": 424, "bottom": 695, "top": 667}, {"right": 518, "bottom": 695, "top": 667, "left": 427}, {"right": 654, "bottom": 695, "left": 522, "top": 667}]}, {"text": "12/20/2026 12:30 PM", "frame": {"right": 553, "top": 815, "left": 248, "bottom": 837}, "words": [{"left": 248, "bottom": 837, "top": 815, "right": 418}, {"bottom": 837, "right": 418, "left": 248, "top": 815}, {"top": 815, "left": 248, "bottom": 837, "right": 418}, {"left": 421, "right": 509, "top": 815, "bottom": 837}, {"top": 815, "left": 421, "right": 509, "bottom": 837}, {"right": 553, "bottom": 837, "left": 512, "top": 815}]}, {"text": "ORDER #2319", "frame": {"left": 248, "top": 852, "bottom": 874, "right": 425}, "words": [{"right": 342, "top": 852, "bottom": 874, "left": 248}, {"top": 852, "left": 344, "right": 425, "bottom": 874}]}, {"text": "1 CRUNCHWRAP SUPREME", "frame": {"top": 918, "bottom": 940, "left": 248, "right": 566}, "words": [{"left": 248, "bottom": 940, "right": 278, "top": 918}, {"top": 918, "right": 452, "bottom": 940, "left": 281}, {"top": 918, "left": 454, "bottom": 940, "right": 566}]}, {"text": "1 LG BAJA BLAST", "frame": {"bottom": 978, "right": 491, "left": 248, "top": 959}, "words": [{"right": 279, "top": 959, "bottom": 978, "left": 248}, {"bottom": 978, "left": 281, "right": 326, "top": 959}, {"bottom": 978, "right": 405, "left": 329, "top": 959}, {"top": 959, "right": 491, "bottom": 978, "left": 407}]}, {"text": "1 CINNAMON TWISTS", "frame": {"bottom": 1019, "right": 519, "top": 997, "left": 248}, "words": [{"right": 278, "bottom": 1019, "left": 248, "top": 997}, {"bottom": 1019, "right": 421, "top": 997, "left": 281}, {"bottom": 1019, "top": 997, "left": 424, "right": 519}]}, {"text": "SUBTOTAL", "frame": {"left": 248, "bottom": 1082, "right": 384, "top": 1060}, "words": [{"left": 248, "bottom": 1082, "right": 384, "top": 1060}]}, {"text": "TAX", "frame": {"right": 305, "top": 1104, "bottom": 1123, "left": 248}, "words": [{"left": 248, "top": 1104, "right": 305, "bottom": 1123}]}, {"text": "TOTAL", "frame": {"top": 1142, "right": 349, "bottom": 1167, "left": 245}, "words": [{"right": 349, "bottom": 1167, "left": 245, "top": 1142}]}, {"text": "5.49", "frame": {"left": 685, "right": 749, "bottom": 941, "top": 915}, "words": [{"top": 915, "bottom": 941, "left": 685, "right": 749}]}, {"text": "2.79", "frame": {"left": 686, "right": 748, "top": 956, "bottom": 978}, "words": [{"top": 956, "bottom": 978, "left": 686, "right": 748}]}, {"text": "1.29", "frame": {"left": 685, "right": 749, "top": 993, "bottom": 1020}, "words": [{"top": 993, "left": 685, "bottom": 1020, "right": 749}]}, {"text": "9.57", "frame": {"top": 1056, "left": 685, "right": 749, "bottom": 1082}, "words": [{"top": 1056, "right": 749, "bottom": 1082, "left": 685}]}, {"text": "0.93", "frame": {"right": 748, "left": 686, "bottom": 1123, "top": 1098}, "words": [{"right": 748, "left": 686, "top": 1098, "bottom": 1123}]}, {"text": "10.50", "frame": {"right": 755, "top": 1135, "bottom": 1167, "left": 654}, "words": [{"bottom": 1167, "right": 755, "left": 654, "top": 1135}]}, {"text": "THANK YOU", "frame": {"bottom": 1235, "right": 576, "left": 431, "top": 1208}, "words": [{"left": 431, "right": 522, "top": 1208, "bottom": 1235}, {"left": 525, "right": 576, "top": 1208, "bottom": 1235}]}], new Date(2026, 11, 20, 12, 35));
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.receipt.subtotalCents, 957);
  assert.equal(r.receipt.taxCents, 93);
  assert.equal(r.receipt.totalCents, 1050);
  assert.deepEqual(r.receipt.lines.map((l) => l.amount), ['5.49', '2.79', '1.29']);
  assert.equal(new Date(r.receipt.purchasedAt).getMinutes(), 30);
});

const panda = (donation) => lines(`
  PANDA EXPRESS #1234
  12/19/2026 6:42 PM
  Order 318
  1 Bigger Plate 11.40
  1 Plate 8.08
  Subtotal 19.48
  Tax 1.38
  ${donation}
  Visa 21.00
`);

test('Panda Express: a round-up donation is never the total, and it counts toward the line math', () => {
  const r = parseReceipt(panda(`Panda Cares Donation 0.14
  Total 21.00`), NOW);
  assert.equal(r.ok, true);
  assert.equal(r.receipt.totalCents, 2100);
  const items = r.receipt.lines.reduce((sum, l) => sum + Math.round(Number(l.amount) * 100), 0);
  assert.equal(items + r.receipt.taxCents, 2100);
});

test('Total with its price split off: the labeled donation row below is not taken as the price', () => {
  const r = parseReceipt(panda(`Total
  Panda Cares Donation 0.14
  21.00`), NOW);
  assert.equal(r.ok, true);
  assert.notEqual(r.receipt.totalCents, 14);
});

test('A "Total Panda Cares Donation" line is not the total', () => {
  const r = parseReceipt(panda(`Grand Total 21.00
  Thank you! Total Panda Cares Donation 0.14`), NOW);
  assert.equal(r.ok, true);
  assert.equal(r.receipt.totalCents, 2100);
});

test('A total under $1 is a misread, not a receipt', () => {
  const r = parseReceipt(panda(`Total 0.14`), NOW);
  assert.deepEqual(r, { ok: false, missing: ['total'] });
});

test('A PM misread as "PH" is still PM', () => {
  const r = parseReceipt(lines(`
    TACO BELL #8601
    Dec 19 2026, 5:29 PH
    1 Crunchwrap 9.44
    Subtotal $9.44
    Tax $0.90
    Order Total $10.34
  `), NOW);
  assert.equal(r.ok, true);
  assert.equal(new Date(r.receipt.purchasedAt).getHours(), 17);
});

// From a real Slim Chickens receipt (Dec 22, 2026) that never prints the chain's name.
const SLIM = `
  Store #8601
  Dec 19 2026, 5:29 PM
  For: Aarush
  1x Chick's Meal 3 $9.69
  1x Spicy Tenders $0.00
  1x Ranch $0.00
  1x No Drink -$0.75
  1x Mac & Cheese $0.50
  Subtotal $9.44
  Tax $0.90
  Order Total $10.34
  MasterCard 7655 $10.34
`;

test('No chain name: a menu item only one chain sells names it', () => {
  const r = parseReceipt(lines(SLIM), NOW);
  assert.equal(r.ok, true);
  assert.equal(r.receipt.chain, 'Slim Chickens');
  assert.equal(r.receipt.totalCents, 1034);
});

test('No chain name and only generic items: still asks for the restaurant', () => {
  const r = parseReceipt(lines(SLIM.replace("Chick's Meal 3", 'Tender Meal')), NOW);
  assert.deepEqual(r, { ok: false, missing: ['chain'] });
});

test('Items from two different chains name neither', () => {
  const r = parseReceipt(lines(SLIM.replace('Mac & Cheese', 'Baconator')), NOW);
  assert.deepEqual(r, { ok: false, missing: ['chain'] });
});

test('A printed name still wins over items', () => {
  const r = parseReceipt(lines(`TACO BELL #031245\n${SLIM}`), NOW);
  assert.equal(r.receipt.chain, 'Taco Bell');
});
