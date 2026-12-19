import { gstIncludedCents } from './money';
import { proposedBundlePrice, PROPOSED_PRICE_NOTE } from './preview-prices';

export const PREVIEW_DELIVERY_INC_GST_CENTS = 0;

export const PREVIEW_PRICE_NOTE = PROPOSED_PRICE_NOTE;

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

/** Preview totals use proposed bundle prices. These figures are not approved. */
export function previewTotalForLines(lines: { id: string; name: string; qty: number }[]): PreviewTotal {
  const priced = lines.map((line) => {
    const proposed = proposedBundlePrice(line.id);
    const unit = proposed?.proposedPriceIncGst != null ? Math.round(proposed.proposedPriceIncGst * 100) : 0;
    return {
      id: line.id,
      name: line.name,
      qty: line.qty,
      unitIncGstCents: unit,
      lineIncGstCents: unit * line.qty,
    };
  });
  const goodsIncGstCents = priced.reduce((sum, line) => sum + line.lineIncGstCents, 0);
  const deliveryIncGstCents = 0;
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
