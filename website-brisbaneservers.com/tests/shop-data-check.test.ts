import { describe, expect, it } from 'vitest';
import { bundles } from '../src/data/shop/bundles';
import { getShopIndexablePaths, listPublicItems } from '../src/data/shop/catalogue';
import { policyBlocks } from '../src/data/shop/policies';
import { getDisplayPrice, PRICES_APPROVED, prices, type PriceEntry } from '../src/data/shop/prices';
import { products } from '../src/data/shop/products';
import { services } from '../src/data/shop/services';
import {
  checkBundleReferences,
  checkDuplicateSlugs,
  checkForbiddenCopy,
  checkLivePlaceholderRefs,
  checkLivePolicyBlocks,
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
      [{ ...products[0]!, id: 'example-switch', slug: 'example-switch', placeholder: true }],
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
      'Please buy this',
    ];
    for (const source of samples) {
      const issues = checkForbiddenCopy([{ path: 'src/data/shop/sample.ts', source }]);
      expect(issues.some((issue) => issue.code === 'FORBIDDEN_COPY')).toBe(true);
    }
    expect(checkForbiddenCopy([{ path: 'src/components/shop/sample.astro', source: 'Buy now' }])).toEqual([]);
  });
});

describe('checked-in shop catalogue', () => {
  it('passes the build check', () => {
    const result = checkShopData();
    expect(result.passed, result.message).toBe(true);
  });

  it('keeps supplier fields off the public catalogue', () => {
    const serialized = JSON.stringify(listPublicItems());
    expect(serialized).not.toMatch(/stockCode|dealerex|rrpex|costExGst|supplierStockCode|microsoft_direct/i);
  });

  it('lists only the shop home and category pages for the sitemap', () => {
    const paths = getShopIndexablePaths();
    expect(paths).toContain('/shop');
    expect(paths.some((path) => path.startsWith('/shop/category/'))).toBe(true);
    expect(paths.some((path) => path === '/shop/example-switch')).toBe(false);
    expect(paths.some((path) => path.startsWith('/shop/p/'))).toBe(false);
  });
});

describe('shop slug and policy gates', () => {
  it('flags a reused slug', () => {
    const issues = checkDuplicateSlugs(products, [{ ...bundles[0]!, slug: products[0]!.slug }]);
    expect(issues.some((issue) => issue.code === 'DUPLICATE_SLUG')).toBe(true);
  });

  it('fails a live build while a policy block is still tbd', () => {
    expect(policyBlocks.every((block) => block.tbd === false)).toBe(true);
    expect(checkLivePolicyBlocks(policyBlocks, true)).toEqual([]);
    expect(checkLivePolicyBlocks([{ id: 'sample', text: 'Still open', tbd: true }], false)).toEqual([]);
    expect(checkLivePolicyBlocks([{ id: 'sample', text: 'Still open', tbd: true }], true).map((issue) => issue.code)).toEqual(['TBD_WHILE_LIVE']);
  });
});
