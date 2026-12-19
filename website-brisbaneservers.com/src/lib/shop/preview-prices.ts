import proposedJson from '../../data/shop/proposed-prices-customer-facing.json';
import { includeCardFeeInPublishedPrice } from './engine/price-bundle';
import { loadPricingRules } from './engine/rules';

export interface ProposedBundlePrice {
  bundleId: string;
  name: string;
  availability: 'available' | 'unavailable';
  priceBeforeCardFeeIncGst: number | null;
  proposedPriceIncGst: number | null;
  priceApproved: false;
  priceStatus: string;
}

export interface ProposedProductPrice {
  productId: string;
  availability: 'available' | 'unavailable';
  saleMode: string;
  proposedPriceIncGst: number | null;
}

interface ProposedFile {
  status: string;
  note: string;
  bundles: Array<{
    bundleId: string;
    name: string;
    availability: string;
    proposedPriceIncGstAud: number | null;
    priceApproved: boolean;
    priceStatus: string;
  }>;
  products: Array<{
    productId: string;
    availability: string;
    saleMode: string;
    proposedPriceIncGstAud: number | null;
  }>;
}

const proposed = proposedJson as ProposedFile;

const rules = loadPricingRules();

export const PROPOSED_PRICE_NOTE =
  'Proposed price, not approved. Not for sale. One price for every payment method.';

export function proposedBundlePrices(): ProposedBundlePrice[] {
  return proposed.bundles
    .filter((bundle) => bundle.availability === 'available' && bundle.proposedPriceIncGstAud != null)
    .map((bundle) => {
      const before = bundle.proposedPriceIncGstAud as number;
      return {
        bundleId: bundle.bundleId,
        name: bundle.name,
        availability: 'available' as const,
        priceBeforeCardFeeIncGst: before,
        proposedPriceIncGst: includeCardFeeInPublishedPrice(before, rules),
        priceApproved: false as const,
        priceStatus: 'proposed_not_approved',
      };
    });
}

export function proposedBundlePrice(bundleId: string): ProposedBundlePrice | undefined {
  return proposedBundlePrices().find((bundle) => bundle.bundleId === bundleId);
}

export function proposedProductPrice(productId: string): ProposedProductPrice | undefined {
  const row = proposed.products.find((product) => product.productId === productId);
  if (!row) return undefined;
  return {
    productId: row.productId,
    availability: row.availability === 'available' ? 'available' : 'unavailable',
    saleMode: row.saleMode,
    proposedPriceIncGst: row.proposedPriceIncGstAud,
  };
}

export function isHiddenFromShop(id: string): boolean {
  const bundle = proposed.bundles.find((row) => row.bundleId === id);
  if (bundle) return bundle.availability !== 'available';
  const product = proposed.products.find((row) => row.productId === id);
  if (product) return product.availability !== 'available';
  return false;
}

export function visibleProposedBundles(): ProposedBundlePrice[] {
  return proposedBundlePrices();
}
