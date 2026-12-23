// Menu items sold by exactly one supported chain. When a receipt doesn't print the chain's
// name (some franchises only print "Store #8601"), these name it instead. Shared by the phone
// (src/lib/receipt/parse.ts) and the server's format check (receiptFormat.ts), so it must stay
// pure TypeScript with no imports. Only add items no other chain sells under that name: a wrong
// match sends the receipt to the wrong chain. Keyed by the official name in src/lib/chains.ts.
export const SIGNATURE_ITEMS: Record<string, RegExp[]> = {
  "McDonald's": [/\bbig\s*mac\b/i, /\bmc\s*(?:flurry|nuggets?|chicken|double|muffin|griddles?|crispy|rib)\b/i, /\bquarter\s*pounder\b/i],
  'Taco Bell': [/\bcrunch\s*wrap\b/i, /\bchalupa\b/i, /\bdoritos\s*locos\b/i, /\bbaja\s*blast\b/i, /\bquesarito\b/i, /\bbell\s*grande\b/i],
  'Chick-fil-A': [/\bchick.?n.?(?:minis|strips)\b/i, /\bfrosted\s*(?:lemonade|coffee)\b/i, /\bcool\s*wrap\b/i],
  "Wendy's": [/\bbaconator\b/i, /\bfrosty\b/i, /\bdave'?s\s*(?:single|double|triple)\b/i],
  'Burger King': [/\bwhopper\b/i, /\bcroissan'?wich\b/i, /\bchicken\s*fries\b/i],
  'Sonic': [/\broute\s*44\b/i, /\bsonic\s*blast\b/i],
  'Whataburger': [/\bwhata\w+/i, /\bhoney\s*butter\s*chicken\b/i],
  'Popeyes': [/\bbonafide\b/i],
  'KFC': [/\bfamous\s*bowl\b/i, /\boriginal\s*recipe\b/i],
  'Subway': [/\bfoot\s*long\b/i],
  'Chipotle': [/\bsofritas\b/i],
  "Raising Cane's": [/\bcaniac\b/i, /\bbox\s*combo\b/i, /\bcane'?s\s*sauce\b/i],
  'Jack in the Box': [/\bjumbo\s*jack\b/i, /\bsourdough\s*jack\b/i, /\bmunchie\s*meal\b/i],
  "Arby's": [/\bbeef\s*'?n'?\s*cheddar\b/i, /\bhorsey\s*sauce\b/i],
  'Panda Express': [/\bbigger\s*plate\b/i, /\bbeijing\s*beef\b/i, /\bhoney\s*walnut\s*shrimp\b/i],
  'Five Guys': [/\blittle\s*(?:bacon\s*)?(?:cheese\s*)?(?:ham)?burger\b/i],
  'In-N-Out': [/\bdouble.?double\b/i, /\banimal\s*style\b/i, /\bprotein\s*style\b/i],
  'Dairy Queen': [/\bblizzard\b/i, /\bdilly\s*bar\b/i],
  "Domino's": [/\bbrooklyn\s*style\b/i, /\blava\s*crunch\b/i],
  'Pizza Hut': [/\bp'?\s*zone\b/i, /\bstuffed\s*crust\b/i],
  'Slim Chickens': [/\bchick'?s\s*meal\b/i, /\bslim'?s\s*meal\b/i, /\bslim'?s?\s*sauce\b/i],
};

/** The one chain whose signature items appear in the text, or null when none or several do. */
export function chainFromItems(text: string): string | null {
  const found = Object.keys(SIGNATURE_ITEMS).filter((chain) => SIGNATURE_ITEMS[chain].some((item) => item.test(text)));
  return found.length === 1 ? found[0] : null;
}
