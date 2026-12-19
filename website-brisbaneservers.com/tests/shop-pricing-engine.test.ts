import { describe, expect, it } from 'vitest';
import { loadPricingRules } from '../src/lib/shop/engine/rules';
import { cardFeeAud, priceCoveringCardFee, roundUpToEnding } from '../src/lib/shop/engine/money-round';
import { bundleProfit, includeCardFeeInPublishedPrice, priceBundle } from '../src/lib/shop/engine/price-bundle';
import { priceSingle } from '../src/lib/shop/engine/price-single';
import { refreshFromFeed } from '../src/lib/shop/engine/refresh';
import { proposedBundlePrices } from '../src/lib/shop/preview-prices';
import type { ProductCostInput } from '../src/lib/shop/engine/types';

const rules = loadPricingRules();

function product(overrides: Partial<ProductCostInput> & Pick<ProductCostInput, 'productId'>): ProductCostInput {
  return {
    category: 'networking',
    mpn: overrides.productId,
    costExGst: 100,
    stockAvailable: 20,
    supplierStatus: 'A',
    availability: 'available',
    availabilityReason: null,
    ...overrides,
  };
}

function essentialProducts(costEach = 200): Record<string, ProductCostInput> {
  return {
    'tplink-tl-sg1218mpe': product({ productId: 'tplink-tl-sg1218mpe', costExGst: costEach }),
    'ubiquiti-u7-pro': product({ productId: 'ubiquiti-u7-pro', costExGst: costEach }),
    'eaton-5s1200au': product({ productId: 'eaton-5s1200au', costExGst: costEach }),
  };
}

describe('pricing rules', () => {
  it('keeps the proposed rules in one config file', () => {
    expect(rules.rulesStatus).toBe('PROPOSED_NOT_APPROVED');
    expect(rules.bundles.hardwareMarkup).toBe(0.06);
    expect(rules.bundles.minGrossProfitAud).toBe(300);
    expect(rules.paymentFees.cardPercentOfIncGst).toBe(0.0165);
    expect(rules.paymentFees.cardFixedAud).toBe(0.3);
    expect(rules.refresh.scheduledRefreshEnabled).toBe(false);
  });

  it('rounds prices up to a figure ending in 9', () => {
    expect(roundUpToEnding(5270.01, rules)).toBe(5279);
    expect(roundUpToEnding(5279, rules)).toBe(5279);
    expect(roundUpToEnding(5279.01, rules)).toBe(5289);
  });
});

describe('card fee inclusion', () => {
  it('solves for the fee as a percentage of the final price', () => {
    const target = 1909;
    const solved = priceCoveringCardFee(target, rules);
    expect(solved - cardFeeAud(solved, rules)).toBeCloseTo(target, 8);
    const included = includeCardFeeInPublishedPrice(target, rules);
    expect(included).toBeGreaterThan(target);
    expect(included % 10).toBe(9);
    expect(included - cardFeeAud(included, rules)).toBeGreaterThanOrEqual(target - 1e-6);
  });

  it('shows before and after bundle prices on the preview catalogue', () => {
    const rows = proposedBundlePrices();
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row.priceBeforeCardFeeIncGst).not.toBeNull();
      expect(row.proposedPriceIncGst).not.toBeNull();
      expect(row.proposedPriceIncGst!).toBeGreaterThan(row.priceBeforeCardFeeIncGst!);
      expect(row.priceApproved).toBe(false);
    }
    expect(rows.find((row) => row.bundleId === 'office-network-essential')?.priceBeforeCardFeeIncGst).toBe(1909);
    expect(rows.find((row) => row.bundleId === 'office-network-essential')?.proposedPriceIncGst).toBe(1949);
    expect(rows.find((row) => row.bundleId === 'office-network-better')?.proposedPriceIncGst).toBe(4899);
    expect(rows.find((row) => row.bundleId === 'office-network-best')?.proposedPriceIncGst).toBe(5379);
    expect(rows.find((row) => row.bundleId === 'business-nas-backup-pack')?.proposedPriceIncGst).toBe(2809);
    expect(rows.find((row) => row.bundleId === 'team-laptop-rollout-3pack')?.proposedPriceIncGst).toBe(9739);
  });
});

describe('bundle floors and stock', () => {
  it('raises the price when a cost rise would break the profit floor', () => {
    const cheap = priceBundle('office-network-essential', essentialProducts(80), rules);
    const dear = priceBundle('office-network-essential', essentialProducts(900), rules);
    expect(cheap.availability).toBe('available');
    expect(dear.proposedPriceIncGst!).toBeGreaterThan(cheap.proposedPriceIncGst!);
    const profit = bundleProfit(dear.proposedPriceIncGst!, 900 * 4, 3 * 71, 55, rules);
    expect(profit.grossProfit).toBeGreaterThanOrEqual(300 - 1e-6);
    expect(profit.netAfterCard).toBeGreaterThanOrEqual(-1e-6);
  });

  it('keeps the last price when cost falls', () => {
    const first = priceBundle('office-network-essential', essentialProducts(200), rules);
    const held = priceBundle('office-network-essential', essentialProducts(80), rules, {
      bundles: {
        'office-network-essential': {
          proposedPriceIncGst: first.proposedPriceIncGst,
          lastPricedIncGst: first.proposedPriceIncGst,
        },
      },
    });
    expect(held.proposedPriceIncGst).toBe(first.proposedPriceIncGst);
    expect(held.pricingAction).toBe('held_previous_price_cost_fell');
  });

  it('hides a bundle when a component is out of stock', () => {
    const products = essentialProducts(200);
    products['eaton-5s1200au'] = product({
      productId: 'eaton-5s1200au',
      costExGst: 200,
      stockAvailable: 0,
      availability: 'unavailable',
      availabilityReason: 'out_of_stock',
    });
    const priced = priceBundle('office-network-essential', products, rules);
    expect(priced.availability).toBe('unavailable');
    expect(priced.proposedPriceIncGst).toBeNull();
  });
});

describe('single items', () => {
  it('keeps software, licensing, and Wasabi quote-only', () => {
    const software = priceSingle(
      product({ productId: 'ubiquiti-cybersecure-1y', category: 'software-and-licensing', costExGst: 50 }),
      rules,
      { mpn: 'UI', lowestStreetIncGst: 200 },
    );
    const wasabi = priceSingle(
      product({ productId: 'wasabi-cloud-vault-1tb', category: 'software-and-licensing', costExGst: 50 }),
      rules,
      { mpn: 'WASABI', lowestStreetIncGst: 200 },
    );
    expect(software.saleMode).toBe('quote_only');
    expect(wasabi.saleMode).toBe('quote_only');
  });

  it('keeps a hardware item quote-only without a street check', () => {
    const priced = priceSingle(product({ productId: 'ubiquiti-u7-pro', costExGst: 180 }), rules);
    expect(priced.saleMode).toBe('quote_only');
    expect(priced.quoteOnlyReason).toBe('no_street_price_check');
  });
});

describe('feed refresh', () => {
  it('marks a catalogue item unavailable when the feed row is out of stock', () => {
    const csv = [
      'StockCode,VendorStockCode,DealerEx,StockAvailable,Status,Type,PrimaryCategory,SecondaryCategory,Vendor,StockDescription,RRPEx',
      'SW1,U7-Pro,180,0,A,StockedItem,NETWORKING,ACCESS POINTS,UBIQUITI,Ubiquiti U7 Pro Wi-Fi 7 access point,320',
    ].join('\n');
    const result = refreshFromFeed({
      feedCsv: csv,
      products: [{ id: 'ubiquiti-u7-pro', category: 'networking', mpn: 'U7-Pro' }],
      bundles: [],
    });
    expect(result.products[0]?.availability).toBe('unavailable');
    expect(JSON.stringify(result)).not.toMatch(/dealerEx|costExGst|stockAvailable|supplierStockCode/i);
  });
});
