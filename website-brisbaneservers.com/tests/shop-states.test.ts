import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { SHOP_SCHEMA_SQL } from '../src/lib/db/shop-pg';
import { emptyChecks, ORDER_STATES, type ShopOrder } from '../src/lib/shop/order-types';
import { OrderTransitionError, assertTransition, canTransition, moveOrder } from '../src/lib/shop/states';
import { getOrderStore, resetShopStoreForTests } from '../src/lib/shop/order-store';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function order(overrides: Partial<ShopOrder> = {}): ShopOrder {
  return {
    id: 'ord_test',
    ref: 'BP-ORD-2026-0001',
    state: 'funds_cleared',
    customerName: 'Ada Lovelace',
    customerEmail: 'ada@example.com',
    customerPhone: '',
    deliveryAddress: { suburb: 'Brisbane', postcode: '4000' },
    deliveryMode: 'drop_ship',
    paymentRail: 'stripe_card',
    totalIncGstCents: 11000,
    gstCents: 1000,
    amountDueCents: 11000,
    depositCents: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    quoteValidUntil: '2026-01-08T00:00:00.000Z',
    linkTokenHash: 'hash',
    stripeSessionId: 'cs_test_fixture',
    stripePaymentIntentId: 'pi_test_fixture',
    stripeFeeCents: null,
    notes: 'internal note',
    hardware: true,
    preOrder: false,
    individualHardware: false,
    delayNote: '',
    etaText: '',
    trackingCarrier: '',
    trackingNumber: '',
    availabilityAsOf: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('order states', () => {
  it('allows only the listed transitions', () => {
    for (const from of ORDER_STATES) {
      for (const to of ORDER_STATES) {
        if (from === to) continue;
        if (canTransition(from, to)) {
          expect(() => assertTransition(from, to)).not.toThrow();
        } else {
          expect(() => assertTransition(from, to)).toThrow(OrderTransitionError);
        }
      }
    }
  });

  it('refuses to record a supplier order unless an admin has an open gate', () => {
    expect(() =>
      moveOrder({
        order: order({ state: 'paid_card_held' }),
        to: 'supplier_order_placed',
        actor: 'admin',
        event: 'supplier_order_placed',
        now: new Date('2026-01-02T00:00:00.000Z'),
        gatePassed: true,
      }),
    ).toThrow(OrderTransitionError);

    expect(() =>
      moveOrder({
        order: order({ state: 'funds_cleared' }),
        to: 'supplier_order_placed',
        actor: 'stripe',
        event: 'supplier_order_placed',
        now: new Date('2026-01-02T00:00:00.000Z'),
        gatePassed: true,
      }),
    ).toThrow(OrderTransitionError);

    expect(() =>
      moveOrder({
        order: order({ state: 'funds_cleared' }),
        to: 'supplier_order_placed',
        actor: 'admin',
        event: 'supplier_order_placed',
        now: new Date('2026-01-02T00:00:00.000Z'),
        gatePassed: false,
      }),
    ).toThrow(OrderTransitionError);

    const moved = moveOrder({
      order: order({ state: 'funds_cleared', paymentRail: 'payid' }),
      to: 'supplier_order_placed',
      actor: 'admin',
      event: 'supplier_order_placed',
      now: new Date('2026-01-02T00:00:00.000Z'),
      gatePassed: true,
    });
    expect(moved.order.state).toBe('supplier_order_placed');
    expect(moved.audit.event).toBe('supplier_order_placed');
    expect(moved.audit.detail.from).toBe('funds_cleared');
  });

  it('refuses to mark card funds cleared without a release decision', () => {
    expect(() =>
      moveOrder({
        order: order({ state: 'paid_card_held' }),
        to: 'funds_cleared',
        actor: 'admin',
        event: 'funds_cleared',
        now: new Date('2026-01-02T00:00:00.000Z'),
      }),
    ).toThrow(OrderTransitionError);

    const moved = moveOrder({
      order: order({ state: 'paid_card_held' }),
      to: 'funds_cleared',
      actor: 'admin',
      event: 'funds_cleared',
      now: new Date('2026-01-02T00:00:00.000Z'),
      cardReleaseDecision: 'Customer asked, payout is in the account, exception recorded.',
    });
    expect(moved.order.state).toBe('funds_cleared');
  });
});

describe('shop schema and memory store', () => {
  it('creates the shop tables without altering auth tables', () => {
    expect(SHOP_SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS shop_orders');
    expect(SHOP_SCHEMA_SQL).toContain('shop_order_lines');
    expect(SHOP_SCHEMA_SQL).toContain('shop_order_events');
    expect(SHOP_SCHEMA_SQL).toContain('shop_stripe_events');
    expect(SHOP_SCHEMA_SQL).toContain('shop_supplier_checks');
    expect(SHOP_SCHEMA_SQL).not.toMatch(/ALTER TABLE users/i);
    expect(SHOP_SCHEMA_SQL).not.toMatch(/dealerex/i);
  });

  it('does not call an outside ordering API from the order model', () => {
    const files = [
      'src/lib/shop/cash-gate.ts',
      'src/lib/shop/states.ts',
      'src/lib/shop/pricing.ts',
      'src/lib/shop/order-store.ts',
      'src/lib/db/shop-pg.ts',
    ];
    const source = files.map((file) => readFileSync(join(root, file), 'utf8')).join('\n');
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toContain('placeSupplierOrder');
  });

  it('keeps an append-only event log and a yearly reference sequence', async () => {
    resetShopStoreForTests();
    const store = getOrderStore();
    const now = new Date('2026-06-01T00:00:00.000Z');
    const ref = await store.nextRef(now);
    expect(ref).toBe('BP-ORD-2026-0001');
    expect(await store.nextRef(now)).toBe('BP-ORD-2026-0002');
    const row = order({ ref, state: 'awaiting_payment', paymentRail: 'payid' });
    await store.insertOrder(row, [
      {
        id: 'line_1',
        orderId: row.id,
        itemType: 'product',
        itemId: 'soft-1',
        nameSnapshot: 'Example mailbox',
        qty: 1,
        unitIncGstCents: 11000,
      },
    ]);
    await store.appendEvent({
      id: 'evt_1',
      orderId: row.id,
      at: now.toISOString(),
      actor: 'system',
      event: 'order_created',
      detail: { to: 'awaiting_payment' },
    });
    expect(await store.listEvents(row.id)).toHaveLength(1);
    expect(await store.recordStripeEvent('evt_stripe_1', 'checkout.session.completed', now.toISOString())).toBe(true);
    expect(await store.recordStripeEvent('evt_stripe_1', 'checkout.session.completed', now.toISOString())).toBe(false);
    expect(emptyChecks(row.id).supplierCostExGstCents).toBeNull();
  });
});
