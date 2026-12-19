import { gstIncludedCents } from './money';

/**
 * Preview token only. One dollar inc GST per line, and one dollar inc GST
 * for delivery. These are not catalogue prices. PRICES_APPROVED stays false,
 * and prices.ts stays null.
 */
export const PREVIEW_UNIT_INC_GST_CENTS = 100;
export const PREVIEW_DELIVERY_INC_GST_CENTS = 100;

export const PREVIEW_PRICE_NOTE =
  'Preview placeholder, not an approved price. Example only, not for sale.';

export interface PreviewPricedLine {
  id: string;
  name: string;
  qty: number;
  unitIncGstCents: number;
  lineIncGstCents: number;
}

export interface PreviewTotal {
  lines: PreviewPricedLine[];
  goodsIncGstCents: number;
  deliveryIncGstCents: number;
  totalIncGstCents: number;
  gstCents: number;
  note: string;
}

/** One placeholder total. The figure is not an approved price. */
export function previewTotalForLines(lines: { id: string; name: string; qty: number }[]): PreviewTotal {
  const priced = lines.map((line) => {
    const qty = line.qty;
    return {
      id: line.id,
      name: line.name,
      qty,
      unitIncGstCents: PREVIEW_UNIT_INC_GST_CENTS,
      lineIncGstCents: PREVIEW_UNIT_INC_GST_CENTS * qty,
    };
  });
  const goodsIncGstCents = priced.reduce((sum, line) => sum + line.lineIncGstCents, 0);
  const deliveryIncGstCents = priced.length > 0 ? PREVIEW_DELIVERY_INC_GST_CENTS : 0;
  const totalIncGstCents = goodsIncGstCents + deliveryIncGstCents;
  return {
    lines: priced,
    goodsIncGstCents,
    deliveryIncGstCents,
    totalIncGstCents,
    gstCents: gstIncludedCents(totalIncGstCents),
    note: PREVIEW_PRICE_NOTE,
  };
}
