import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRICES_APPROVED, prices } from '../src/data/shop/prices';
import { CHECKOUT_ENABLED } from '../src/data/shop/shop-config';
import { evaluateSupplierOrderGate, gateAllowsSupplierOrder } from '../src/lib/shop/cash-gate';
import { isShopBuyPreview } from '../src/lib/shop/flags';
import { emptyChecks } from '../src/lib/shop/order-types';
import { previewBuyCatalogue, previewItem } from '../src/lib/shop/preview-catalogue';
import { previewTotalForLines } from '../src/lib/shop/preview-total';
import { proposedBundlePrice } from '../src/lib/shop/preview-prices';
import { gstIncludedCents } from '../src/lib/shop/money';
import { priceOrder } from '../src/lib/shop/pricing';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const envKeys = ['PUBLIC_SHOP_BUY_PREVIEW', 'PUBLIC_SHOP_LIVE', 'CF_PAGES', 'CF_PAGES_BRANCH'];

afterEach(() => {
  for (const key of envKeys) delete process.env[key];
});

describe('shop preview flag', () => {
  it('stays off by default', () => {
    expect(isShopBuyPreview()).toBe(false);
  });

  it('stays off on the production branch even when the variable is set', () => {
    process.env.PUBLIC_SHOP_BUY_PREVIEW = '1';
    process.env.CF_PAGES = '1';
    process.env.CF_PAGES_BRANCH = 'main';
    expect(isShopBuyPreview()).toBe(false);
  });

  it('turns on for a local review when the variable is set', () => {
    process.env.PUBLIC_SHOP_BUY_PREVIEW = '1';
    expect(isShopBuyPreview()).toBe(true);
  });

  it('turns on for a Cloudflare Pages preview branch', () => {
    process.env.CF_PAGES = '1';
    process.env.CF_PAGES_BRANCH = 'cursor/shop-buy-now-f7da';
    expect(isShopBuyPreview()).toBe(true);
  });

  it('stays off when the variable is explicitly disabled', () => {
    process.env.PUBLIC_SHOP_BUY_PREVIEW = '0';
    process.env.CF_PAGES = '1';
    process.env.CF_PAGES_BRANCH = 'cursor/shop-buy-now-f7da';
    expect(isShopBuyPreview()).toBe(false);
  });

  it('stays off when the live shop flag is set', () => {
    process.env.PUBLIC_SHOP_BUY_PREVIEW = '1';
    process.env.PUBLIC_SHOP_LIVE = '1';
    expect(isShopBuyPreview()).toBe(false);
  });
});

describe('preview placeholder prices', () => {
  it('keeps approved prices off and refuses a live order price', () => {
    expect(PRICES_APPROVED).toBe(false);
    expect(CHECKOUT_ENABLED).toBe(false);
    for (const entry of Object.values(prices)) {
      expect(entry.priceIncGstCents).toBeNull();
    }
    const priced = priceOrder([{ id: 'ubiquiti-cybersecure-1y', qty: 1 }]);
    expect(priced.ok).toBe(false);
    if (!priced.ok) expect(priced.code).toBe('PRICES_NOT_APPROVED');
  });

  it('builds one proposed bundle total with GST', () => {
    const proposed = proposedBundlePrice('office-network-essential');
    const total = previewTotalForLines([
      { id: 'office-network-essential', name: 'Small-office network pack (Essential, installed)', qty: 2 },
    ]);
    expect(proposed?.proposedPriceIncGst).toBeGreaterThan(proposed?.priceBeforeCardFeeIncGst ?? 0);
    expect(total.goodsIncGstCents).toBe(Math.round((proposed?.proposedPriceIncGst ?? 0) * 100) * 2);
    expect(total.gstCents).toBe(gstIncludedCents(total.totalIncGstCents));
    expect(total.note).toMatch(/not approved/i);
    expect(total.note).toMatch(/not for sale/i);
  });

  it('charges no delivery on an empty basket', () => {
    const total = previewTotalForLines([]);
    expect(total.totalIncGstCents).toBe(0);
    expect(total.deliveryIncGstCents).toBe(0);
  });

  it('offers fixed-price examples and keeps quoted delivery on a quote', () => {
    expect(previewItem('ubiquiti-cybersecure-1y')?.buyable).toBe(false);
    expect(previewItem('ubiquiti-u7-pro')?.buyable).toBe(false);
    expect(previewItem('ubiquiti-u7-pro')?.hardware).toBe(true);
    expect(previewItem('office-network-essential')?.buyable).toBe(true);
    expect(previewItem('office-network-essential')?.hardware).toBe(true);
  });

  it('puts the proposed card price on the bundle listing pages', () => {
    const bundlesPage = readFileSync(join(projectRoot, 'src', 'pages', 'shop', 'bundles', 'index.astro'), 'utf8');
    const shopPage = readFileSync(join(projectRoot, 'src', 'pages', 'shop', 'index.astro'), 'utf8');
    const card = readFileSync(join(projectRoot, 'src', 'components', 'shop', 'ShopBundleCard.astro'), 'utf8');
    const detail = readFileSync(join(projectRoot, 'src', 'components', 'shop', 'ShopBundleDetail.astro'), 'utf8');
    expect(bundlesPage).toContain('ShopBundleCard');
    expect(shopPage).toContain('ShopBundleCard');
    expect(bundlesPage).toContain('Fixed-price bundles');
    expect(bundlesPage).toContain('Available bundles');
    expect(bundlesPage).not.toMatch(/eyebrow="Bundles"\s+title="Bundles"/);
    expect(bundlesPage).not.toMatch(/title="Fixed-price bundles"[\s\S]*title="Fixed-price bundles"[\s\S]*title="Fixed-price bundles"/);
    expect(card).toContain('proposedPriceIncGst');
    expect(card).toContain('formatAudShopPrice');
    expect(card).not.toMatch(/surcharge/i);
    expect(detail).toContain('formatAudShopPrice');
    expect(detail).not.toMatch(/Before card-fee inclusion|After card-fee inclusion|Image to follow/);
  });

  it('does not put supplier fields in the preview catalogue', () => {
    const raw = JSON.stringify(previewBuyCatalogue());
    expect(raw).not.toMatch(/stockCode|dealerex|rrpex|costExGst|supplierStockCode|marginHeadroom/i);
  });
});

describe('preview checkout stays off the network', () => {
  it('does not call Stripe or create an order from the basket page', () => {
    const source = readFileSync(join(projectRoot, 'src', 'scripts', 'shop-basket-page.ts'), 'utf8');
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toMatch(/stripe\.com|sk_live|sk_test|placeSupplierOrder/i);
  });

  it('still refuses a supplier order when a card has no cleared funds', () => {
    const result = evaluateSupplierOrderGate({
      order: {
        paymentRail: 'stripe_card',
        hardware: false,
        preOrder: false,
        totalIncGstCents: 300,
        gstCents: 27,
        state: 'payment_received',
        availabilityAsOf: '2026-06-14T12:00:00.000Z',
      },
      checks: emptyChecks('ord_preview'),
      env: {
        limitGateCents: 500000,
        minGrossProfitCents: 7500,
        hardwareCardMode: 'A',
        cardHoldDays: null,
      },
      now: new Date('2026-06-15T00:00:00.000Z'),
    });
    expect(gateAllowsSupplierOrder(result)).toBe(false);
    expect(result.find((check) => check.id === 'funds_cleared')?.pass).toBe(false);
  });
});

describe('basket link', () => {
  it('appears only while the preview is on', async () => {
    delete process.env.PUBLIC_SHOP_BUY_PREVIEW;
    delete process.env.CF_PAGES;
    delete process.env.CF_PAGES_BRANCH;
    vi.resetModules();
    const closed = await import('../src/data/navigation');
    const closedShop = closed.navigation.find((item) => item.label === 'Shop');
    expect(closedShop?.children?.some((child) => child.href === '/shop/basket')).toBe(false);

    process.env.PUBLIC_SHOP_BUY_PREVIEW = '1';
    vi.resetModules();
    const open = await import('../src/data/navigation');
    const openShop = open.navigation.find((item) => item.label === 'Shop');
    expect(openShop?.children?.some((child) => child.href === '/shop/basket')).toBe(true);
  });
});
