// Name and username filter for validate-profile. Ported from the waitlist site
// (waitlist/index.html) so both places block the same things. Keep the two in step.

const JOKE_NAMES = ['test', 'testing', 'tester', 'asdf', 'asdfgh', 'qwerty', 'fake', 'none', 'nobody', 'noname',
  'no name', 'anon', 'anonymous', 'unknown', 'name', 'first name', 'firstname', 'user', 'admin', 'null',
  'undefined', 'na', 'n a', 'idk', 'lol', 'lmao', 'bruh', 'deez nuts', 'deez', 'ligma', 'sugma', 'joe mama',
  'yo mama', 'your mom', 'ur mom', 'ben dover', 'mike hunt', 'hugh jass', 'mike oxlong', 'hugh mungus',
  'amanda hugginkiss', 'seymour butz', 'harry balls', 'phil mccracken', 'barack obama', 'donald trump',
  'joe biden', 'elon musk', 'mr beast', 'mrbeast', 'ronald mcdonald', 'skibidi', 'rizz', 'sigma', 'gyatt',
  'among us', 'sus', 'hello', 'hi', 'hey', 'nope', 'no', 'yes', 'xxx', 'abc', 'aaa', 'bob bob'];

// Text is normalized before checking: lowercase, accents removed, look-alike numbers and symbols
// swapped for letters, everything but letters removed, and repeated letters squashed. So the
// lists below are written in that squashed form.
// Patterns blocked anywhere inside a name (they don't occur in real names).
const BAD_PATTERNS = [
  /nig(a|ah|uh|[aeiouy]r|r)/, /negro/, /fu?ck/, /fuk/, /fvck/, /bia?tch/, /cunt/, /retard/, /porn/,
  /whore/, /slut/, /pusy/, /penis/, /vagina/, /hitler/, /nazi/, /dildo/, /wank/, /fagot/, /wetback/,
  /beaner/, /trany/, /rapist/, /molest/, /pedo/, /kys/, /kilyourself/, /heil/, /kkk/,
];
// Words only blocked when they stand on their own (so names like Shital, Analia or Hancock still work).
const BAD_WORDS = ['shit', 'shity', 'shithead', 'cock', 'cum', 'anal', 'sex', 'sexy', 'bobies',
  'tits', 'tity', 'bals', 'but', 'buthole', 'pop', 'pe', 'fart', 'as', 'ashole', 'dumbas', 'damn',
  'hel', 'crap', 'pis', 'fag', 'dick', 'dickhead', 'nuts', 'kike', 'spic', 'chink', 'gok',
  'dyke', 'rape', 'jiz', 'jizm', 'twat', 'prick', 'skank', 'hoe'];
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a',
  '5': 's', '$': 's', '6': 'g', '9': 'g', '7': 't', '+': 't', '8': 'b', '2': 'z' };

// Usernames that would impersonate the app or staff.
const RESERVED = ['fastfoodleague', 'ffl', 'official', 'support', 'help', 'staff', 'mod', 'moderator',
  'team', 'system', 'root', 'admin', 'administrator', 'security', 'everyone', 'me', 'you', 'settings'];

export function normalize(s: string): string {
  return s.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[01!|3@4$5679+82]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z]/g, '')
    .replace(/([a-z])\1+/g, '$1');
}

function simplify(s: string): string {
  return s.toLowerCase().replace(/[’']/g, '').replace(/[^a-zÀ-ɏ]+/g, ' ').trim();
}

function hasBadRoot(s: string): boolean {
  const squashed = normalize(s);
  return BAD_PATTERNS.some((re) => re.test(squashed));
}

function hasBadWord(s: string): boolean {
  if (hasBadRoot(s)) return true;
  return s.split(/[\s._+-]+/).some((w) => BAD_WORDS.includes(normalize(w)));
}

const squashedJokes = JOKE_NAMES.map(normalize);

/** Returns an error message, or '' when the first name is fine. Same rules as the waitlist. */
export function checkFirstName(name: string): string {
  if (!name) return 'Add your first name.';
  if (name.length < 2) return 'Enter your full first name.';
  if (name.length > 40) return 'Just your first name is fine.';
  if (!/^[\p{L}][\p{L}\p{M} '’.-]*$/u.test(name)) return 'Names can only use letters, spaces, hyphens and apostrophes.';
  if (name.split(/\s+/).length > 3) return 'Just your first name is fine.';
  if (JOKE_NAMES.includes(simplify(name)) || squashedJokes.includes(normalize(name))) {
    return 'Nice try. What’s your real name?';
  }
  if (hasBadWord(name)) return 'Let’s keep it clean. What’s your real name?';
  if (/(.)\1\1/i.test(name)) return 'That doesn’t look like a real name.';
  const latin = name.replace(/[^a-z]/gi, '');
  if (latin.length === name.replace(/[\s'’.-]/g, '').length && latin.length > 3 && !/[aeiouy]/i.test(latin)) {
    return 'That doesn’t look like a real name.';
  }
  return '';
}

/** Returns an error message, or '' when the username is allowed (availability is checked separately). */
export function checkUsername(username: string): string {
  if (username.length < 3) return 'At least 3 characters.';
  if (username.length > 20) return '20 characters max.';
  if (!/^[a-z0-9_.]+$/.test(username)) return 'Letters, numbers, _ and . only.';
  if (/^[._]|[._]$/.test(username) || /[._]{2}/.test(username)) return 'Start and end with a letter or number.';
  const bare = username.replace(/[._0-9]+/g, '');
  if (RESERVED.includes(bare) || RESERVED.some((r) => normalize(username) === normalize(r))) {
    return 'That username is taken.';
  }
  if (squashedJokes.includes(normalize(username))) {
    return 'Pick something more you.';
  }
  if (hasBadWord(username)) return 'Let’s keep it clean.';
  return '';
}

/** Birth year gate for email sign-ups: only years that are clearly 13+ pass. */
export const MIN_AGE = 13;
export function oldEnough(birthYear: number, now = new Date()): boolean {
  const thisYear = now.getUTCFullYear();
  return birthYear >= thisYear - 100 && thisYear - birthYear - 1 >= MIN_AGE;
}
