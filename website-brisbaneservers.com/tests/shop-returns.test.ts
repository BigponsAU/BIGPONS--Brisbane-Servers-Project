import { beforeEach, describe, expect, it } from 'vitest';
import type { Product } from '../src/data/shop/types';
import { adminOrderDetail, runAdminAction } from '../src/lib/shop/admin-actions';
import { createShopOrder } from '../src/lib/shop/create-order';
import { buildStatusEmail } from '../src/lib/shop/order-mail';
import { getOrderStore, resetShopStoreForTests } from '../src/lib/shop/order-store';
import { usePriceCatalogForTests, type PriceCatalog } from '../src/lib/shop/pricing';
import { moveOrder } from '../src/lib/shop/states';
import { POST } from '../src/pages/_api/shop/returns';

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

function returns(body: unknown, ip = '203.0.113.120') {
  return POST({
    request: new Request('https://brisbaneservers.com/api/shop/returns', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  } as Parameters<typeof POST>[0]);
}

async function paidOrder() {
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
  const store = getOrderStore();
  const order = await store.getByRef(created.ref);
  if (!order) throw new Error('missing order');
  const now = new Date('2026-06-01T00:00:00.000Z');
  const moved = moveOrder({ order, to: 'payment_received', actor: 'admin', event: 'payment_recorded', now });
  await store.saveOrder(moved.order);
  await store.appendEvent(moved.audit);
  return created;
}

beforeEach(() => {
  resetShopStoreForTests();
  usePriceCatalogForTests(catalog());
  process.env.PUBLIC_SHOP_CHECKOUT_ENABLED = '1';
  process.env.PUBLIC_SHOP_ORDER_TRACKING_ENABLED = '1';
  process.env.PUBLIC_SHOP_ADMIN_ENABLED = '1';
  process.env.SHOP_ADMIN_TOKEN = 'shop-admin-test-token';
});

describe('returns and status mail', () => {
  it('refuses another customer, a change of mind, and a closed shop', async () => {
    const created = await paidOrder();
    const wrong = await returns({ ref: created.ref, email: 'other@example.com', reason: 'wrong_item', description: 'The box held a different item.' });
    const missing = await returns({ ref: 'BP-ORD-2026-9999', email: 'ada@example.com', reason: 'wrong_item', description: 'The box held a different item.' }, '203.0.113.121');
    expect(wrong.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await wrong.json()).toEqual(await missing.json());

    const mind = await returns({ ref: created.ref, token: created.token, reason: 'change_of_mind', description: 'I changed my mind about it.' }, '203.0.113.122');
    expect(mind.status).toBe(400);

    delete process.env.PUBLIC_SHOP_CHECKOUT_ENABLED;
    delete process.env.PUBLIC_SHOP_ORDER_TRACKING_ENABLED;
    const closed = await returns({ ref: created.ref, token: created.token, reason: 'wrong_item', description: 'The box held a different item.' }, '203.0.113.123');
    expect(closed.status).toBe(403);
  });

  it('records a return, limits repeats, and keeps the customer response free of internal fields', async () => {
    const created = await paidOrder();
    const body = { ref: created.ref, token: created.token, reason: 'faulty_or_damaged', description: 'The unit does not power on.' };
    const ok = await returns(body, '203.0.113.130');
    expect(ok.status).toBe(200);
    const payload = await ok.json() as { state: string };
    expect(payload.state).toBe('return_requested');
    expect(JSON.stringify(payload)).not.toMatch(/EXAMPLE-STOCK|supplierCost|stockCode|rmaNumber|stripeFee/i);

    const limited: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      limited.push((await returns(body, '203.0.113.131')).status);
    }
    expect(limited[5]).toBe(429);

    const detail = await adminOrderDetail(created.ref);
    expect(detail.order.state).toBe('return_requested');
    expect(detail.returns.length).toBeGreaterThan(0);
    const returnId = detail.returns[0]?.id ?? '';
    await expect(runAdminAction(created.ref, {
      action: 'return_update',
      returnId,
      rmaNumber: '',
      returnShipped: true,
      creditReceived: true,
      remedyDone: true,
      resolve: true,
    })).rejects.toMatchObject({ code: 'RETURN_INCOMPLETE' });

    const resolved = await runAdminAction(created.ref, {
      action: 'return_update',
      returnId,
      rmaNumber: 'RMA-1',
      returnShipped: true,
      creditReceived: true,
      remedyDone: true,
      resolve: true,
    });
    expect(resolved.state).toBe('return_resolved');
    const events = await getOrderStore().listEvents(detail.order.id);
    expect(events.some((event) => event.event === 'return_checklist')).toBe(true);
  });

  it('emails dispatch details without supplier cost', async () => {
    const created = await paidOrder();
    const store = getOrderStore();
    let order = await store.getByRef(created.ref);
    if (!order) throw new Error('missing order');
    const now = new Date('2026-06-02T00:00:00.000Z');
    for (const step of ['funds_cleared', 'supplier_order_placed', 'supplier_confirmed'] as const) {
      const moved = moveOrder({
        order,
        to: step,
        actor: 'admin',
        event: step,
        now,
        gatePassed: step === 'supplier_order_placed',
      });
      await store.saveOrder(moved.order);
      await store.appendEvent(moved.audit);
      order = moved.order;
    }
    order = { ...order, trackingCarrier: 'Example Carrier', trackingNumber: 'TRK1', etaText: 'next week' };
    await store.saveOrder(order);
    const result = await runAdminAction(created.ref, { action: 'dispatch' });
    expect(result.state).toBe('dispatched');
    const mail = buildStatusEmail({ ...order, state: 'dispatched' }, 'Dispatched');
    expect(mail.text).toContain('TRK1');
    expect(mail.text).toContain('Estimate: next week');
    expect(mail.text).not.toMatch(/EXAMPLE-STOCK|supplierCost|DealerEx/i);
    expect(mail.to).toBe('ada@example.com');
  });
});
