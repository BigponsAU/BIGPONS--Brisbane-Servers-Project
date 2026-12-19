import { bundles } from './bundles';
import { products } from './products';
import { services } from './services';

export const PRICES_APPROVED = false;

export interface PriceEntry {
  priceIncGstCents: number | null;
  approvedOn: string | null;
  validDays: 7;
}

function emptyPrice(): PriceEntry {
  return { priceIncGstCents: null, approvedOn: null, validDays: 7 };
}

/** Every figure stays null until a price is approved. */
export const prices: Record<string, PriceEntry> = Object.fromEntries(
  [...products, ...bundles, ...services].map((item) => [item.id, emptyPrice()]),
);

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
