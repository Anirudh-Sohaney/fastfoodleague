import type { FeedPost } from '@/data/types';
import { chainKey, chainName } from '@/lib/chains';

type Visit = Extract<FeedPost, { kind: 'logged' }>;
export type Stop = { chain: string; visits: Visit[] };

export function visiblePosts(feed: FeedPost[], members: Set<string>) {
  return feed
    .filter((post) =>
      post.kind === 'rivalry_result'
        ? members.has(post.winnerId) && members.has(post.loserId)
        : members.has(post.userId),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export const WEEK = 7 * 24 * 60 * 60 * 1000;

export function recent<T extends { createdAt: string }>(items: T[], now: number) {
  return items.filter((item) => Date.parse(item.createdAt) > now - WEEK);
}

// A seeded walk along the edge of the town gives each discovery a permanent
// neighbor. Only the first chain seeds the layout, so appending a shop never
// changes the positions of existing shops. Coordinates are in the art's units.
export function neighborhood(count: number, seed: string) {
  let state = 17;
  for (const ch of seed) state = (state * 31 + ch.charCodeAt(0)) >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const lots: { x: number; y: number }[] = [];
  const seen = new Set(['0,0']);
  const edge = [{ x: 0, y: 0 }];
  // Wide margins of open country let the map pan in every direction.
  let left = -640,
    right = 640,
    top = -900,
    bottom = 900;
  for (let i = 0; i < count; i++) {
    // Prefer nearby lots without forcing the outline into a rectangle.
    const score = (p: (typeof edge)[number]) => Math.hypot(p.x, p.y) + random() * 330;
    let choice = 0;
    let best = Infinity;
    for (let j = 0; j < edge.length; j++) {
      const cost = score(edge[j]);
      if (cost < best) {
        best = cost;
        choice = j;
      }
    }
    const [lot] = edge.splice(choice, 1);
    lots.push(lot);
    left = Math.min(left, lot.x - 560);
    right = Math.max(right, lot.x + 560);
    top = Math.min(top, lot.y - 800);
    bottom = Math.max(bottom, lot.y + 750);
    for (const dx of [-150, 150])
      for (const dy of [-88, 88]) {
        const x = lot.x + dx,
          y = lot.y + dy;
        const key = x + ',' + y;
        if (!seen.has(key)) {
          seen.add(key);
          edge.push({ x, y });
        }
      }
  }
  return { lots, left, right, top, bottom };
}

// The saved order contains names only. Walk newest-first posts backwards to
// allocate lots by first discovery, then fill them with unexpired visits.
export function groupStops(posts: FeedPost[], saved: string[], now: number): Stop[] {
  const groups = new Map<string, Stop>();
  // Spellings of one restaurant share a key, so they always share one shop.
  function discover(name: string) {
    const key = chainKey(name);
    if (key && !groups.has(key)) groups.set(key, { chain: chainName(name), visits: [] });
  }
  saved.forEach(discover);
  for (let i = posts.length - 1; i >= 0; i--) {
    const post = posts[i];
    if (post.kind === 'logged') discover(post.chain);
  }
  for (const post of recent(posts, now)) {
    if (post.kind === 'logged') groups.get(chainKey(post.chain))?.visits.push(post);
  }
  return [...groups.values()];
}

export function readNeighborhood(key: string): string[] {
  try {
    const names: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(names) && names.every((name) => typeof name === 'string')) return names;
  } catch {
    // The current feed can reconstruct a missing or unreadable cache.
  }
  return [];
}
