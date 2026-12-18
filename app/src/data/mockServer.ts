import type { ParsedReceipt, ReceiptQuote } from './types';

// Stand-in for the `submit-receipt` Edge Function until Supabase is connected.
// The real app never scores on the device; this file is deleted once the
// function exists, and screens keep consuming the same ReceiptQuote shape.

export function quoteReceipt(receipt: ParsedReceipt, multiplier = 1): ReceiptQuote {
  // Points are the money spent: $1 = 1 point. Only a multiplier (Power Day) changes that.
  return { points: Math.round((receipt.totalCents * multiplier) / 100), multiplier };
}

/** Sample of what ML Kit parsing returns for the receipt in the camera mock. */
export function sampleParsedReceipt(): ParsedReceipt {
  const d = new Date();
  d.setHours(2, 13, 0, 0);
  return {
    chain: 'Taco Bell',
    storeNumber: '031245',
    purchasedAt: d.toISOString(),
    totalCents: 1247,
    orderNumber: '4471',
    lines: [
      { label: '1 CRUNCHWRAP', amount: '6.49' },
      { label: '1 NACHO FRIES', amount: '2.79' },
      { label: '1 LG DRINK', amount: '2.39' },
    ],
  };
}
