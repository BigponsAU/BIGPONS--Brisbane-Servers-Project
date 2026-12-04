import { beforeEach, describe, expect, it } from 'vitest';
import type { Bundle, Product } from '../src/data/shop/types';
import { createShopOrder } from '../src/lib/shop/create-order';
import { customerOrderView, loadCustomerOrder } from '../src/lib/shop/customer-view';
import { buildOrderReceivedEmail, buildPaymentClearedEmail, buildPaymentReceivedEmail } from '../src/lib/shop/order-mail';
import { getOrderStore, resetShopStoreForTests } from '../src/lib/shop/order-store';
import { usePriceCatalogForTests, type PriceCatalog } from '../src/lib/shop/pricing';

function catalog(preOrder = false): PriceCatalog {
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
    deliveryMode: preOrder ? 'pre_order' : 'drop_ship',
    supplier: { id: 'microsoft_direct', stockCode: 'EXAMPLE-STOCK-LIC' },
    freight: 'included_metro',
  };
  const bundle: Bundle = {
    id: 'bundle-1',
    slug: 'bundle-1',
    placeholder: false,
    name: 'Example software bundle',
    tagline: 'A fixed example.',
    audience: 'A small office.',
    includes: [{ productId: 'soft-1', qty: 1 }],
    services: [],
    notIncluded: [],
    deliveryMode: preOrder ? 'pre_order' : 'drop_ship',
    deliveryText: 'Delivery is included for Brisbane metro.',
    warrantyText: 'Terms on the quote.',
    depositPercent: preOrder ? 25 : undefined,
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

function body(id = 'soft-1', rail = 'payid') {
  return {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '',
    address: { line1: '1 Example Street', suburb: 'Brisbane', state: 'QLD', postcode: '4000' },
    paymentRail: rail,
    consent: true,
    company: '',
    lines: [{ id, qty: 1, priceIncGstCents: 1 }],
  };
}

beforeEach(() => {
  resetShopStoreForTests();
  usePriceCatalogForTests(null);
  process.env.PUBLIC_SHOP_CHECKOUT_ENABLED = '1';
  delete process.env.PUBLIC_SHOP_ORDER_TRACKING_ENABLED;
  delete process.env.PAYID_VALUE;
  delete process.env.PAYID_DISPLAY_NAME;
  delete process.env.PAYMENT_BSB;
  delete process.env.PAYMENT_ACCOUNT;
  delete process.env.SHOP_HARDWARE_CARD_MODE;
});

describe('customer order view', () => {
  it('rejects a missing flag, a guessed reference, and a guessed token', async () => {
    delete process.env.PUBLIC_SHOP_CHECKOUT_ENABLED;
    const closed = await loadCustomerOrder('BP-ORD-2026-0001', 'token');
    expect(closed.ok).toBe(false);
    if (!closed.ok) expect(closed.status).toBe(403);

    process.env.PUBLIC_SHOP_CHECKOUT_ENABLED = '1';
    usePriceCatalogForTests(catalog());
    const created = await createShopOrder(body());
    if (!created.ok || created.spam) throw new Error('expected an order');
    const guessedRef = await loadCustomerOrder('BP-ORD-2026-9999', created.token);
    const guessedToken = await loadCustomerOrder(created.ref, 'not-the-token');
    expect(guessedRef.ok).toBe(false);
    expect(guessedToken.ok).toBe(false);
    if (!guessedRef.ok) expect(guessedRef.status).toBe(404);
    if (!guessedToken.ok) expect(guessedToken.status).toBe(404);
  });

  it('hides cost, supplier, and internal notes, and shows PayID only from the environment', async () => {
    process.env.PAYID_VALUE = 'payid-test@example.com';
    process.env.PAYID_DISPLAY_NAME = 'BIGPONS';
    process.env.PAYMENT_BSB = 'test-bsb';
    process.env.PAYMENT_ACCOUNT = 'test-account';
    usePriceCatalogForTests(catalog());
    const created = await createShopOrder(body());
    if (!created.ok || created.spam) throw new Error('expected an order');
    const loaded = await loadCustomerOrder(created.ref, created.token);
    if (!loaded.ok) throw new Error(loaded.error);
    const order = await getOrderStore().getByRef(created.ref);
    if (!order) throw new Error('missing order');
    order.notes = 'SECRET-NOTE-9';
    order.stripeFeeCents = 424242;
    await getOrderStore().saveOrder(order);
    const checks = await getOrderStore().getChecks(order.id);
    checks.supplierCostExGstCents = 111;
    await getOrderStore().saveChecks(checks);
    const view = customerOrderView(order, await getOrderStore().listLines(order.id));
    const encoded = JSON.stringify(view);
    expect(encoded).not.toContain('SECRET-NOTE-9');
    expect(encoded).not.toContain('424242');
    expect(encoded).not.toContain('EXAMPLE-STOCK');
    expect(encoded).not.toMatch(/dealerex|supplierCost|stockCode|margin/i);
    expect(view.payid?.payid).toBe('payid-test@example.com');
    expect(view.payid?.bsb).toBe('test-bsb');
    expect(view.notTaxInvoice).toBe(true);
    expect(Object.keys(view)).not.toContain('notes');
    expect(Object.keys(view)).not.toContain('stripeFeeCents');

    const card = await createShopOrder(body('soft-1', 'stripe_card'));
    if (!card.ok || card.spam) throw new Error('expected a card order');
    const cardView = await loadCustomerOrder(card.ref, card.token);
    if (!cardView.ok) throw new Error(cardView.error);
    expect(cardView.view.payid).toBeNull();
  });

  it('includes the pre-order promise and keeps emails free of internal fields', async () => {
    usePriceCatalogForTests(catalog(true));
    const created = await createShopOrder(body('bundle-1', 'payid'));
    if (!created.ok || created.spam) throw new Error('expected a pre-order');
    expect(created.depositCents).toBe(10000);
    const loaded = await loadCustomerOrder(created.ref, created.token);
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded.view.preOrderNotice).toContain('PRE-ORDER');
    expect(loaded.view.amountDueCents).toBe(10000);
    expect(JSON.stringify(loaded.view)).not.toMatch(/\$\d/);

    const order = await getOrderStore().getByRef(created.ref);
    if (!order) throw new Error('missing order');
    order.notes = 'SECRET-NOTE-9';
    order.stripeFeeCents = 424242;
    const received = buildOrderReceivedEmail(order, created.token);
    const combined = `${received.customer.text}\n${received.notify.text}\n${buildPaymentReceivedEmail(order).text}\n${buildPaymentClearedEmail(order).text}`;
    expect(combined).toContain(order.ref);
    expect(combined).toContain('This is not a tax invoice.');
    expect(combined).toContain('inc GST');
    expect(combined).not.toContain('SECRET-NOTE-9');
    expect(combined).not.toContain('424242');
    expect(combined).not.toMatch(/fee line|surcharge/i);
  });
});
