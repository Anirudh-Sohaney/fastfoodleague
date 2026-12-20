import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeSnapshot, cardProfile } from '../src/data/serverState.ts';

function snapshot() {
  const self = cardProfile({ id: 'self', username: 'viewer', avatar_tone: 'primary', points: 123, streak_days: 8 });
  self.firstName = 'Viewer';
  const row = {
    id: 'self',
    username: 'viewer',
    avatar_tone: 'primary',
    points: 123,
    streak_days: 8,
    rank: 205,
    move: -3,
    title: null,
  };
  const view = { rows: [row], me: row, toPass: 17 };
  return {
    profiles: [self],
    cards: [],
    feed: [],
    notifications: [],
    rivalries: [],
    badges: [],
    stats: { visits: 3, total_spent_cents: 4567, top_chain: 'Taco Bell', top_chain_visits: 2 },
    requests: [],
    blocked: [],
    shops: ['KFC', 'Taco Bell'],
    lock: null,
    boards: { friends: { week: view, all: view }, everyone: { week: view, all: view } },
    records: { self: { wins: 2, losses: 1 } },
    candidates: [],
  };
}
test('server totals, streaks, distant own rank, gap and discovery order pass through unchanged', () => {
  const data = decodeSnapshot(snapshot());
  assert.equal(data.profiles[0].totalPoints, 123);
  assert.equal(data.profiles[0].streakDays, 8);
  assert.equal(data.boards.everyone.all.me.rank, 205);
  assert.equal(data.boards.everyone.all.toPass, 17);
  assert.deepEqual(data.shops, ['KFC', 'Taco Bell']);
  assert.deepEqual(data.stats, { visits: 3, totalSpentCents: 4567, topChain: { name: 'Taco Bell', visits: 2 } });
});
test('nonfriend cards never gain a first name or private stats; full own profiles win merges', () => {
  const raw = snapshot();
  raw.cards = [
    { id: 'stranger', username: 'rival', avatar_tone: 'win', points: 98, streak_days: 4 },
    { id: 'self', username: 'viewer', avatar_tone: 'primary', points: 123, streak_days: 8 },
  ];
  raw.notifications = [
    {
      id: 'notice',
      kind: 'rivalry',
      userId: 'stranger',
      text: 'challenged you',
      createdAt: '2026-12-19T12:00:00Z',
      read: false,
      actor: { id: 'stranger', username: 'rival', avatarTone: 'win' },
    },
  ];
  const decoded = decodeSnapshot(raw);
  assert.equal(decoded.people.get('stranger').firstName, '@rival');
  assert.equal(decoded.people.get('stranger').totalSpentCents, 0);
  assert.equal(decoded.people.get('self').firstName, 'Viewer');
  assert.equal(decoded.people.get('self').totalPoints, 123);
});
test('cooldown comes from the server and absent own rows fail closed', () => {
  const raw = snapshot();
  raw.lock = { reason: 'cooldown', until: '2026-12-21T06:00:00Z', rival: null, won: true, startsToday: true };
  assert.deepEqual(decodeSnapshot(raw).rivalryLock, {
    reason: 'cooldown',
    until: new Date(raw.lock.until),
    won: true,
    startsToday: true,
  });
  raw.boards.everyone.all.me = null;
  assert.throws(() => decodeSnapshot(raw), /missing_own_row/);
});
