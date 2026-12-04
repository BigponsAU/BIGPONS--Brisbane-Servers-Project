import { beforeEach, describe, expect, it } from 'vitest';
import type { Product } from '../src/data/shop/types';
import { createShopOrder } from '../src/lib/shop/create-order';
import { getOrderStore, resetShopStoreForTests } from '../src/lib/shop/order-store';
import type { ShopOrder } from '../src/lib/shop/order-types';
import { usePriceCatalogForTests, type PriceCatalog } from '../src/lib/shop/pricing';
import { GET as exportCsv } from '../src/pages/_api/shop/admin/export';
import { GET as listOrders } from '../src/pages/_api/shop/admin/orders';
import { GET as getOrder, POST as act } from '../src/pages/_api/shop/admin/orders/[ref]';

const TOKEN = 'test-admin-token';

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
    supplier: { id: 'microsoft_direct' },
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

function call(route: typeof listOrders, path: string, token: string | null, method = 'GET', body?: unknown) {
  return route({
    params: { ref: path.split('/').pop() },
    request: new Request(`https://brisbaneservers.com${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.80',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
  } as unknown as Parameters<typeof listOrders>[0]);
}

beforeEach(() => {
  resetShopStoreForTests();
  usePriceCatalogForTests(catalog());
  process.env.PUBLIC_SHOP_CHECKOUT_ENABLED = '1';
  process.env.SHOP_ADMIN_TOKEN = TOKEN;
  process.env.SUPPLIER_LIMIT_GATE_CENTS = '500000';
  delete process.env.SHOP_HARDWARE_CARD_MODE;
});

describe('shop back office', () => {
  it('refuses a missing token and a wrong token on every back office route', async () => {
    const routes = [
      () => call(listOrders, '/api/shop/admin/orders', null),
      () => call(getOrder, '/api/shop/admin/orders/BP-ORD-2026-0001', ''),
      () => call(act, '/api/shop/admin/orders/BP-ORD-2026-0001', 'wrong-token', 'POST', { action: 'close' }),
      () => call(exportCsv, '/api/shop/admin/export.csv', null),
    ];
    for (const route of routes) {
      const response = await route();
      expect([401, 503]).toContain(response.status);
    }
    delete process.env.SHOP_ADMIN_TOKEN;
    const unconfigured = await call(listOrders, '/api/shop/admin/orders', TOKEN);
    expect(unconfigured.status).toBe(503);
    process.env.SHOP_ADMIN_TOKEN = TOKEN;
    const wrong = await call(listOrders, '/api/shop/admin/orders', 'wrong-token');
    expect(wrong.status).toBe(401);
  });

  it('keeps the supplier-order record disabled until every check passes', async () => {
    const created = await createShopOrder({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '',
      address: { line1: '1 Example Street', suburb: 'Brisbane', state: 'QLD', postcode: '4000' },
      paymentRail: 'payid',
      consent: true,
      company: '',
      lines: [{ id: 'soft-1', qty: 1, priceIncGstCents: 1 }],
    });
    if (!created.ok || created.spam) throw new Error('expected an order');
    const cleared = await call(act, `/api/shop/admin/orders/${created.ref}`, TOKEN, 'POST', {
      action: 'funds_cleared',
      at: '2026-06-02',
      bankReference: 'BANK-REF-1',
    });
    expect(cleared.status).toBe(200);
    const early = await call(act, `/api/shop/admin/orders/${created.ref}`, TOKEN, 'POST', {
      action: 'supplier_order_placed',
      supplierOrderRef: 'PORTAL-1',
      eta: 'Next week, an estimate',
    });
    expect(early.status).toBe(409);
    expect((await getOrderStore().getByRef(created.ref))?.state).toBe('funds_cleared');

    expect((await call(act, `/api/shop/admin/orders/${created.ref}`, TOKEN, 'POST', { action: 'limit_balance', balanceCents: 1000 })).status).toBe(200);
    expect((await call(act, `/api/shop/admin/orders/${created.ref}`, TOKEN, 'POST', { action: 'cost', costExGstCents: 2000, rechecked: true })).status).toBe(200);
    expect((await call(act, `/api/shop/admin/orders/${created.ref}`, TOKEN, 'POST', { action: 'availability' })).status).toBe(200);

    const detail = await call(getOrder, `/api/shop/admin/orders/${created.ref}`, TOKEN);
    const payload = await detail.json() as { supplierOrderAllowed: boolean; checks: { supplierCostExGstCents: number } };
    expect(payload.supplierOrderAllowed).toBe(true);
    expect(payload.checks.supplierCostExGstCents).toBe(2000);

    const placed = await call(act, `/api/shop/admin/orders/${created.ref}`, TOKEN, 'POST', {
      action: 'supplier_order_placed',
      supplierOrderRef: 'PORTAL-1',
      eta: 'Next week, an estimate',
    });
    expect(placed.status).toBe(200);
    expect((await getOrderStore().getByRef(created.ref))?.state).toBe('supplier_order_placed');
  });

  it('blocks a card-paid hardware order until a release decision is recorded', async () => {
    const row: ShopOrder = {
      id: 'ord_card',
      ref: 'BP-ORD-2026-0100',
      state: 'paid_card_held',
      customerName: 'Ada Lovelace',
      customerEmail: 'ada@example.com',
      customerPhone: '',
      deliveryAddress: { suburb: 'Brisbane' },
      deliveryMode: 'drop_ship',
      paymentRail: 'stripe_card',
      totalIncGstCents: 11000,
      gstCents: 1000,
      amountDueCents: 11000,
      depositCents: null,
      createdAt: '2026-06-01T00:00:00.000Z',
      quoteValidUntil: '2026-06-08T00:00:00.000Z',
      linkTokenHash: 'hash',
      stripeSessionId: 'cs_fixture',
      stripePaymentIntentId: 'pi_fixture',
      stripeFeeCents: 42,
      notes: '',
      hardware: true,
      preOrder: false,
      individualHardware: false,
      delayNote: '',
      etaText: '',
      trackingCarrier: '',
      trackingNumber: '',
      availabilityAsOf: new Date().toISOString(),
    };
    await getOrderStore().insertOrder(row, [{
      id: 'line_card',
      orderId: row.id,
      itemType: 'product',
      itemId: 'soft-1',
      nameSnapshot: 'Example mailbox',
      qty: 1,
      unitIncGstCents: 11000,
    }]);
    const blocked = await call(act, `/api/shop/admin/orders/${row.ref}`, TOKEN, 'POST', {
      action: 'funds_cleared',
      at: '2026-06-02',
      bankReference: 'PAYOUT-1',
    });
    expect(blocked.status).toBe(409);
    expect((await getOrderStore().getByRef(row.ref))?.state).toBe('paid_card_held');
    await call(act, `/api/shop/admin/orders/${row.ref}`, TOKEN, 'POST', { action: 'card_release', decision: 'Manual exception after the payout.' });
    const cleared = await call(act, `/api/shop/admin/orders/${row.ref}`, TOKEN, 'POST', {
      action: 'funds_cleared',
      at: '2026-06-02',
      bankReference: 'PAYOUT-1',
    });
    expect(cleared.status).toBe(200);
    expect((await getOrderStore().getByRef(row.ref))?.state).toBe('funds_cleared');
  });

  it('exports one row per line with the expected columns and hides cost unless asked', async () => {
    const created = await createShopOrder({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '',
      address: { line1: '1 Example Street', suburb: 'Brisbane', state: 'QLD', postcode: '4000' },
      paymentRail: 'payid',
      consent: true,
      company: '',
      lines: [{ id: 'soft-1', qty: 2, priceIncGstCents: 1 }],
    });
    if (!created.ok || created.spam) throw new Error('expected an order');
    await call(act, `/api/shop/admin/orders/${created.ref}`, TOKEN, 'POST', {
      action: 'funds_cleared',
      at: '2026-06-02',
      bankReference: 'BANK-REF-1',
    });
    await call(act, `/api/shop/admin/orders/${created.ref}`, TOKEN, 'POST', { action: 'cost', costExGstCents: 2000, rechecked: true });
    const plain = await call(exportCsv, '/api/shop/admin/export.csv', TOKEN);
    const text = await plain.text();
    const header = text.split('\n')[0];
    expect(header).toBe('order_ref,date,customer,item,qty,ex_gst,gst,inc_gst,payment_rail,stripe_payment_intent_id,stripe_fee,funds_cleared_date,bank_reference,state');
    expect(text).toContain('220.00');
    expect(text).toContain('20.00');
    expect(text).toContain('200.00');
    expect(text).not.toContain('supplier_cost_ex_gst');
    const withCost = await call(exportCsv, '/api/shop/admin/export.csv?includeCost=1', TOKEN);
    const costText = await withCost.text();
    expect(costText.split('\n')[0]).toContain('supplier_cost_ex_gst');
    expect(costText).toContain('20.00');
  });
});
