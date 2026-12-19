import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chainKey, chainName } from '../src/lib/chains.ts';
import { groupStops } from '../src/lib/block.ts';

const same = (names, display) => {
  const keys = new Set(names.map(chainKey));
  assert.equal(keys.size, 1, `${names.join(' | ')} -> ${[...keys].join(', ')}`);
  for (const name of names) assert.equal(chainName(name), display, name);
};

test('spellings of one chain share one identity and one display name', () => {
  same(["McDonald's", 'McDonalds', 'MCDONALDS #1234', 'mcdonald’s', 'McD', ' mcdonalds  store 0417 '], "McDonald's");
  same(['Chick-fil-A', 'Chick fil A', 'CHICKFILA', 'chick-fil-a #02931'], 'Chick-fil-A');
  same(["Raising Cane's", 'Raising Canes', "Cane's", 'RAISING CANES CHICKEN FINGERS'], "Raising Cane's");
  same(['In-N-Out', 'In N Out Burger', 'IN-N-OUT BURGER #112', 'In and Out'], 'In-N-Out');
  same(['Sonic Drive-In', 'SONIC', 'Sonic Drive In #5502'], 'Sonic');
  same(['Jack in the Box', 'JACK IN THE BOX 7731'], 'Jack in the Box');
  same(['KFC', 'Kentucky Fried Chicken'], 'KFC');
  same(['Chipotle Mexican Grill', 'chipotle'], 'Chipotle');
  same(['Taco Bell', 'TACO BELL CANTINA', 'Taco Bell 0417'], 'Taco Bell');
  same(['Five Guys', '5 Guys', 'Five Guys Burgers & Fries'], 'Five Guys');
});

test('unknown chains merge on spelling but keep their own name', () => {
  assert.equal(new Set(['Café Rio', 'cafe rio', 'CAFE RIO #12'].map(chainKey)).size, 1);
  assert.equal(chainName('  Café   Rio '), 'Café Rio');
});

test('different chains stay apart', () => {
  const names = ["McDonald's", 'Burger King', 'Wendy’s', 'Whataburger', 'Popeyes', 'KFC', 'Pizza Hut', "Domino's", 'Panda Express', 'Dairy Queen', 'Subway', 'Sonic', 'Arby’s', 'Habit Burger', 'Chick-fil-A', "Raising Cane's"];
  assert.equal(new Set(names.map(chainKey)).size, names.length);
});

test('respelled visits land on the first shop, under the official name', () => {
  const now = Date.UTC(2026, 11, 20);
  const visit = (chain, id) => ({ id, kind: 'logged', chain, userId: 'a', createdAt: new Date(now - 1000).toISOString() });
  const posts = [visit('MCDONALDS #44', '3'), visit('Taco Bell', '2'), visit('mcdonald’s', '1')];
  const stops = groupStops(posts, ['McDonalds'], now);
  assert.deepEqual(stops.map((s) => s.chain), ["McDonald's", 'Taco Bell']);
  assert.equal(stops[0].visits.length, 2);
});
