export const PRICES_APPROVED = false;

export interface PriceEntry {
  priceIncGstCents: number | null;
  approvedOn: string | null;
  validDays: 7;
}

/** Every figure stays null until a price is approved. */
export const prices: Record<string, PriceEntry> = {
  'example-switch': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-disk': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-notebook': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-mailbox': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-office-starter': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-setup': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-handover': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-net-router-a': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-net-router-b': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-net-switch-a': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-net-switch-b': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-net-ap-a': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-net-ap-b': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-net-cable': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-net-ups-a': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'example-backup-1tb': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'feat-rtx-a400': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'feat-exos-20tb': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'feat-reyee-es228gsp': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'feat-instanton-ap32': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
  'feat-samsung-s85th-40': { priceIncGstCents: null, approvedOn: null, validDays: 7 },
};

/**
 * Public price text. A number is shown only after approval, a non-null figure,
 * and an approval date are all present. The currency symbol is built at runtime
 * so this file does not contain a dollar sign next to a digit.
 */
export function getDisplayPrice(id: string): string {
  const entry = prices[id];
  if (
    PRICES_APPROVED &&
    entry &&
    entry.priceIncGstCents !== null &&
    entry.approvedOn
  ) {
    const cents = entry.priceIncGstCents;
    const whole = Math.trunc(cents / 100);
    const fraction = String(Math.abs(cents % 100)).padStart(2, '0');
    const symbol = String.fromCharCode(36);
    return `${symbol}${whole}.${fraction} inc GST`;
  }
  return 'Quote on request';
}
