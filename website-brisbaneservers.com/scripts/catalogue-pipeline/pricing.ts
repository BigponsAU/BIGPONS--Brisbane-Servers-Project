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
export function priceForMargin(costCents: number, margin: number, s: PricingSettings = DEFAULT_SETTINGS): number {
  const exDollars = (costCents + s.cardFixedCents) / 100 / denominator(margin, s);
  return Math.ceil(exDollars * (1 + s.gstRate) - EPS) * 100;
}

function priceForGp(costCents: number, gpCents: number, s: PricingSettings): number {
  const exDollars = (costCents + s.cardFixedCents + gpCents) / 100 / denominator(0, s);
  return Math.ceil(exDollars * (1 + s.gstRate) - EPS) * 100;
}

/** Never above the observed figure: whole dollars, rounded down. */
export function wholeDollarsDown(cents: number): number {
  return Math.floor((cents + EPS) / 100) * 100;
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
  /** Top of the observed AU market range, GST-inclusive. Omit or null when there is no market data. */
  marketHighIncCents?: number | null;
}

export function priceLine(input: PriceInput, s: PricingSettings = DEFAULT_SETTINGS): PriceResult {
  const ceiling = input.rrpExCents ? rrpCeilingIncCents(input.rrpExCents, s) : null;
  if (input.costExCents === null || input.costExCents <= 0) {
    return {
      suggestedIncCents: 0,
      ceilingIncCents: ceiling,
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
  const floor = priceForMargin(cost, s.floorMargin, s);
  const unitGpFloor = priceForGp(cost, s.minGpCents, s);
  const marketHigh = input.marketHighIncCents ?? null;
  const hasMarket = marketHigh !== null && marketHigh > 0;
  const suggested = hasMarket ? wholeDollarsDown(marketHigh) : 0;
  const cappedByRrp = hasMarket && ceiling !== null && ceiling < suggested;
  const candidate = hasMarket ? (ceiling !== null ? Math.min(suggested, ceiling) : suggested) : null;

  const empty = {
    suggestedIncCents: suggested,
    ceilingIncCents: ceiling,
    proposedIncCents: null as number | null,
    floorIncCents: floor,
    unitGpFloorIncCents: unitGpFloor,
    minQtyForGpFloor: 0,
    cappedByRrp,
    marginAtProposed: null as number | null,
    gpAtProposedCents: null as number | null,
  };

  if (!hasMarket) {
    return { ...empty, gate: 'NO_MARKET' as Gate };
  }

  const m = marginAt(candidate!, cost, s);
  // A line that cannot hold the 10% floor at the market-high (RRP-capped) price is quote-only.
  if (candidate! < floor || m.margin < s.floorMargin - EPS) {
    const gate: Gate = ceiling !== null && ceiling < floor ? 'BELOW_FLOOR' : 'QUOTE_ONLY';
    return { ...empty, gate };
  }

  return {
    suggestedIncCents: suggested,
    ceilingIncCents: ceiling,
    proposedIncCents: candidate,
    floorIncCents: floor,
    unitGpFloorIncCents: unitGpFloor,
    minQtyForGpFloor: m.gpCents > 0 ? Math.max(1, Math.ceil(s.minGpCents / m.gpCents)) : 0,
    cappedByRrp,
    marginAtProposed: m.margin,
    gpAtProposedCents: m.gpCents,
    gate: 'OK',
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
