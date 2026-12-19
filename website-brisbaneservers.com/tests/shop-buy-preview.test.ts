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
import {
  PREVIEW_DELIVERY_INC_GST_CENTS,
  PREVIEW_UNIT_INC_GST_CENTS,
  previewTotalForLines,
} from '../src/lib/shop/preview-total';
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
    const priced = priceOrder([{ id: 'example-mailbox', qty: 1 }]);
    expect(priced.ok).toBe(false);
    if (!priced.ok) expect(priced.code).toBe('PRICES_NOT_APPROVED');
  });

  it('builds one placeholder total with GST and delivery', () => {
    const total = previewTotalForLines([
      { id: 'example-mailbox', name: 'Example Mailbox Licence', qty: 2 },
    ]);
    expect(total.goodsIncGstCents).toBe(PREVIEW_UNIT_INC_GST_CENTS * 2);
    expect(total.deliveryIncGstCents).toBe(PREVIEW_DELIVERY_INC_GST_CENTS);
    expect(total.totalIncGstCents).toBe(PREVIEW_UNIT_INC_GST_CENTS * 2 + PREVIEW_DELIVERY_INC_GST_CENTS);
    expect(total.gstCents).toBe(gstIncludedCents(total.totalIncGstCents));
    expect(total.note).toMatch(/not an approved price/i);
    expect(total.note).toMatch(/not for sale/i);
  });

  it('charges no delivery on an empty basket', () => {
    const total = previewTotalForLines([]);
    expect(total.totalIncGstCents).toBe(0);
    expect(total.deliveryIncGstCents).toBe(0);
  });

  it('offers fixed-price examples and keeps quoted delivery on a quote', () => {
    expect(previewItem('example-mailbox')?.buyable).toBe(true);
    expect(previewItem('example-mailbox')?.hardware).toBe(false);
    expect(previewItem('example-switch')?.buyable).toBe(true);
    expect(previewItem('example-switch')?.hardware).toBe(true);
    expect(previewItem('example-disk')?.buyable).toBe(false);
    expect(previewItem('example-notebook')?.buyable).toBe(false);
    expect(previewItem('example-office-starter')?.buyable).toBe(true);
    expect(previewItem('example-office-starter')?.hardware).toBe(true);
  });

  it('does not put supplier fields in the preview catalogue', () => {
    const raw = JSON.stringify(previewBuyCatalogue());
    expect(raw).not.toMatch(/stockCode|dealerex|rrpex|dicker|wasabi|microsoft_direct|margin/i);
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
