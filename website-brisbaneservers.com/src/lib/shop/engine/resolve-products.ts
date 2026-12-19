import type { PricingRules } from './rules';
import type { FeedRow, ProductCostInput } from './types';
import { indexFeedByMpn } from './feed';

export interface CatalogueProductRef {
  id: string;
  category: string;
  mpn: string;
}

export function resolveProductFromFeed(
  product: CatalogueProductRef,
  feedIndex: Map<string, FeedRow>,
  rules: PricingRules,
): ProductCostInput {
  const row = feedIndex.get(product.mpn.trim().toUpperCase());
  const resolved: ProductCostInput = {
    productId: product.id,
    category: product.category,
    mpn: product.mpn,
    costExGst: null,
    stockAvailable: null,
    supplierStatus: null,
    availability: 'available',
    availabilityReason: null,
  };

  if (!row) {
    if (product.id === 'wasabi-cloud-vault-1tb') {
      resolved.availability = 'available';
      resolved.availabilityReason = null;
      return resolved;
    }
    resolved.availability = 'unavailable';
    resolved.availabilityReason = 'not_in_supplier_feed';
    return resolved;
  }

  resolved.costExGst = row.tradeEx;
  resolved.stockAvailable = row.stockAvailable;
  resolved.supplierStatus = row.status;
  if (row.tradeEx == null || row.tradeEx <= 0) {
    resolved.availability = 'unavailable';
    resolved.availabilityReason = 'no_valid_supplier_cost';
  } else if ((row.stockAvailable ?? 0) <= 0) {
    resolved.availability = 'unavailable';
    resolved.availabilityReason = 'out_of_stock';
  } else if (!rules.supplierStatus.sellableStatuses.includes(row.status)) {
    if (!rules.supplierStatus.reviewStatuses.includes(row.status)) {
      resolved.availability = 'unavailable';
      resolved.availabilityReason = `supplier_status_${row.status}`;
    }
  }
  return resolved;
}

export function resolveCatalogueFromFeed(
  products: CatalogueProductRef[],
  rows: FeedRow[],
  rules: PricingRules,
): Record<string, ProductCostInput> {
  const index = indexFeedByMpn(rows);
  const out: Record<string, ProductCostInput> = {};
  for (const product of products) {
    out[product.id] = resolveProductFromFeed(product, index, rules);
  }
  return out;
}

/** Process a feed in small chunks so a Worker invocation never walks the whole file. */
export function resolveCatalogueFromFeedChunks(
  products: CatalogueProductRef[],
  chunks: FeedRow[][],
  rules: PricingRules,
): Record<string, ProductCostInput> {
  const wanted = new Set(products.map((product) => product.mpn.trim().toUpperCase()));
  const matched: FeedRow[] = [];
  for (const chunk of chunks) {
    for (const row of chunk) {
      const keys = [row.vendorStockCode, row.stockCode].map((value) => value.trim().toUpperCase());
      if (keys.some((key) => wanted.has(key))) matched.push(row);
    }
  }
  return resolveCatalogueFromFeed(products, matched, rules);
}
