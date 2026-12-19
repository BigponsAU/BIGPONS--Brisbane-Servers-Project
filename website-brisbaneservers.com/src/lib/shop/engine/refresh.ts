import { chunkRows, parseFeedCsv } from './feed';
import { priceBundle } from './price-bundle';
import { priceSingle } from './price-single';
import { resolveCatalogueFromFeedChunks, type CatalogueProductRef } from './resolve-products';
import { loadPricingRules, type PricingRules } from './rules';
import { assertNoCostFields } from './customer-facing';
import type { LastPriceState, StreetCheck } from './types';
import { rankFeedInChunks } from '../ranking/rank-feed';

export interface RefreshInput {
  feedCsv: string;
  products: CatalogueProductRef[];
  bundles: Array<{ id: string; name: string }>;
  previous?: LastPriceState | null;
  streetChecks?: StreetCheck[];
  rules?: PricingRules;
}

export interface CustomerFacingRefresh {
  status: 'PROPOSAL_NOT_APPROVED_DO_NOT_PUBLISH';
  bundles: Array<{
    bundleId: string;
    availability: 'available' | 'unavailable';
    priceBeforeCardFeeIncGst: number | null;
    proposedPriceIncGstAud: number | null;
    priceApproved: false;
    priceStatus: string;
  }>;
  products: Array<{
    productId: string;
    availability: 'available' | 'unavailable';
    saleMode: string;
    proposedPriceIncGstAud: number | null;
    priceApproved: false;
  }>;
  ranked: Record<string, unknown>;
}

/**
 * Refresh catalogue prices and ranking from a supplier feed.
 * Costs stay inside this function. The returned object is customer-facing only.
 * Callers on Cloudflare should pass one feed chunk at a time through the
 * lower-level helpers when the feed is large.
 */
export function refreshFromFeed(input: RefreshInput): CustomerFacingRefresh {
  const rules = loadPricingRules(input.rules);
  const rows = parseFeedCsv(input.feedCsv);
  const chunks = chunkRows(rows, rules.refresh.feedChunkSize);
  const resolved = resolveCatalogueFromFeedChunks(input.products, chunks, rules);
  const streetByMpn = new Map((input.streetChecks ?? []).map((row) => [row.mpn.toUpperCase(), row]));

  const bundles = Object.keys(rules.bundles.definitions).map((bundleId) => {
    const priced = priceBundle(bundleId, resolved, rules, input.previous ?? null);
    const available = priced.availability === 'available';
    return {
      bundleId,
      availability: priced.availability,
      priceBeforeCardFeeIncGst: available ? priced.priceBeforeCardFeeIncGst : null,
      proposedPriceIncGstAud: available ? priced.proposedPriceIncGst : null,
      priceApproved: false as const,
      priceStatus: available ? 'proposed_not_approved' : 'not_priced_unavailable',
    };
  });

  const products = input.products.map((product) => {
    const cost = resolved[product.id];
    const priced = priceSingle(cost, rules, streetByMpn.get(product.mpn.toUpperCase()));
    return {
      productId: product.id,
      availability: priced.availability,
      saleMode: priced.saleMode,
      proposedPriceIncGstAud: priced.proposedBuyNowPriceIncGst,
      priceApproved: false as const,
    };
  });

  const ranked = rankFeedInChunks(rows, {
    chunkSize: rules.refresh.feedChunkSize,
    bundles: input.bundles,
  });

  const output: CustomerFacingRefresh = {
    status: 'PROPOSAL_NOT_APPROVED_DO_NOT_PUBLISH',
    bundles,
    products,
    ranked,
  };
  assertNoCostFields(output);
  return output;
}
