/**
 * Types for the catalogue pipeline. Money is always integer cents.
 * Dicker cost (dealerExCents) lives only in private files and in memory.
 * Nothing in the repo may contain a real cost.
 *
 * Pricing policy (chosen 7 Dec 2026): sell at the top of the observed
 * AU market range, GST-inclusive, never above RRP, never below a 10%
 * margin of sell ex GST. A line that cannot hold 10% at market is
 * quote-only. The former 15% target no longer applies.
 */
export interface FeedRow {
  sku: string; // normalised StockCode (trimmed, upper case)
  vendor: string;
  vendorSku: string;
  description: string;
  category: string;
  subCategory: string;
  rrpExCents: number | null;
  dealerExCents: number | null;
  /** null = unlimited/service line (feed uses 999999999) */
  stock: number | null;
  stockUnlimited: boolean;
  eta: string;
  status: string; // 'A' = active
  type: string;
  issues: string[];
}

export interface PricingSettings {
  floorMargin: number; // of sell ex GST; the minimum, and the only margin rule
  minGpCents: number; // per-order floor, surfaced as a minimum quantity, not a block
  reserve: number; // refund/warranty reserve of sell ex GST
  cardRate: number; // on GST-inclusive amount
  cardFixedCents: number;
  gstRate: number;
}

export const DEFAULT_SETTINGS: PricingSettings = {
  floorMargin: 0.1,
  minGpCents: 7500,
  reserve: 0.02,
  cardRate: 0.0165,
  cardFixedCents: 30,
  gstRate: 0.1,
};

export type Gate = 'OK' | 'QUOTE_ONLY' | 'NO_MARKET' | 'BELOW_FLOOR' | 'NO_DATA';

export interface PriceResult {
  /** Observed market high, rounded down to whole dollars (0 if no market). */
  suggestedIncCents: number;
  ceilingIncCents: number | null; // RRP inc GST, rounded down to whole dollars
  /** min(market high, RRP ceiling) when that holds the floor; otherwise null (quote-only or no market). */
  proposedIncCents: number | null;
  floorIncCents: number; // lowest price that still meets the 10% floor margin
  unitGpFloorIncCents: number; // price at which a single unit earns the minimum gross profit
  minQtyForGpFloor: number; // units per order needed to reach the minimum gross profit at the proposed price
  cappedByRrp: boolean;
  marginAtProposed: number | null;
  gpAtProposedCents: number | null;
  gate: Gate;
}

export interface WatchEntry {
  id: string; // shop id (own)
  sku: string; // Dicker StockCode
  title: string; // own title
  mpn?: string; // public manufacturer part number (defaults to the feed VendorStockCode)
  category: string; // shop category slug
  brand: string;
  featured: boolean;
  freightExCents: number;
  /** minimum stock before the row counts as available */
  minStock?: number;
}

export interface MarketPrice {
  sku: string;
  retailer: string;
  url: string;
  priceIncCents: number;
  seenOn: string; // YYYY-MM-DD
}

export interface PreviousApproved {
  id: string;
  priceIncCents: number;
  costExCents: number | null;
  approvedOn: string;
}

export type Flag =
  | 'PRICE_CHANGE_OVER_X'
  | 'COST_JUMP'
  | 'OVER_RRP_CAPPED'
  | 'BELOW_FLOOR'
  | 'OUT_OF_STOCK'
  | 'LOW_STOCK'
  | 'MIN_QTY_FOR_GP'
  | 'MISSING_DATA'
  | 'DISCONTINUED'
  | 'NEW_SKU'
  | 'ABOVE_MARKET'
  | 'NOT_IN_FEED'
  | 'QUOTE_ONLY'
  | 'NO_MARKET';

export type Disposition = 'AUTO' | 'REVIEW' | 'HOLD' | 'EXCLUDED';

export interface DraftRow {
  id: string;
  sku: string;
  title: string;
  mpn: string;
  brand: string;
  category: string;
  featured: boolean;
  costExCents: number | null; // PRIVATE
  freightExCents: number;
  rrpExCents: number | null;
  stock: number | null; // PRIVATE (never shown on site)
  price: PriceResult | null;
  previous: PreviousApproved | null;
  priceChangePct: number | null;
  costChangePct: number | null;
  marketLowIncCents: number | null;
  marketMedianIncCents: number | null;
  marketHighIncCents: number | null;
  flags: Flag[];
  disposition: Disposition;
}

export interface Approval {
  id: string;
  priceIncCents: number;
  approvedOn: string; // YYYY-MM-DD
  basis: 'AUTO_RULE' | 'BULK' | 'MANUAL';
  by: string;
}
