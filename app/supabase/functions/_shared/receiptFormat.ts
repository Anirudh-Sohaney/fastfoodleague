// Check 12, receipt format: does the receipt text look like that chain's receipts? Pure
// TypeScript so tests run it in Node. A failure holds the receipt for review, never rejects it,
// so the rules stay loose: a false hold costs an honest user their points until review.
// Tighten each chain's entry (store and order number shapes, fixed header and footer text)
// from real receipts; until then they only check the chain name.

import { chainFromItems } from './signatures.ts';

type Format = {
  /** The chain's name as printed on the receipt. */
  name: RegExp;
  /** Store number shape, once known from real receipts. */
  store?: RegExp;
  /** Order or check number shape, once known from real receipts. */
  order?: RegExp;
  /** Fixed text every receipt from the chain carries. */
  fixed?: RegExp[];
};

// Keyed by the official name (src/lib/chains.ts KNOWN), lowercase letters only.
const FORMATS: Record<string, Format> = {
  mcdonalds: { name: /mc\s*donald/i },
  tacobell: { name: /taco\s*bell/i },
  chickfila: { name: /chick.?fil.?a|cfa\b/i },
  wendys: { name: /wendy/i },
  burgerking: { name: /burger\s*king|\bbk\b/i },
  sonic: { name: /sonic/i },
  whataburger: { name: /whataburger/i },
  popeyes: { name: /popeye/i },
  kfc: { name: /\bkfc\b|kentucky\s*fried/i },
  subway: { name: /subway/i },
  chipotle: { name: /chipotle/i },
  raisingcanes: { name: /cane'?s/i },
  jackinthebox: { name: /jack\s*in\s*the\s*box/i },
  arbys: { name: /arby/i },
  pandaexpress: { name: /panda/i },
  fiveguys: { name: /five\s*guys/i },
  innout: { name: /in.?n.?out/i },
  dairyqueen: { name: /dairy\s*queen|\bdq\b/i },
  dominos: { name: /domino/i },
  pizzahut: { name: /pizza\s*hut/i },
  slimchickens: { name: /slim\s*chicken/i },
};

export const chainKey = (chain: string) => chain.toLowerCase().replace(/[^a-z]/g, '');

export type FormatInput = { chain: string; storeNumber: string | null; orderNumber: string | null; text: string | null };

/** True when the receipt doesn't match its chain's format. */
export function formatFails({ chain, storeNumber, orderNumber, text }: FormatInput): boolean {
  const format = FORMATS[chainKey(chain)];
  if (!format || !text) return true;
  const rows = text.split('\n').filter((r) => r.trim());
  // A total line that isn't the subtotal.
  if (rows.length < 5 || !rows.some((r) => /total/i.test(r) && !/sub\s*-?\s*total/i.test(r))) return true;
  // The chain's name is printed near the top, or (when a franchise leaves it off) its own menu items are.
  if (!format.name.test(rows.slice(0, 12).join('\n')) && chainFromItems(text) !== chain) return true;
  if (storeNumber !== null && !(format.store ?? /^\d{1,6}$/).test(storeNumber)) return true;
  if (orderNumber !== null && !(format.order ?? /^[a-z0-9-]{1,10}$/i).test(orderNumber)) return true;
  return (format.fixed ?? []).some((pattern) => !pattern.test(text));
}
