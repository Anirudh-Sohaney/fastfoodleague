import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visiblePosts, groupStops, neighborhood, recent, WEEK } from '../src/lib/block.ts';

const now = Date.UTC(2026, 11, 20);
const visit = (chain, age, userId = 'a') => ({
  kind: 'logged',
  chain,
  userId,
  createdAt: new Date(now - age).toISOString(),
});

test('after seven days the shop stays and all visit details disappear', () => {
  const old = visit(' A ', WEEK + 1);
  const fresh = visit('B', 100);
  const posts = visiblePosts([old, fresh, visit('Private', 1, 'stranger')], new Set(['a']));
  assert.deepEqual(groupStops(posts, [], now), [
    { chain: 'A', visits: [] },
    { chain: 'B', visits: [fresh] },
  ]);
  assert.deepEqual(recent(posts, now), [fresh]);
});

test('a repeat visit reuses the same lot without reviving expired activity', () => {
  const latest = visit(' taco bell ', 0);
  assert.deepEqual(groupStops([latest, visit('Taco Bell', WEEK + 1)], ['Taco Bell', 'B'], now), [
    { chain: 'Taco Bell', visits: [latest] },
    { chain: 'B', visits: [] },
  ]);
});

test('notifications expire on the rolling boundary, including unread ones', () => {
  const notifications = [WEEK - 1, WEEK, WEEK + 1].map((age) => ({
    read: false,
    createdAt: visit('A', age).createdAt,
  }));
  assert.deepEqual(recent(notifications, now), [notifications[0]]);
});

test('streets branch in two dimensions and new discoveries leave the earlier shops in place', () => {
  const small = neighborhood(8, 'Taco Bell');
  const large = neighborhood(150, 'Taco Bell');
  assert.deepEqual(large.lots.slice(0, 8), small.lots);
  assert.notDeepEqual(neighborhood(8, 'KFC').lots, small.lots);
  assert.equal(new Set(large.lots.map(({ x, y }) => [x, y].join(','))).size, 150);
  assert.ok(new Set(small.lots.map((l) => l.y)).size >= 3);
  assert.ok(new Set(small.lots.map((l) => l.x)).size >= 3);
  for (const { x, y } of large.lots) {
    assert.ok(x - large.left >= 200 && large.right - x >= 200);
    assert.ok(y - large.top >= 250 && large.bottom - y >= 250);
  }
});

test('empty and single-shop neighborhoods have scenery on every side', () => {
  for (const count of [0, 1]) {
    const town = neighborhood(count, '');
    assert.ok(town.right - town.left >= 800 && town.bottom - town.top >= 900);
    assert.equal(town.lots.length, count);
  }
});
