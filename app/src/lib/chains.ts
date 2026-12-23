// One name per restaurant. Receipts, friends and old app versions spell chains
// differently ("McDonalds", "McDonald's #1234", "mcd"), and every spelling must
// land on the same shop. Shared by the Block, posts and (later) receipt parsing.

/** Supported chains: display name, then aliases written as plain words. */
export const KNOWN: [string, ...string[]][] = [
  ["McDonald's", 'mcdonalds', 'mcdonald', 'mcd', 'mcds', 'mickey ds', 'maccas'],
  ['Taco Bell', 'taco bell', 'taco bell cantina'],
  ['Chick-fil-A', 'chick fil a', 'chik fil a', 'chick fila', 'chickfila', 'chick fil et', 'cfa'],
  ["Wendy's", 'wendys', 'wendy', 'wendys old fashioned hamburgers'],
  ['Burger King', 'burger king', 'bk'],
  ['Sonic', 'sonic', 'sonic drive in', 'sonic drive inn'],
  ['Whataburger', 'whataburger', 'what a burger', 'whataburgers'],
  ['Popeyes', 'popeyes', 'popeye', 'popeyes louisiana kitchen', 'popeyes chicken', 'popeyes famous fried chicken'],
  ['KFC', 'kfc', 'kentucky fried chicken'],
  ['Subway', 'subway'],
  ['Chipotle', 'chipotle', 'chipotle mexican grill'],
  ["Raising Cane's", 'raising canes', 'raising cane', 'canes', 'raising canes chicken fingers'],
  ['Jack in the Box', 'jack in the box', 'jack n the box', 'jitb'],
  ["Arby's", 'arbys', 'arby'],
  ['Panda Express', 'panda express', 'panda'],
  ['Five Guys', 'five guys', '5 guys', 'five guys burgers and fries'],
  ['In-N-Out', 'in n out', 'in and out', 'in n out burger', 'in and out burger', 'innout'],
  ['Dairy Queen', 'dairy queen', 'dq', 'dq grill and chill'],
  ["Domino's", 'dominos', 'domino', 'dominos pizza'],
  ['Pizza Hut', 'pizza hut'],
  ['Slim Chickens', 'slim chickens', 'slim chicken', 'slims chickens'],
];

// Words that describe the location or company, not the chain.
const NOISE = new Set(['restaurant', 'restaurants', 'inc', 'llc', 'co', 'corp', 'store', 'the', 'drive', 'thru', 'through']);

/** Plain lowercase words: no accents, apostrophes, punctuation or store numbers. */
function words(name: string) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’‘`´]/g, '')
    .replace(/&/g, ' and ')
    .replace(/#\s*\d+/g, ' ')
    .replace(/\b(store|unit|no|number|location)\s*\d+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

const compact = (list: string[]) => list.join('');

const aliases = new Map<string, string>();
for (const [display, ...names] of KNOWN) {
  for (const name of [display, ...names]) aliases.set(compact(words(name)), display);
}
// Longest first, so "five guys burgers" never stops at a shorter alias. Prefixes
// catch extras such as "Taco Bell Cantina Downtown".
const prefixes = [...aliases.keys()].filter((key) => key.length >= 6).sort((a, b) => b.length - a.length);

function lookup(name: string) {
  const all = words(name);
  // Drop a trailing store number ("Taco Bell 0417"), but keep leading ones ("5 Guys").
  while (all.length > 1 && /^\d+$/.test(all[all.length - 1])) all.pop();
  const trimmed = all.filter((word) => !NOISE.has(word));
  const key = compact(trimmed.length ? trimmed : all);
  // Try without and with the filler words: "Jack in the Box" needs its "the".
  for (const candidate of [key, compact(all)]) {
    const known = aliases.get(candidate) ?? aliases.get(prefixes.find((p) => candidate.startsWith(p)) ?? '');
    if (known) return { key: compact(words(known)), display: known };
  }
  return { key, display: null };
}

/** Identity of a restaurant: equal keys mean the same shop. */
export function chainKey(name: string) {
  return lookup(name).key;
}

/** The name to show: the official spelling for known chains, else the trimmed input. */
export function chainName(name: string) {
  return lookup(name).display ?? name.trim().replace(/\s+/g, ' ');
}

/** The official name when `name` is a supported chain, else null. */
export function knownChain(name: string): string | null {
  return lookup(name).display;
}
