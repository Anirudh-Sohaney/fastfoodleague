import type { Badge, FeedPost, MyStats, Notification, Profile, Rivalry } from './types';

// Seed data for building screens before Supabase is wired up.

function at(daysAgo: number, hour: number, minute: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function day(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString();
}

export const ME_ID = 'u_alex';

export const seedProfiles: Profile[] = [
  {
    id: 'u_jake',
    username: 'jakeyb',
    firstName: 'Jake',
    avatarTone: 'primary',
    title: 'Drive-Thru Demon',
    totalPoints: 210,
    visitCount: 11,
    weekPoints: 64,
    weekVisits: 3,
    totalSpentCents: 21043,
    topChain: 'Taco Bell',
    reachedAt: at(0, 2, 13),
    streakDays: 12,
  },
  {
    id: 'u_maya',
    username: 'mayamunch',
    firstName: 'Maya',
    avatarTone: 'win',
    title: 'Certified Snacker',
    totalPoints: 150,
    visitCount: 8,
    weekPoints: 41,
    weekVisits: 2,
    totalSpentCents: 14962,
    topChain: 'Chick-fil-A',
    reachedAt: at(0, 13, 40),
    streakDays: 3,
  },
  {
    id: 'u_dev',
    username: 'devours',
    firstName: 'Dev',
    avatarTone: 'highlight',
    title: 'The Tourist',
    totalPoints: 120,
    visitCount: 7,
    weekPoints: 12,
    weekVisits: 1,
    totalSpentCents: 11987,
    topChain: "Wendy's",
    reachedAt: at(1, 18, 30),
    streakDays: 0,
  },
  {
    id: 'u_priya',
    username: 'priyafries',
    firstName: 'Priya',
    avatarTone: 'soft',
    title: 'Loyal Soldier',
    totalPoints: 95,
    visitCount: 6,
    weekPoints: 38,
    weekVisits: 2,
    totalSpentCents: 9518,
    topChain: "McDonald's",
    reachedAt: at(1, 20, 5),
    streakDays: 1,
  },
  {
    id: 'u_sam',
    username: 'samwich',
    firstName: 'Sam',
    avatarTone: 'win',
    title: 'The Tourist',
    totalPoints: 85,
    visitCount: 5,
    weekPoints: 22,
    weekVisits: 1,
    totalSpentCents: 8471,
    topChain: "Raising Cane's",
    reachedAt: at(1, 12, 15),
    streakDays: 0,
  },
  {
    id: ME_ID,
    username: 'alexeats',
    firstName: 'Alex',
    avatarTone: 'ink',
    title: 'Big Spender',
    totalPoints: 80,
    visitCount: 5,
    weekPoints: 30,
    weekVisits: 2,
    totalSpentCents: 7983,
    topChain: 'Taco Bell',
    reachedAt: at(2, 19, 0),
    streakDays: 8,
  },
  {
    id: 'u_ava',
    username: 'avacado',
    firstName: 'Ava',
    avatarTone: 'soft',
    title: 'Baja Blast Addict',
    totalPoints: 75,
    visitCount: 4,
    weekPoints: 9,
    weekVisits: 1,
    totalSpentCents: 7529,
    topChain: 'Taco Bell',
    reachedAt: at(3, 21, 0),
    streakDays: 2,
  },
  {
    id: 'u_leo',
    username: 'leonuggets',
    firstName: 'Leo',
    avatarTone: 'highlight',
    title: null,
    totalPoints: 60,
    visitCount: 3,
    weekPoints: 0,
    weekVisits: 0,
    totalSpentCents: 6012,
    topChain: 'Sonic',
    reachedAt: at(4, 17, 0),
    streakDays: 0,
  },
];

/** People found by username search who are not friends yet. */
export const seedStrangers: Profile[] = [
  {
    id: 'u_nina',
    username: 'ninanacho',
    firstName: 'Nina',
    avatarTone: 'soft',
    title: null,
    totalPoints: 0,
    visitCount: 0,
    weekPoints: 0,
    weekVisits: 0,
    totalSpentCents: 0,
    topChain: null,
    reachedAt: day(0),
    streakDays: 0,
  },
  {
    id: 'u_omar',
    username: 'omarmelt',
    firstName: 'Omar',
    avatarTone: 'win',
    title: null,
    totalPoints: 0,
    visitCount: 0,
    weekPoints: 0,
    weekVisits: 0,
    totalSpentCents: 0,
    topChain: null,
    reachedAt: day(0),
    streakDays: 0,
  },
  {
    id: 'u_jules',
    username: 'julesjr',
    firstName: 'Jules',
    avatarTone: 'soft',
    title: null,
    totalPoints: 0,
    visitCount: 0,
    weekPoints: 0,
    weekVisits: 0,
    totalSpentCents: 0,
    topChain: null,
    reachedAt: day(0),
    streakDays: 0,
  },
];

export const seedFeed: FeedPost[] = [
  { id: 'p1', kind: 'logged', userId: 'u_jake', chain: 'Taco Bell', points: 22, createdAt: at(0, 2, 13) },
  { id: 'p2', kind: 'logged', userId: 'u_maya', chain: 'Chick-fil-A', points: 19, createdAt: at(0, 13, 40) },
  { id: 'p3', kind: 'logged', userId: 'u_priya', chain: "McDonald's", points: 16, createdAt: at(1, 20, 5) },
  {
    id: 'p4',
    kind: 'badge',
    userId: 'u_dev',
    badgeName: 'The Tourist',
    reason: 'visiting 10 different chains',
    createdAt: at(1, 18, 30),
  },
  { id: 'p5', kind: 'logged', userId: 'u_sam', chain: "Raising Cane's", points: 24, createdAt: at(1, 12, 15) },
  {
    id: 'p6',
    kind: 'rivalry_result',
    winnerId: ME_ID,
    loserId: 'u_sam',
    winnerPoints: 64,
    loserPoints: 41,
    createdAt: at(3, 0, 5),
  },
  { id: 'p7', kind: 'logged', userId: 'u_ava', chain: 'Taco Bell', points: 17, createdAt: at(3, 23, 48) },
  // Older discoveries keep a second street on the dev map without adding visible activity.
  { id: 'p8', kind: 'logged', userId: 'u_maya', chain: 'Chipotle', points: 12, createdAt: at(9, 12, 10) },
  { id: 'p9', kind: 'logged', userId: 'u_sam', chain: 'Burger King', points: 10, createdAt: at(10, 18, 0) },
  { id: 'p10', kind: 'logged', userId: 'u_jake', chain: 'KFC', points: 14, createdAt: at(12, 14, 0) },
  { id: 'p11', kind: 'logged', userId: 'u_priya', chain: 'Five Guys', points: 18, createdAt: at(15, 16, 20) },
];

export const seedRivalries: Rivalry[] = [
  {
    id: 'r_active',
    challengerId: ME_ID,
    opponentId: 'u_maya',
    status: 'active',
    startsAt: day(-4),
    endsAt: day(3),
    challengerPoints: 30,
    opponentPoints: 45,
    winnerId: null,
    days: 7,
  },
  {
    id: 'r_incoming',
    challengerId: 'u_dev',
    opponentId: ME_ID,
    status: 'pending',
    startsAt: day(0),
    endsAt: day(3),
    challengerPoints: 0,
    opponentPoints: 0,
    winnerId: null,
    days: 3,
  },
  {
    id: 'r_sam',
    challengerId: ME_ID,
    opponentId: 'u_sam',
    status: 'done',
    startsAt: '2026-12-01T06:00:00.000Z',
    endsAt: '2026-12-07T06:00:00.000Z',
    challengerPoints: 64,
    opponentPoints: 41,
    winnerId: ME_ID,
    days: 7,
  },
  {
    id: 'r_jake',
    challengerId: 'u_jake',
    opponentId: ME_ID,
    status: 'done',
    startsAt: '2026-11-20T06:00:00.000Z',
    endsAt: '2026-11-26T06:00:00.000Z',
    challengerPoints: 90,
    opponentPoints: 38,
    winnerId: 'u_jake',
    days: 7,
  },
];

export const seedBadges: Badge[] = [
  {
    id: 'big-spender',
    name: 'Big Spender',
    description: 'Log a single order of $30 or more',
    earnedAt: at(2, 19, 0),
    progress: null,
  },
  {
    id: 'drive-thru-demon',
    name: 'Drive-Thru Demon',
    description: "Hold #1 on your friends' board this week",
    earnedAt: null,
    progress: null,
  },
  {
    id: 'baja-blast-addict',
    name: 'Baja Blast Addict',
    description: '5 Taco Bell runs in 7 days',
    earnedAt: null,
    progress: { current: 2, total: 5, unit: 'runs' },
  },
  {
    id: 'loyal-soldier',
    name: 'Loyal Soldier',
    description: '10 visits at one chain',
    earnedAt: null,
    progress: { current: 2, total: 10, unit: 'visits' },
  },
  {
    id: 'the-tourist',
    name: 'The Tourist',
    description: 'Visits at 10 different chains',
    earnedAt: null,
    progress: { current: 2, total: 10, unit: 'chains' },
  },
  {
    id: 'heavyweight-champ',
    name: 'Heavyweight Champ',
    description: '#1 on the Everyone board, all time',
    earnedAt: null,
    progress: null,
  },
];

export const seedStats: MyStats = {
  visits: 5,
  totalSpentCents: 7983,
  topChain: { name: 'Taco Bell', visits: 2 },
};

export const seedNotifications: Notification[] = [
  { id: 'n1', kind: 'passed', userId: 'u_sam', text: 'passed you on the board', createdAt: at(0, 9, 12), read: false },
  {
    id: 'n2',
    kind: 'rivalry',
    userId: 'u_dev',
    text: 'challenged you to a rivalry',
    createdAt: at(0, 8, 2),
    read: false,
  },
  {
    id: 'n3',
    kind: 'friend_request',
    userId: 'u_nina',
    text: 'wants to be friends',
    createdAt: at(1, 16, 40),
    read: true,
  },
];

// ---------- Everyone board ----------

// Deterministic so the board looks the same on every reload.
function prng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HANDLE_A = ['nugget', 'taco', 'fry', 'baja', 'shake', 'combo', 'drivethru', 'slider', 'burrito', 'crunch',
  'frosty', 'spicy', 'sauce', 'cheesy', 'biscuit', 'tender', 'supreme', 'melt', 'nacho', 'mcflurry'];
const HANDLE_B = ['king', 'queen', 'goblin', 'demon', 'fiend', 'boss', 'gremlin', 'enjoyer', 'hunter', 'bandit',
  'wizard', 'addict', 'legend', 'gang', 'kid', 'lord', 'hoarder', 'menace'];
// Heavyweight Champ isn't random: the store crowns whoever is #1 all time.
const TITLES = ['Drive-Thru Demon', 'Big Spender', 'Baja Blast Addict', 'Loyal Soldier', 'The Tourist'];
const TONES: Profile['avatarTone'][] = ['primary', 'win', 'highlight', 'soft', 'ink'];

/**
 * Everyone else on the app (not friends), for the Everyone board. The server only
 * ever sends public-card fields for these players, so first names aren't known:
 * `firstName` holds the @handle so shared UI (Report/Block, blocked list) shows that.
 */
export const seedEveryone: Profile[] = (() => {
  const rand = prng(2026);
  const taken = new Set<string>();
  return Array.from({ length: 2000 }, (_, i) => {
    let username = `${HANDLE_A[Math.floor(rand() * HANDLE_A.length)]}${HANDLE_B[Math.floor(rand() * HANDLE_B.length)]}`;
    if (taken.has(username) || rand() < 0.5) username += Math.floor(rand() * 999);
    while (taken.has(username)) username += Math.floor(rand() * 9);
    taken.add(username);
    const totalPoints = Math.round(900 * rand() ** 4);
    const weekPoints = Math.round(totalPoints * rand() * 0.3);
    return {
      id: `u_e${i}`,
      username,
      firstName: `@${username}`,
      avatarTone: TONES[i % TONES.length],
      title: rand() < 0.3 ? TITLES[Math.floor(rand() * TITLES.length)] : null,
      totalPoints,
      visitCount: 0,
      weekPoints,
      weekVisits: 0,
      totalSpentCents: 0,
      topChain: null,
      reachedAt: at(Math.floor(rand() * 30), Math.floor(rand() * 24), Math.floor(rand() * 60)),
      // Most players have no streak; a few are on a long one.
      streakDays: rand() < 0.65 ? 0 : Math.round(1 + 30 * rand() ** 3),
    };
  });
})();
