import { createHmac } from 'crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Bundle, Product, ServiceAddOn } from '../src/data/shop/types';
import { createShopOrder } from '../src/lib/shop/create-order';
import { resetShopStoreForTests, getOrderStore } from '../src/lib/shop/order-store';
import type { ShopOrder } from '../src/lib/shop/order-types';
import { priceOrder, usePriceCatalogForTests, type PriceCatalog } from '../src/lib/shop/pricing';
import { handleStripeWebhook, startCardCheckout, useStripeFetchForTests } from '../src/lib/shop/stripe-shop';
import { POST as createOrderRoute } from '../src/pages/_api/shop/orders';

const SECRET = 'shop-test-webhook';
const KEY = 'shop-test-key';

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

function addon(): ServiceAddOn {
  return {
    id: 'setup-1',
    name: 'Example setup',
    scope: ['Connect the items named on the order.'],
    exclusions: [],
    assumptions: [],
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
    notIncluded: [],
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
      'bundle-1': { priceIncGstCents: 11000, approvedOn: '2026-01-01', validDays: 7 },
      'setup-1': { priceIncGstCents: 2200, approvedOn: '2026-01-01', validDays: 7 },
    },
    products: [product()],
    bundles: [bundle()],
    services: [addon()],
    ...overrides,
  };
}

function orderBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '0400000000',
    address: { line1: '1 Example Street', suburb: 'Brisbane', state: 'QLD', postcode: '4000' },
    paymentRail: 'stripe_card',
    consent: true,
    company: '',
    lines: [{ id: 'soft-1', qty: 1, priceIncGstCents: 1 }],
    ...overrides,
  };
}

function storedOrder(overrides: Partial<ShopOrder> = {}): ShopOrder {
  return {
    id: 'ord_webhook',
    ref: 'BP-ORD-2026-0099',
    state: 'awaiting_payment',
    customerName: 'Ada Lovelace',
    customerEmail: 'ada@example.com',
    customerPhone: '',
    deliveryAddress: { line1: '1 Example Street', suburb: 'Brisbane', state: 'QLD', postcode: '4000' },
    deliveryMode: 'drop_ship',
    paymentRail: 'stripe_card',
    totalIncGstCents: 11000,
    gstCents: 1000,
    amountDueCents: 11000,
    depositCents: null,
    createdAt: '2026-06-01T00:00:00.000Z',
    quoteValidUntil: '2026-06-08T00:00:00.000Z',
    linkTokenHash: 'hash',
    stripeSessionId: null,
    stripePaymentIntentId: null,
    stripeFeeCents: null,
    notes: 'keep this private',
    hardware: false,
    preOrder: false,
    individualHardware: false,
    delayNote: '',
    etaText: '',
    trackingCarrier: '',
    trackingNumber: '',
    availabilityAsOf: null,
    ...overrides,
  };
}

function signed(payload: unknown, secret = SECRET, seconds = 1_780_000_000) {
  const raw = JSON.stringify(payload);
  const digest = createHmac('sha256', secret).update(`${seconds}.${raw}`).digest('hex');
  return { raw, header: `t=${seconds},v1=${digest}`, now: new Date(seconds * 1000) };
}

function sessionEvent(type: string, overrides: Record<string, unknown> = {}) {
  return {
    id: `evt_${type}`,
    type,
    data: {
      object: {
        object: 'checkout.session',
        id: 'cs_fixture',
        client_reference_id: 'BP-ORD-2026-0099',
        payment_status: 'paid',
        payment_intent: 'pi_fixture',
        metadata: { orderRef: 'BP-ORD-2026-0099' },
        ...overrides,
      },
    },
  };
}

beforeEach(() => {
  resetShopStoreForTests();
  usePriceCatalogForTests(null);
  useStripeFetchForTests(null);
  process.env.PUBLIC_SHOP_CHECKOUT_ENABLED = '1';
  process.env.STRIPE_SHOP_SECRET_KEY = KEY;
  process.env.STRIPE_SHOP_WEBHOOK_SECRET = SECRET;
  delete process.env.SHOP_HARDWARE_CARD_MODE;
  delete process.env.SHOP_STRIPE_PAYTO_ENABLED;
});

describe('shop checkout flags and pricing', () => {
  it('refuses orders while checkout is off', async () => {
    delete process.env.PUBLIC_SHOP_CHECKOUT_ENABLED;
    usePriceCatalogForTests(catalog());
    const created = await createShopOrder(orderBody());
    expect(created.ok).toBe(false);
    if (!created.ok) expect(created.code).toBe('CHECKOUT_DISABLED');
    const response = await createOrderRoute({
      request: new Request('https://brisbaneservers.com/api/shop/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.50' },
        body: JSON.stringify(orderBody()),
      }),
    } as Parameters<typeof createOrderRoute>[0]);
    expect(response.status).toBe(403);
  });

  it('ignores a tampered client price and rejects hardware card payments in mode A', async () => {
    usePriceCatalogForTests(catalog());
    const created = await createShopOrder(orderBody());
    expect(created.ok).toBe(true);
    if (!created.ok || created.spam) return;
    expect(created.totalIncGstCents).toBe(11000);
    expect(created.gstCents).toBe(1000);
    expect(created.amountDueCents).toBe(11000);

    usePriceCatalogForTests(
      catalog({
        products: [product({ category: 'networking' })],
        bundles: [bundle({ includes: [{ productId: 'soft-1', qty: 1 }] })],
      }),
    );
    const hardwareCard = await createShopOrder(orderBody({ lines: [{ id: 'bundle-1', qty: 1, priceIncGstCents: 1 }] }));
    expect(hardwareCard.ok).toBe(false);
    if (!hardwareCard.ok) expect(hardwareCard.code).toBe('HARDWARE_PAYID_ONLY');

    const loose = await createShopOrder(
      orderBody({ paymentRail: 'payid', lines: [{ id: 'soft-1', qty: 1 }] }),
    );
    expect(loose.ok).toBe(false);
    if (!loose.ok) expect(loose.code).toBe('HARDWARE_QUOTE_ONLY');

    process.env.SHOP_HARDWARE_CARD_MODE = 'B';
    const allowed = await createShopOrder(orderBody({ lines: [{ id: 'bundle-1', qty: 1, priceIncGstCents: 5 }] }));
    expect(allowed.ok).toBe(true);
    if (allowed.ok && !allowed.spam) expect(allowed.totalIncGstCents).toBe(11000);
  });
});

describe('hosted checkout session', () => {
  it('sends one GST-inclusive total and no fee line', async () => {
    usePriceCatalogForTests(catalog());
    const created = await createShopOrder(orderBody());
    if (!created.ok || created.spam) throw new Error('expected an order');
    let sent = '';
    let auth = '';
    useStripeFetchForTests(async (url, init) => {
      expect(String(url)).toBe('https://api.stripe.com/v1/checkout/sessions');
      sent = String(init?.body ?? '');
      auth = new Headers(init?.headers).get('authorization') ?? '';
      return new Response(JSON.stringify({ id: 'cs_fixture', url: 'https://checkout.stripe.com/c/pay/fixture' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const started = await startCardCheckout(created.ref, created.token, new Date('2026-06-01T00:00:00.000Z'));
    expect(started.ok).toBe(true);
    expect(auth).toBe(`Bearer ${KEY}`);
    const params = new URLSearchParams(sent);
    expect(params.get('line_items[0][price_data][unit_amount]')).toBe('11000');
    expect(params.get('currency')).toBe('aud');
    expect(params.get('payment_method_types[0]')).toBe('card');
    expect(params.get('payment_intent_data[statement_descriptor]')).toBe('BIGPONS');
    expect([...params.keys()].some((key) => key.toLowerCase().includes('fee'))).toBe(false);
    const direct = priceOrder([{ id: 'soft-1', qty: 1, priceIncGstCents: 1 }], catalog());
    expect(direct.ok).toBe(true);
  });
});

describe('stripe webhook', () => {
  async function seed(overrides: Partial<ShopOrder> = {}) {
    const store = getOrderStore();
    const row = storedOrder(overrides);
    await store.insertOrder(row, []);
    return row;
  }

  it('rejects a bad signature and ignores a duplicate event', async () => {
    await seed();
    const body = sessionEvent('checkout.session.completed');
    const good = signed(body);
    const bad = await handleStripeWebhook(good.raw, 't=1780000000,v1=deadbeef', good.now);
    expect(bad.status).toBe(400);
    expect((await getOrderStore().getByRef('BP-ORD-2026-0099'))?.state).toBe('awaiting_payment');

    const first = await handleStripeWebhook(good.raw, good.header, good.now);
    const second = await handleStripeWebhook(good.raw, good.header, good.now);
    expect(first.status).toBe(200);
    expect(second.body.duplicate).toBe(true);
    expect((await getOrderStore().getByRef('BP-ORD-2026-0099'))?.state).toBe('payment_received');
    const events = await getOrderStore().listEvents('ord_webhook');
    expect(events.filter((event) => event.event === 'payment_recorded')).toHaveLength(1);
  });

  it('keeps failed and expired sessions unpaid', async () => {
    await seed();
    const failed = signed(sessionEvent('checkout.session.async_payment_failed', { payment_status: 'unpaid' }));
    await handleStripeWebhook(failed.raw, failed.header, failed.now);
    expect((await getOrderStore().getByRef('BP-ORD-2026-0099'))?.state).toBe('awaiting_payment');

    const expiredEvent = sessionEvent('checkout.session.expired');
    expiredEvent.id = 'evt_expired';
    const expiredSigned = signed(expiredEvent);
    await handleStripeWebhook(expiredSigned.raw, expiredSigned.header, expiredSigned.now);
    const order = await getOrderStore().getByRef('BP-ORD-2026-0099');
    expect(order?.state).toBe('awaiting_payment');
    const events = await getOrderStore().listEvents('ord_webhook');
    expect(events.some((event) => event.event === 'payment_failed')).toBe(true);
    expect(events.some((event) => event.event === 'session_expired')).toBe(true);
  });

  it('stops a hardware card payment at paid_card_held', async () => {
    await seed({ hardware: true, paymentRail: 'stripe_card' });
    const signedEvent = signed(sessionEvent('checkout.session.completed', { payment_intent: 'pi_hardware' }));
    await handleStripeWebhook(signedEvent.raw, signedEvent.header, signedEvent.now);
    const order = await getOrderStore().getByRef('BP-ORD-2026-0099');
    expect(order?.state).toBe('paid_card_held');
    expect(order?.state).not.toBe('funds_cleared');
    expect(order?.state).not.toBe('supplier_order_placed');
  });

  it('records a refund and a dispute without clearing funds', async () => {
    await seed({ stripePaymentIntentId: 'pi_fixture', state: 'payment_received' });
    const refund = signed({
      id: 'evt_refund',
      type: 'charge.refunded',
      data: { object: { payment_intent: 'pi_fixture', balance_transaction: { fee: 42 } } },
    });
    await handleStripeWebhook(refund.raw, refund.header, refund.now);
    expect((await getOrderStore().getByRef('BP-ORD-2026-0099'))?.state).toBe('refunded');

    resetShopStoreForTests();
    await seed({ id: 'ord_dispute', stripePaymentIntentId: 'pi_dispute', state: 'payment_received' });
    const opened = signed({
      id: 'evt_dispute',
      type: 'charge.dispute.created',
      data: { object: { payment_intent: 'pi_dispute', status: 'needs_response' } },
    });
    await handleStripeWebhook(opened.raw, opened.header, opened.now);
    expect((await getOrderStore().getByRef('BP-ORD-2026-0099'))?.state).toBe('dispute_open');
    const closed = signed({
      id: 'evt_dispute_closed',
      type: 'charge.dispute.closed',
      data: { object: { payment_intent: 'pi_dispute', status: 'lost' } },
    });
    await handleStripeWebhook(closed.raw, closed.header, closed.now);
    const order = await getOrderStore().getByRef('BP-ORD-2026-0099');
    expect(order?.state).toBe('refund_pending');
    expect(order?.state).not.toBe('funds_cleared');
  });
});
