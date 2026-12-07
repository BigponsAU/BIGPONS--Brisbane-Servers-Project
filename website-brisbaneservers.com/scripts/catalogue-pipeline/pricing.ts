import {
  DEFAULT_SETTINGS,
  type Gate,
  type PriceResult,
  type PricingSettings,
} from './types';

const EPS = 1e-9;

function denominator(margin: number, s: PricingSettings): number {
  return 1 - margin - s.reserve - (1 + s.gstRate) * s.cardRate;
}

/** Whole-dollar price (in cents) that earns `margin` of sell ex GST after card fee and reserve. */
function priceForMargin(costCents: number, margin: number, s: PricingSettings): number {
  const exDollars = (costCents + s.cardFixedCents) / 100 / denominator(margin, s);
  return Math.ceil(exDollars * (1 + s.gstRate) - EPS) * 100;
}

function priceForGp(costCents: number, gpCents: number, s: PricingSettings): number {
  const exDollars = (costCents + s.cardFixedCents + gpCents) / 100 / denominator(0, s);
  return Math.ceil(exDollars * (1 + s.gstRate) - EPS) * 100;
}

export function marginAt(
  priceIncCents: number,
  costCents: number,
  s: PricingSettings = DEFAULT_SETTINGS,
): { sellExCents: number; gpCents: number; margin: number } {
  const sellExCents = priceIncCents / (1 + s.gstRate);
  const fee = priceIncCents * s.cardRate + s.cardFixedCents;
  const reserve = sellExCents * s.reserve;
  const gp = sellExCents - costCents - fee - reserve;
  return {
    sellExCents: Math.round(sellExCents),
    gpCents: Math.round(gp),
    margin: sellExCents > 0 ? gp / sellExCents : 0,
  };
}

/** RRP ceiling: RRP ex GST plus GST, rounded down to whole dollars. */
export function rrpCeilingIncCents(rrpExCents: number, s: PricingSettings = DEFAULT_SETTINGS): number {
  return Math.floor((rrpExCents * (1 + s.gstRate)) / 100 + EPS) * 100;
}

export interface PriceInput {
  costExCents: number | null;
  freightExCents?: number;
  rrpExCents: number | null;
}

export function priceLine(input: PriceInput, s: PricingSettings = DEFAULT_SETTINGS): PriceResult {
  if (input.costExCents === null || input.costExCents <= 0) {
    return {
      suggestedIncCents: 0,
      ceilingIncCents: input.rrpExCents ? rrpCeilingIncCents(input.rrpExCents, s) : null,
      proposedIncCents: null,
      floorIncCents: 0,
      unitGpFloorIncCents: 0,
      minQtyForGpFloor: 0,
      cappedByRrp: false,
      marginAtProposed: null,
      gpAtProposedCents: null,
      gate: 'NO_DATA',
    };
  }
  const cost = input.costExCents + (input.freightExCents ?? 0);
  const suggested = priceForMargin(cost, s.targetMargin, s);
  const floor = priceForMargin(cost, s.floorMargin, s);
  const unitGpFloor = priceForGp(cost, s.minGpCents, s);
  const ceiling = input.rrpExCents ? rrpCeilingIncCents(input.rrpExCents, s) : null;
  const proposed = ceiling !== null ? Math.min(suggested, ceiling) : suggested;
  const m = marginAt(proposed, cost, s);
  let gate: Gate = 'OK';
  // The minimum gross profit is a per-order rule, so it never fails a unit; it sets a minimum quantity.
  if (m.margin < s.floorMargin - EPS) gate = 'BELOW_FLOOR';
  else if (m.margin < s.targetMargin - 0.0005) gate = 'BELOW_TARGET';
  return {
    suggestedIncCents: suggested,
    ceilingIncCents: ceiling,
    proposedIncCents: proposed,
    floorIncCents: floor,
    unitGpFloorIncCents: unitGpFloor,
    minQtyForGpFloor: m.gpCents > 0 ? Math.max(1, Math.ceil(s.minGpCents / m.gpCents)) : 0,
    cappedByRrp: ceiling !== null && ceiling < suggested,
    marginAtProposed: m.margin,
    gpAtProposedCents: m.gpCents,
    gate,
  };
}

export interface CostedLine {
  sellIncCents: number;
  costExCents: number; // includes freight
}

/** Margin of a whole order: the card fixed fee is charged once. */
export function orderMargin(lines: CostedLine[], s: PricingSettings = DEFAULT_SETTINGS) {
  const sellInc = lines.reduce((sum, line) => sum + line.sellIncCents, 0);
  const cost = lines.reduce((sum, line) => sum + line.costExCents, 0);
  return { sellIncCents: sellInc, ...marginAt(sellInc, cost, s) };
}

/**
 * Largest whole-percent discount (0..maxPercent) off the sell total that keeps
 * the order at or above the floor margin and minimum gross profit.
 */
export function maxSafeDiscountPercent(
  lines: CostedLine[],
  s: PricingSettings = DEFAULT_SETTINGS,
  maxPercent = 10,
): number {
  for (let pct = maxPercent; pct > 0; pct -= 1) {
    const discounted = lines.map((line) => ({
      ...line,
      sellIncCents: Math.round(line.sellIncCents * (1 - pct / 100)),
    }));
    const m = orderMargin(discounted, s);
    if (m.margin >= s.floorMargin - EPS && m.gpCents >= s.minGpCents) return pct;
  }
  return 0;
}
