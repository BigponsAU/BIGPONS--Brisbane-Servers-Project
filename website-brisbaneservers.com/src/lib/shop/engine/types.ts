export interface FeedRow {
  stockCode: string;
  vendorStockCode: string;
  tradeEx: number | null;
  stockAvailable: number | null;
  status: string;
  type: string;
  primaryCategory: string;
  secondaryCategory: string;
  vendor: string;
  description: string;
  listEx: number | null;
}

export interface ProductCostInput {
  productId: string;
  category: string;
  mpn: string;
  costExGst: number | null;
  stockAvailable: number | null;
  supplierStatus: string | null;
  availability: 'available' | 'unavailable';
  availabilityReason: string | null;
}

export interface StreetCheck {
  mpn: string;
  lowestStreetIncGst: number;
  freightAllowanceExGst?: number;
}

export interface BundlePriceResult {
  bundleId: string;
  availability: 'available' | 'unavailable';
  unavailableReasons: string[];
  formulaPriceIncGst: number | null;
  priceBeforeCardFeeIncGst: number | null;
  proposedPriceIncGst: number | null;
  pricingAction: string;
  reviewRequired: boolean;
  flags: string[];
}

export interface SinglePriceResult {
  productId: string;
  availability: 'available' | 'unavailable';
  saleMode: 'quote_only' | 'buy_now_eligible_proposed' | 'unavailable';
  proposedBuyNowPriceIncGst: number | null;
  quoteOnlyReason: string | null;
}

export interface LastPriceState {
  bundles: Record<string, { proposedPriceIncGst: number | null; lastPricedIncGst: number | null }>;
}
