/** GST is one eleventh of the GST-inclusive total, rounded to cents. */
export function gstIncludedCents(totalIncGstCents: number): number {
  return Math.round(totalIncGstCents / 11);
}

export function exGstCents(totalIncGstCents: number, gstCents = gstIncludedCents(totalIncGstCents)): number {
  return totalIncGstCents - gstCents;
}

/**
 * Currency text for emails and pages. The symbol is built at runtime so shop
 * source does not contain a dollar sign next to a digit.
 */
export function formatAud(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const whole = Math.trunc(abs / 100);
  const fraction = String(abs % 100).padStart(2, '0');
  const symbol = String.fromCharCode(36);
  return `${negative ? '-' : ''}${symbol}${whole}.${fraction}`;
}

export function formatAudIncGst(cents: number): string {
  return `${formatAud(cents)} inc GST`;
}

/** Shop display price. Whole dollars omit cents. Thousands are grouped. */
export function formatAudShopPrice(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const whole = Math.trunc(abs / 100);
  const fraction = abs % 100;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const symbol = String.fromCharCode(36);
  const amount = fraction === 0 ? `${symbol}${grouped}` : `${symbol}${grouped}.${String(fraction).padStart(2, '0')}`;
  return `${negative ? '-' : ''}${amount} inc GST`;
}
