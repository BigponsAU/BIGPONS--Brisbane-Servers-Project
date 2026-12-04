import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Product } from '../src/data/shop/types';
import { createShopOrder } from '../src/lib/shop/create-order';
import { resetShopStoreForTests } from '../src/lib/shop/order-store';
import { usePriceCatalogForTests, type PriceCatalog } from '../src/lib/shop/pricing';
import { POST } from '../src/pages/_api/shop/order-lookup';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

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
  return {
    pricesApproved: true,
    prices: { 'soft-1': { priceIncGstCents: 11000, approvedOn: '2026-01-01', validDays: 7 } },
    products: [product],
    bundles: [],
    services: [],
  };
}

function lookup(body: unknown, ip = '203.0.113.90') {
  return POST({
    request: new Request('https://brisbaneservers.com/api/shop/order-lookup', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  } as Parameters<typeof POST>[0]);
}

beforeEach(() => {
  resetShopStoreForTests();
  usePriceCatalogForTests(catalog());
  process.env.PUBLIC_SHOP_CHECKOUT_ENABLED = '1';
  process.env.PUBLIC_SHOP_ORDER_TRACKING_ENABLED = '1';
});

describe('order lookup', () => {
  it('does not use the account session', () => {
    const source = readFileSync(join(root, 'src/pages/_api/shop/order-lookup.ts'), 'utf8');
    const view = readFileSync(join(root, 'src/lib/shop/customer-view.ts'), 'utf8');
    expect(source).not.toMatch(/requireAuth|\/auth\/me|account-workspace/);
    expect(view).not.toMatch(/requireAuth|\/auth\/me/);
  });

  it('returns one customer view and refuses a different email', async () => {
    const created = await createShopOrder({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '',
      address: { line1: '1 Example Street', suburb: 'Brisbane', state: 'QLD', postcode: '4000' },
      paymentRail: 'payid',
      consent: true,
      company: '',
      lines: [{ id: 'soft-1', qty: 1 }],
    });
    if (!created.ok || created.spam) throw new Error('expected an order');
    const wrong = await lookup({ ref: created.ref, email: 'other@example.com' });
    expect(wrong.status).toBe(404);
    const missing = await lookup({ ref: 'BP-ORD-2026-9999', email: 'ada@example.com' }, '203.0.113.91');
    expect(missing.status).toBe(404);
    expect(await wrong.json()).toEqual(await missing.json());

    const found = await lookup({ ref: created.ref, email: 'Ada@Example.com' }, '203.0.113.92');
    expect(found.status).toBe(200);
    const payload = await found.json() as { order: Record<string, unknown> };
    expect(payload.order.ref).toBe(created.ref);
    expect(payload.order.timeline).toEqual(expect.any(Array));
    const labels = (payload.order.timeline as { label: string }[]).map((step) => step.label);
    expect(labels).toContain('Order received');
    expect(labels).toContain('Ordered from our supplier');
    const encoded = JSON.stringify(payload);
    expect(encoded).not.toContain('EXAMPLE-STOCK');
    expect(encoded).not.toContain(created.token);
    expect(encoded).not.toMatch(/supplierCost|stockCode|stripeFee|linkToken/i);

    delete process.env.PUBLIC_SHOP_ORDER_TRACKING_ENABLED;
    const closed = await lookup({ ref: created.ref, email: 'ada@example.com' }, '203.0.113.93');
    expect(closed.status).toBe(403);
  });
});
