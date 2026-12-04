import { describe, expect, it } from 'vitest';
import {
  availabilityText,
  evaluateSupplierOrderGate,
  gateAllowsSupplierOrder,
  type GateEnv,
  type GateInput,
} from '../src/lib/shop/cash-gate';
import { emptyChecks, type SupplierChecks } from '../src/lib/shop/order-types';

const now = new Date('2026-06-15T00:00:00.000Z');

function env(overrides: Partial<GateEnv> = {}): GateEnv {
  return {
    limitGateCents: 500000,
    minGrossProfitCents: 7500,
    hardwareCardMode: 'A',
    cardHoldDays: null,
    ...overrides,
  };
}

function checks(overrides: Partial<SupplierChecks> = {}): SupplierChecks {
  return {
    ...emptyChecks('ord_test'),
    fundsClearedAt: '2026-06-14T00:00:00.000Z',
    fundsClearedBy: 'admin',
    bankReference: 'BANK-REF-1',
    limitGateBalanceCents: 1000,
    supplierCostExGstCents: 2000,
    costRechecked: true,
    ...overrides,
  };
}

function input(overrides: Partial<GateInput> = {}, checkOverrides: Partial<SupplierChecks> = {}): GateInput {
  return {
    order: {
      paymentRail: 'payid',
      hardware: true,
      preOrder: false,
      totalIncGstCents: 11000,
      gstCents: 1000,
      state: 'funds_cleared',
      availabilityAsOf: '2026-06-14T12:00:00.000Z',
    },
    checks: checks(checkOverrides),
    env: env(),
    now,
    ...overrides,
  };
}

describe('supplier order gate', () => {
  it('passes a PayID order only when every check is green', () => {
    const result = evaluateSupplierOrderGate(input());
    expect(gateAllowsSupplierOrder(result)).toBe(true);
    expect(result.map((check) => check.id)).toEqual([
      'funds_cleared',
      'card_release',
      'limit_gate',
      'gross_profit',
      'cost_rechecked',
      'availability',
      'pre_order',
    ]);
  });

  it('fails PayID funds when the admin has not recorded a date and reference', () => {
    const result = evaluateSupplierOrderGate(input({}, { bankReference: null }));
    expect(result.find((check) => check.id === 'funds_cleared')?.pass).toBe(false);
    expect(gateAllowsSupplierOrder(result)).toBe(false);
  });

  it('does not let a card payment pass without a recorded release decision', () => {
    const blocked = evaluateSupplierOrderGate(
      input({
        order: {
          paymentRail: 'stripe_card',
          hardware: true,
          preOrder: false,
          totalIncGstCents: 11000,
          gstCents: 1000,
          state: 'paid_card_held',
          availabilityAsOf: '2026-06-14T12:00:00.000Z',
        },
      }),
    );
    expect(blocked.find((check) => check.id === 'card_release')?.pass).toBe(false);
    expect(gateAllowsSupplierOrder(blocked)).toBe(false);

    const released = evaluateSupplierOrderGate(
      input(
        {
          order: {
            paymentRail: 'stripe_card',
            hardware: true,
            preOrder: false,
            totalIncGstCents: 11000,
            gstCents: 1000,
            state: 'funds_cleared',
            availabilityAsOf: '2026-06-14T12:00:00.000Z',
          },
        },
        { cardReleaseDecision: 'Manual exception after the payout arrived.', cardReleaseAt: '2026-06-01T00:00:00.000Z' },
      ),
    );
    expect(released.find((check) => check.id === 'card_release')?.pass).toBe(true);
  });

  it('holds hardware card orders in mode B until the hold finishes', () => {
    const held = evaluateSupplierOrderGate(
      input(
        {
          order: {
            paymentRail: 'stripe_card',
            hardware: true,
            preOrder: false,
            totalIncGstCents: 11000,
            gstCents: 1000,
            state: 'funds_cleared',
            availabilityAsOf: now.toISOString(),
          },
          env: env({ hardwareCardMode: 'B', cardHoldDays: 10 }),
        },
        { cardReleaseDecision: 'Released.', cardReleaseAt: '2026-06-14T00:00:00.000Z' },
      ),
    );
    expect(held.find((check) => check.id === 'card_release')?.pass).toBe(false);

    const done = evaluateSupplierOrderGate(
      input(
        {
          order: {
            paymentRail: 'stripe_card',
            hardware: true,
            preOrder: false,
            totalIncGstCents: 11000,
            gstCents: 1000,
            state: 'funds_cleared',
            availabilityAsOf: now.toISOString(),
          },
          env: env({ hardwareCardMode: 'B', cardHoldDays: 10 }),
        },
        { cardReleaseDecision: 'Released.', cardReleaseAt: '2026-06-01T00:00:00.000Z' },
      ),
    );
    expect(done.find((check) => check.id === 'card_release')?.pass).toBe(true);
  });

  it('turns the limit red above the environment figure', () => {
    const over = evaluateSupplierOrderGate(input({}, { limitGateBalanceCents: 490000 }));
    expect(over.find((check) => check.id === 'limit_gate')?.pass).toBe(false);
    const unset = evaluateSupplierOrderGate(input({ env: env({ limitGateCents: null }) }));
    expect(unset.find((check) => check.id === 'limit_gate')?.pass).toBe(false);
  });

  it('turns gross profit red below the floor and when the cost tick is missing', () => {
    const thin = evaluateSupplierOrderGate(input({}, { supplierCostExGstCents: 3000 }));
    expect(thin.find((check) => check.id === 'gross_profit')?.pass).toBe(false);
    const missing = evaluateSupplierOrderGate(input({}, { supplierCostExGstCents: null }));
    expect(missing.find((check) => check.id === 'gross_profit')?.pass).toBe(false);
    const staleCost = evaluateSupplierOrderGate(input({}, { costRechecked: false }));
    expect(staleCost.find((check) => check.id === 'cost_rechecked')?.pass).toBe(false);
  });

  it('switches stale availability text and blocks the gate', () => {
    const stale = evaluateSupplierOrderGate(
      input({
        order: {
          paymentRail: 'payid',
          hardware: false,
          preOrder: false,
          totalIncGstCents: 11000,
          gstCents: 1000,
          state: 'funds_cleared',
          availabilityAsOf: '2026-06-13T00:00:00.000Z',
        },
      }),
    );
    expect(stale.find((check) => check.id === 'availability')?.pass).toBe(false);
    expect(availabilityText('2026-06-13T00:00:00.000Z', false, now)).toBe('Availability confirmed on your quote');
    expect(availabilityText('2026-06-14T12:00:00.000Z', false, now)).toContain('In stock as at');
  });

  it('requires allocation and a cleared balance for a pre-order', () => {
    const base = {
      paymentRail: 'payid' as const,
      hardware: true,
      preOrder: true,
      totalIncGstCents: 11000,
      gstCents: 1000,
      state: 'funds_cleared' as const,
      availabilityAsOf: null,
    };
    const open = evaluateSupplierOrderGate(input({ order: base }));
    expect(open.find((check) => check.id === 'pre_order')?.pass).toBe(false);
    expect(open.find((check) => check.id === 'availability')?.pass).toBe(true);
    const ready = evaluateSupplierOrderGate(
      input({ order: base }, { allocationConfirmed: true, balanceCleared: true }),
    );
    expect(ready.find((check) => check.id === 'pre_order')?.pass).toBe(true);
    expect(gateAllowsSupplierOrder(ready)).toBe(true);
  });
});
