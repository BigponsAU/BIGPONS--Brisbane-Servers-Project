import { describe, expect, it } from 'vitest';
import { bundles } from '../src/data/shop/bundles';
import { getDisplayPrice, PRICES_APPROVED, prices, type PriceEntry } from '../src/data/shop/prices';
import { products } from '../src/data/shop/products';
import { services } from '../src/data/shop/services';
import {
  checkBundleReferences,
  checkForbiddenCopy,
  checkLivePlaceholderRefs,
  checkPrices,
  checkShopData,
  isLiveShopPage,
} from '../scripts/check-shop-data';

const samplePrice = (cents: number | null, approvedOn: string | null): PriceEntry => ({
  priceIncGstCents: cents,
  approvedOn,
  validDays: 7,
});

describe('shop price checks', () => {
  it('allows null prices while approval is off', () => {
    expect(checkPrices({ 'example-switch': samplePrice(null, null) }, false)).toEqual([]);
  });

  it('fails a non-null price while approval is off', () => {
    const issues = checkPrices({ 'example-switch': samplePrice(100, '2026-12-04') }, false);
    expect(issues.some((issue) => issue.code === 'PRICE_NOT_APPROVED')).toBe(true);
  });

  it('fails a non-null price that has no approval date', () => {
    const issues = checkPrices({ 'example-switch': samplePrice(100, null) }, true);
    expect(issues.some((issue) => issue.code === 'PRICE_MISSING_APPROVAL_DATE')).toBe(true);
  });

  it('shows Quote on request for the checked-in catalogue', () => {
    expect(PRICES_APPROVED).toBe(false);
    for (const id of Object.keys(prices)) {
      expect(prices[id]?.priceIncGstCents).toBeNull();
      expect(getDisplayPrice(id)).toBe('Quote on request');
    }
    expect(getDisplayPrice('missing-id')).toBe('Quote on request');
  });
});

describe('shop reference checks', () => {
  it('fails a bundle that names an unknown product or service', () => {
    const broken = [
      {
        ...bundles[0]!,
        includes: [{ productId: 'not-a-product', qty: 1 }],
        services: [{ serviceId: 'not-a-service', optional: true }],
      },
    ];
    const issues = checkBundleReferences(broken, products, services);
    expect(issues.map((issue) => issue.code).sort()).toEqual(['UNKNOWN_PRODUCT', 'UNKNOWN_SERVICE']);
  });

  it('accepts the checked-in bundles', () => {
    expect(checkBundleReferences(bundles, products, services)).toEqual([]);
  });
});

describe('live placeholder pages', () => {
  it('flags a live page that names a placeholder', () => {
    const issues = checkLivePlaceholderRefs(
      [{ path: 'src/pages/shop/example.astro', source: 'export const live = true;\nexample-switch' }],
      products,
      bundles,
    );
    expect(issues.some((issue) => issue.code === 'LIVE_PLACEHOLDER')).toBe(true);
  });

  it('ignores a draft page', () => {
    expect(isLiveShopPage('export const live = false;\nexample-switch')).toBe(false);
    expect(
      checkLivePlaceholderRefs(
        [{ path: 'src/pages/shop/draft.astro', source: 'example-switch' }],
        products,
        bundles,
      ),
    ).toEqual([]);
  });
});

describe('forbidden shop copy', () => {
  it('flags dealer columns, reseller claims, hourly wording, surcharge, and dollar amounts', () => {
    const samples = [
      'DealerEx',
      'RRPEx',
      'authorised reseller',
      'authorized reseller',
      'certified partner',
      'per hour',
      'hourly',
      'surcharge',
      'a $9 fee',
    ];
    for (const source of samples) {
      const issues = checkForbiddenCopy([{ path: 'src/data/shop/sample.ts', source }]);
      expect(issues.some((issue) => issue.code === 'FORBIDDEN_COPY')).toBe(true);
    }
  });
});

describe('checked-in shop catalogue', () => {
  it('passes the build check', () => {
    const result = checkShopData();
    expect(result.passed, result.message).toBe(true);
  });
});
