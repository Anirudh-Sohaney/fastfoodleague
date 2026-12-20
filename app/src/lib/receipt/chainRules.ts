// Per-chain parsing tweaks. Receipts differ in how they label the store, the order and the
// total; anything not listed here falls back to the generic rules in parse.ts. Add a chain
// by adding an entry keyed by its official name (see KNOWN in ../chains.ts).

export type ChainRule = {
  /** Extra store-number patterns; the first capture group is the number. */
  store?: RegExp[];
  /** Extra order/transaction patterns; the first capture group is the number. */
  order?: RegExp[];
};

export const chainRules: Record<string, ChainRule> = {
  "McDonald's": { order: [/\border\s+(\d{1,4})\b/i], store: [/\bstore\s*#?\s*(\d{3,6})/i] },
  'Taco Bell': { store: [/\bstore\s*#?\s*(\d{3,6})/i, /\btaco bell\s*#\s*(\d{3,6})/i] },
  'Chick-fil-A': { order: [/\border\s*#?\s*:?\s*(\d{1,6})/i], store: [/\b(?:chick.?fil.?a)\b.*?#\s*(\d{3,6})/i] },
  "Wendy's": { order: [/\border\s*(?:#|no\.?)?\s*(\d{1,6})/i] },
  'Burger King': { store: [/\b(?:bk|burger king)\s*#\s*(\d{3,6})/i], order: [/\border\s*(?:#|no\.?)?\s*(\d{1,6})/i] },
  'Sonic': { store: [/\bsonic\b.*?#\s*(\d{3,6})/i] },
  'Whataburger': { store: [/\bwhataburger\s*#?\s*(\d{2,6})/i] },
  'Chipotle': { order: [/\b(?:order|check)\s*#?\s*(\d{1,7})/i] },
  "Raising Cane's": { store: [/\brestaurant\s*#?\s*(\d{2,6})/i] },
};
