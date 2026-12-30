import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Bundle, Product } from '../src/data/shop/types';
import { CHECKOUT_ENABLED, ORDER_TRACKING_ENABLED, QUOTE_ENABLED } from '../src/data/shop/shop-config';
import { accountOrderSummary, listAccountOrdersForEmail } from '../src/lib/shop/account-orders';
import { createShopOrder } from '../src/lib/shop/create-order';
import { getOrderStore, resetShopStoreForTests } from '../src/lib/shop/order-store';
import { usePriceCatalogForTests, type PriceCatalog } from '../src/lib/shop/pricing';
import { standaloneApiRoutes } from '../standalone-api/route-manifest';

const root = join(__dirname, '..');

function catalog(): PriceCatalog {
  const product: Product = {
    id: 'soft-1',
    slug: 'soft-1',
    placeholder: false,
    brand: 'Example Brand',
    mpn: 'SOFT-1',
    name: 'Example mailbox',
    category: 'software-and-licensing',
    specSummary: [],
    warrantyText: 'Terms on the quote.',
    deliveryMode: 'drop_ship',
    supplier: { id: 'microsoft_direct', stockCode: 'EXAMPLE-STOCK-LIC' },
    freight: 'included_metro',
  };
  const bundle: Bundle = {
    id: 'bundle-1',
    slug: 'bundle-1',
    placeholder: false,
    name: 'Example software bundle',
    tagline: 'A fixed example.',
    audience: 'An office.',
    includes: [{ productId: 'soft-1', qty: 1 }],
    services: [],
    notIncluded: [],
    deliveryMode: 'drop_ship',
    deliveryText: 'Delivery is included for Brisbane metro.',
    warrantyText: 'Terms on the quote.',
  };
  return {
    pricesApproved: true,
    prices: {
      'soft-1': { priceIncGstCents: 11000, approvedOn: '2026-01-01', validDays: 7 },
      'bundle-1': { priceIncGstCents: 40000, approvedOn: '2026-01-01', validDays: 7 },
    },
    products: [product],
    bundles: [bundle],
    services: [],
  };
}

function body(email: string) {
  return {
    name: 'Ada Lovelace',
    email,
    phone: '',
    address: { line1: '1 Example Street', suburb: 'Brisbane', state: 'QLD', postcode: '4000' },
    paymentRail: 'payid',
    consent: true,
    company: '',
    lines: [{ id: 'soft-1', qty: 1, priceIncGstCents: 1 }],
  };
}

beforeEach(() => {
  resetShopStoreForTests();
  usePriceCatalogForTests(catalog());
  process.env.PUBLIC_SHOP_CHECKOUT_ENABLED = '1';
  delete process.env.PUBLIC_SHOP_ORDER_TRACKING_ENABLED;
});

describe('customer account orders', () => {
  it('keeps shop flags off', () => {
    expect(QUOTE_ENABLED).toBe(false);
    expect(CHECKOUT_ENABLED).toBe(false);
    expect(ORDER_TRACKING_ENABLED).toBe(false);
  });

  it('lists only the signed-in email and keeps delivery dates truthful', async () => {
    const created = await createShopOrder(body('ada@example.com'));
    expect(created.ok).toBe(true);
    if (!created.ok || created.spam) throw new Error('order was not created');
    await createShopOrder(body('other@example.com'));

    const store = getOrderStore();
    const order = await store.getByRef(created.ref);
    expect(order).toBeTruthy();
    if (!order) return;
    order.etaText = '2 to 5 business days after payment clears';
    await store.saveOrder(order);

    const ada = await listAccountOrdersForEmail('Ada@example.com');
    expect(ada).toHaveLength(1);
    expect(ada[0]?.ref).toBe(created.ref);
    expect(ada[0]?.status).toBe('Waiting for your PayID payment');
    expect(ada[0]?.expectedDelivery).toBe('2 to 5 business days after payment clears');
    expect(ada[0]?.actualDelivery).toBeNull();
    expect(ada[0]?.items[0]?.name).toBe('Example mailbox');

    const empty = await listAccountOrdersForEmail('nobody@example.com');
    expect(empty).toEqual([]);
  });

  it('does not invent a delivery date when none is stored', async () => {
    const created = await createShopOrder(body('ada@example.com'));
    expect(created.ok && !created.spam).toBe(true);
    if (!created.ok || created.spam) return;
    const store = getOrderStore();
    const order = await store.getByRef(created.ref);
    const lines = order ? await store.listLines(order.id) : [];
    const summary = accountOrderSummary(order!, lines, []);
    expect(summary.expectedDelivery).toBeNull();
    expect(summary.actualDelivery).toBeNull();
  });

  it('requires a session for the account orders route', () => {
    const source = readFileSync(join(root, 'src/pages/_api/shop/my-orders.ts'), 'utf8');
    expect(source).toContain('requireAuth');
    expect(source).toContain('listAccountOrdersForEmail');
    const routePaths = new Set(standaloneApiRoutes.map((route) => route.path));
    expect(routePaths.has('/api/shop/my-orders')).toBe(true);
  });

  it('lands signed-in customers on the new account section and keeps legal links', () => {
    const auth = readFileSync(join(root, 'src/scripts/account-auth.ts'), 'utf8');
    const home = readFileSync(join(root, 'src/components/account/AccountCustomerHome.astro'), 'utf8');
    const homeScript = readFileSync(join(root, 'src/scripts/account-customer-home.ts'), 'utf8');
    const insurance = readFileSync(join(root, 'src/pages/insurance.astro'), 'utf8');
    const inline = readFileSync(join(root, 'public/account-inline-boot.js'), 'utf8');

    expect(auth).toContain('showCustomerAccountHome');
    expect(auth).toContain('openWorkspaceDashboard');
    expect(home).toContain('/terms-of-service/');
    expect(home).toContain('/insurance/');
    expect(homeScript).toContain('No orders are listed for this account yet.');
    expect(inline).toContain('account-customer-home');
    expect(insurance).toContain('Cover details will be published here');
    expect(insurance).toContain('not yet in force');
    expect(insurance).toContain('late January 2027');
    expect(insurance).not.toMatch(/small|solo|one-person/i);
    expect(insurance).not.toMatch(/insurer is|policy number|\$[0-9]/i);
  });
});
