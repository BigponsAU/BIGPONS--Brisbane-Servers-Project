import { describe, expect, it } from 'vitest';
import { PRICES_APPROVED } from '../src/data/shop/prices';
import { CHECKOUT_ENABLED, ORDER_TRACKING_ENABLED, QUOTE_ENABLED } from '../src/data/shop/shop-config';
import type { Bundle, Product, ServiceAddOn } from '../src/data/shop/types';
import { formatAudShopPrice, gstIncludedCents } from '../src/lib/shop/money';
import { railAllowed } from '../src/lib/shop/payment-policy';
import { getPriceCatalog, priceOrder, type PriceCatalog } from '../src/lib/shop/pricing';

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 'soft-1',
    slug: 'soft-1',
    placeholder: false,
    brand: 'Example Brand',
    mpn: 'SOFT-1',
    name: 'Example mailbox',
    category: 'software-and-licensing',
    specSummary: ['One mailbox.'],
    warrantyText: 'Terms on the quote.',
    deliveryMode: 'drop_ship',
    supplier: { id: 'microsoft_direct' },
    freight: 'included_metro',
    ...overrides,
  };
}

function service(overrides: Partial<ServiceAddOn> = {}): ServiceAddOn {
  return {
    id: 'setup-1',
    name: 'Example setup',
    scope: ['Connect the items named on the order.'],
    exclusions: ['Cabling in walls.'],
    assumptions: ['Fixed price for a defined scope.'],
    ...overrides,
  };
}

function bundle(overrides: Partial<Bundle> = {}): Bundle {
  return {
    id: 'bundle-1',
    slug: 'bundle-1',
    placeholder: false,
    name: 'Example software bundle',
    tagline: 'A fixed example.',
    audience: 'A small office.',
    includes: [{ productId: 'soft-1', qty: 1 }],
    services: [{ serviceId: 'setup-1', optional: true }],
    notIncluded: ['Hardware.'],
    deliveryMode: 'drop_ship',
    deliveryText: 'Delivery is included for Brisbane metro.',
    warrantyText: 'Terms on the quote.',
    ...overrides,
  };
}

function catalog(overrides: Partial<PriceCatalog> = {}): PriceCatalog {
  return {
    pricesApproved: true,
    prices: {
      'soft-1': { priceIncGstCents: 11000, approvedOn: '2026-01-01', validDays: 7 },
      'setup-1': { priceIncGstCents: 5500, approvedOn: '2026-01-01', validDays: 7 },
      'bundle-1': { priceIncGstCents: 22000, approvedOn: '2026-01-01', validDays: 7 },
    },
    products: [product()],
    bundles: [bundle()],
    services: [service()],
    ...overrides,
  };
}

describe('shop display prices', () => {
  it('groups thousands and keeps the inc GST label', () => {
    expect(formatAudShopPrice(194900)).toBe(`${String.fromCharCode(36)}1,949 inc GST`);
    expect(formatAudShopPrice(973900)).toBe(`${String.fromCharCode(36)}9,739 inc GST`);
  });
});

describe('price flags', () => {
  it('keeps prices, checkout, and tracking off in the checked-in config', () => {
    expect(PRICES_APPROVED).toBe(false);
    expect(QUOTE_ENABLED).toBe(false);
    expect(CHECKOUT_ENABLED).toBe(false);
    expect(ORDER_TRACKING_ENABLED).toBe(false);
    const live = priceOrder([{ id: 'ubiquiti-cybersecure-1y', qty: 1 }]);
    expect(live.ok).toBe(false);
    if (!live.ok) expect(live.code).toBe('PRICES_NOT_APPROVED');
    expect(getPriceCatalog().pricesApproved).toBe(false);
  });
});

describe('priceOrder', () => {
  it('ignores a price sent by the client', () => {
    const priced = priceOrder(
      [{ id: 'soft-1', qty: 2, priceIncGstCents: 1 }],
      catalog(),
    );
    expect(priced.ok).toBe(true);
    if (!priced.ok) return;
    expect(priced.value.lines[0]?.unitIncGstCents).toBe(11000);
    expect(priced.value.totalIncGstCents).toBe(22000);
    expect(priced.value.gstCents).toBe(gstIncludedCents(22000));
    expect(priced.value).not.toHaveProperty('feeCents');
    expect(priced.value).not.toHaveProperty('paymentFeeCents');
  });

  it('refuses an unapproved catalogue even when a fixture price is filled in', () => {
    const priced = priceOrder([{ id: 'soft-1', qty: 1, priceIncGstCents: 1 }], catalog({ pricesApproved: false }));
    expect(priced.ok).toBe(false);
    if (!priced.ok) expect(priced.code).toBe('PRICES_NOT_APPROVED');
  });

  it('refuses a placeholder, a missing price, and quoted freight', () => {
    expect(priceOrder([{ id: 'soft-1', qty: 1 }], catalog({ products: [product({ placeholder: true })] })).ok).toBe(false);
    const missing = priceOrder(
      [{ id: 'soft-1', qty: 1 }],
      catalog({ prices: { 'soft-1': { priceIncGstCents: null, approvedOn: null, validDays: 7 } } }),
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe('PRICE_MISSING');
    const freight = priceOrder(
      [{ id: 'soft-1', qty: 1 }],
      catalog({ products: [product({ freight: 'quoted' })] }),
    );
    expect(freight.ok).toBe(false);
    if (!freight.ok) expect(freight.code).toBe('FREIGHT_QUOTED');
  });

  it('marks an individual hardware item and prices a hardware bundle as one total', () => {
    const hardware = priceOrder(
      [{ id: 'soft-1', qty: 1 }],
      catalog({ products: [product({ category: 'networking' })] }),
    );
    expect(hardware.ok).toBe(true);
    if (hardware.ok) {
      expect(hardware.value.individualHardware).toBe(true);
      expect(hardware.value.hardware).toBe(true);
    }

    const packed = priceOrder(
      [{ id: 'bundle-1', qty: 1, addOnIds: ['setup-1'] }],
      catalog({
        products: [product({ category: 'business-notebooks', id: 'soft-1' })],
        bundles: [bundle({ includes: [{ productId: 'soft-1', qty: 1 }] })],
      }),
    );
    expect(packed.ok).toBe(true);
    if (!packed.ok) return;
    expect(packed.value.individualHardware).toBe(false);
    expect(packed.value.hardware).toBe(true);
    expect(packed.value.totalIncGstCents).toBe(27500);
    expect(packed.value.lines).toHaveLength(2);
  });

  it('treats storage as hardware and keeps it PayID-only by default', () => {
    delete process.env.SHOP_HARDWARE_CARD_MODE;
    const disk = priceOrder(
      [{ id: 'soft-1', qty: 1 }],
      catalog({ products: [product({ category: 'storage' })] }),
    );
    expect(disk.ok).toBe(true);
    if (disk.ok) {
      expect(disk.value.hardware).toBe(true);
      expect(disk.value.individualHardware).toBe(true);
      expect(railAllowed(disk.value, 'stripe_card').ok).toBe(false);
    }

    const packed = priceOrder(
      [{ id: 'bundle-1', qty: 1 }],
      catalog({
        products: [product({ category: 'storage', id: 'soft-1' })],
        bundles: [bundle({ includes: [{ productId: 'soft-1', qty: 1 }] })],
      }),
    );
    expect(packed.ok).toBe(true);
    if (!packed.ok) return;
    expect(packed.value.hardware).toBe(true);
    expect(packed.value.individualHardware).toBe(false);
    const card = railAllowed(packed.value, 'stripe_card');
    expect(card.ok).toBe(false);
    if (!card.ok) expect(card.code).toBe('HARDWARE_PAYID_ONLY');
    expect(railAllowed(packed.value, 'payid').ok).toBe(true);

    const software = priceOrder([{ id: 'bundle-1', qty: 1 }], catalog());
    expect(software.ok).toBe(true);
    if (software.ok) expect(railAllowed(software.value, 'stripe_card').ok).toBe(true);
  });

  it('takes a pre-order deposit inside the allowed band and shows one amount due', () => {
    const priced = priceOrder(
      [{ id: 'bundle-1', qty: 1 }],
      catalog({
        bundles: [bundle({ deliveryMode: 'pre_order', depositPercent: 25 })],
        prices: {
          'bundle-1': { priceIncGstCents: 40000, approvedOn: '2026-01-01', validDays: 7 },
        },
      }),
    );
    expect(priced.ok).toBe(true);
    if (!priced.ok) return;
    expect(priced.value.depositCents).toBe(10000);
    expect(priced.value.amountDueCents).toBe(10000);
    expect(priced.value.totalIncGstCents).toBe(40000);
    expect(priced.value.gstCents).toBe(gstIncludedCents(40000));

    const low = priceOrder(
      [{ id: 'bundle-1', qty: 1 }],
      catalog({ bundles: [bundle({ deliveryMode: 'pre_order', depositPercent: 10 })] }),
    );
    expect(low.ok).toBe(false);
    if (!low.ok) expect(low.code).toBe('DEPOSIT_NOT_SET');
  });
});
