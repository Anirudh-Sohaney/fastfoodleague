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

/** Lowercase letters only, with accents removed and look-alikes swapped, but repeats kept. */
function letters(s: string): string {
  return s.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[01!|3@4$5679+82]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z]/g, '');
}

export function normalize(s: string): string {
  return letters(s).replace(/([a-z])\1+/g, '$1');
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
  // Usernames are public on Everyone, so they also get the chat slur list (abbreviations included),
  // checked per part with and without digits ("nga123", "n9a", "nibba.x").
  const parts = [...username.split(/[._]+/), ...username.split(/[._0-9]+/)].filter(Boolean);
  if (hasBadWord(username) || parts.some((p) => slurIn(letters(p)))) return 'Let’s keep it clean.';
  return '';
}

/** Birth year gate for email sign-ups: only years that are clearly 13+ pass. */
export const MIN_AGE = 13;
export function oldEnough(birthYear: number, now = new Date()): boolean {
  const thisYear = now.getUTCFullYear();
  return birthYear >= thisYear - 100 && thisYear - birthYear - 1 >= MIN_AGE;
}

// ---------- Chat messages (send-message) ----------
// Slurs and hate words only, including their abbreviations and letter-swap spellings. Mild
// swearing between friends is allowed; the AI check handles threats, harassment and sexual
// content in context, but it misses short abbreviations like "nga", so those live here.
// Patterns and words are in normalized (squashed) form.
const CHAT_PATTERNS = [/nig(a|ah|uh|[aeiouy]r|r|l)/, /fagot/, /retard/, /retart/, /trany/, /tranie/, /wetback/,
  /beaner/, /towelhead/, /raghead/, /shemale/];
const CHAT_WORDS = [
  // n-word abbreviations
  'nga', 'ngas', 'ngaz', 'nig', 'nigs', 'nigz', 'ngr', 'ngrs', 'nger', 'ngers', 'nigah', 'nigu',
  // other slurs and their short forms
  'fag', 'fags', 'fagy', 'fgt', 'fgts', 'fgot', 'fgots', 'tard', 'tards', 'rtard', 'rtards', 'rtrd',
  'kike', 'kikes', 'spic', 'spics', 'spick', 'spicks', 'chink', 'chinks', 'chinky', 'dyke', 'dykes', 'gok', 'goks',
  'kys', 'heil',
];
// Spellings that only read as a slur with their doubled letters ("nikka" squashes to the name Nika).
const CHAT_DOUBLED = ['nikka', 'nikkas', 'nicca', 'niccas', 'niqqa', 'niqqas', 'nibba', 'nibbas', 'nibber',
  'nibbers', 'nugga', 'nuggas', 'nagga', 'naggas', 'wigga', 'wiggas', 'wigger', 'wiggers', 'coon', 'coons'];
// Phrases checked across word gaps.
const CHAT_PHRASES = [/kil(yo|u)u?r?self/, /kilyoself/, /knegrow/];
// Real words that contain a pattern above.
const CHAT_ALLOWED = /nigeri|retardan/g;

const LINK = /\b(?:https?:\/\/|www\.)|\b[a-z0-9-]+\s?(?:\.|\(dot\)|\[dot\])\s?(?:com|net|org|io|gg|app|ly|link|xyz|tv|info|site|online|live)\b/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
// Seven or more digits, allowing spaces, dots, dashes and brackets between them.
const PHONE = /(?:\d[\s().-]*){7,}/;
const HANDLE = /\b(?:snap ?chat|snap me|my snap|add me on|insta ?gram|my insta|discord|telegram|whats ?app|kik|tik ?tok|only ?fans|wickr|cash ?app|venmo)\b/i;

/** `raw`: letters with repeats kept, as from `letters()`. */
function slurIn(raw: string): boolean {
  if (CHAT_DOUBLED.includes(raw)) return true;
  const s = raw.replace(/([a-z])\1+/g, '$1').replace(CHAT_ALLOWED, '');
  return CHAT_WORDS.includes(s) || CHAT_PATTERNS.some((re) => re.test(s));
}

/** Why a chat message can't be sent ('slur' or 'contact'), or '' when it passes the word checks. */
export function checkMessage(text: string): '' | 'slur' | 'contact' {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.some((t) => slurIn(letters(t)))) return 'slur';
  // Spaced-out letters ("n i g g a", "n g a") count as one word.
  let run = '';
  for (const t of [...tokens, '']) {
    const l = letters(t);
    if (l.length === 1) run += l;
    else {
      if (run.length >= 3 && slurIn(run)) return 'slur';
      run = '';
    }
  }
  if (CHAT_PHRASES.some((re) => re.test(normalize(text)))) return 'slur';
  if (LINK.test(text) || EMAIL.test(text) || PHONE.test(text) || HANDLE.test(text)) return 'contact';
  return '';
}
