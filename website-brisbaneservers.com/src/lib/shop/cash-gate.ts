import type { OrderState, PaymentRail, SupplierChecks } from './order-types';
import { exGstCents } from './money';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MIN_GROSS_PROFIT_CENTS = 7500;

export interface GateOrder {
  paymentRail: PaymentRail;
  hardware: boolean;
  preOrder: boolean;
  totalIncGstCents: number;
  gstCents: number;
  state: OrderState;
  availabilityAsOf: string | null;
}

export interface GateEnv {
  limitGateCents: number | null;
  minGrossProfitCents: number;
  hardwareCardMode: 'A' | 'B' | 'C';
  cardHoldDays: number | null;
}

export interface GateCheck {
  id:
    | 'funds_cleared'
    | 'card_release'
    | 'limit_gate'
    | 'gross_profit'
    | 'cost_rechecked'
    | 'availability'
    | 'pre_order';
  pass: boolean;
  reason: string;
}

export interface GateInput {
  order: GateOrder;
  checks: SupplierChecks;
  env: GateEnv;
  now: Date;
}

export function defaultMinGrossProfitCents(): number {
  return DEFAULT_MIN_GROSS_PROFIT_CENTS;
}

function fundsCleared(checks: SupplierChecks): boolean {
  return Boolean(checks.fundsClearedAt && checks.fundsClearedBy && checks.bankReference?.trim());
}

function cardHoldElapsed(checks: SupplierChecks, env: GateEnv, now: Date): { pass: boolean; reason: string } {
  if (env.cardHoldDays === null) {
    return { pass: false, reason: 'The hold period is not set.' };
  }
  if (!checks.cardReleaseAt) {
    return { pass: false, reason: 'The card release has no date, so the hold has not started.' };
  }
  const release = Date.parse(checks.cardReleaseAt);
  if (!Number.isFinite(release)) {
    return { pass: false, reason: 'The card release date is not valid.' };
  }
  const due = release + env.cardHoldDays * DAY_MS;
  if (now.getTime() < due) {
    return { pass: false, reason: 'The hold period after the card release has not finished.' };
  }
  return { pass: true, reason: 'The hold period after the card release has finished.' };
}

/**
 * Checklist only. Nothing in this module places a supplier order or calls
 * an outside ordering API. A Stripe success value is not an input.
 */
export function evaluateSupplierOrderGate(input: GateInput): GateCheck[] {
  const { order, checks, env, now } = input;
  const cardRail = order.paymentRail === 'stripe_card' || order.paymentRail === 'stripe_payto';
  const checksOut: GateCheck[] = [];

  if (order.paymentRail === 'payid') {
    checksOut.push({
      id: 'funds_cleared',
      pass: fundsCleared(checks),
      reason: fundsCleared(checks)
        ? 'An admin recorded the date and the bank reference.'
        : 'PayID needs an admin to record the cleared date and the bank reference. A payment notice on its own does not pass.',
    });
  } else {
    checksOut.push({
      id: 'funds_cleared',
      pass: fundsCleared(checks),
      reason: fundsCleared(checks)
        ? 'An admin recorded that the payout is in the account, with a date and a reference.'
        : 'A card or PayTo confirmation on its own is not cleared funds. An admin must record the date and the bank reference.',
    });
  }

  if (!cardRail) {
    checksOut.push({
      id: 'card_release',
      pass: true,
      reason: 'PayID does not use a card release.',
    });
  } else if (!checks.cardReleaseDecision?.trim()) {
    checksOut.push({
      id: 'card_release',
      pass: false,
      reason: 'A card or PayTo payment on its own does not pass. Record a card-release decision first.',
    });
  } else if (order.hardware && env.hardwareCardMode === 'B') {
    const hold = cardHoldElapsed(checks, env, now);
    checksOut.push({
      id: 'card_release',
      pass: hold.pass,
      reason: hold.pass
        ? `Card release is recorded. ${hold.reason}`
        : hold.reason,
    });
  } else {
    checksOut.push({
      id: 'card_release',
      pass: true,
      reason: 'A card-release decision is recorded.',
    });
  }

  if (env.limitGateCents === null) {
    checksOut.push({
      id: 'limit_gate',
      pass: false,
      reason: 'The supplier limit is not set.',
    });
  } else if (checks.limitGateBalanceCents === null) {
    checksOut.push({
      id: 'limit_gate',
      pass: false,
      reason: 'Enter the current unpaid supplier balance.',
    });
  } else {
    const next = checks.limitGateBalanceCents + order.totalIncGstCents;
    const pass = next <= env.limitGateCents;
    checksOut.push({
      id: 'limit_gate',
      pass,
      reason: pass
        ? 'The unpaid supplier balance plus this order is within the limit.'
        : 'The unpaid supplier balance plus this order is over the limit.',
    });
  }

  if (checks.supplierCostExGstCents === null) {
    checksOut.push({
      id: 'gross_profit',
      pass: false,
      reason: 'Enter the cost ex GST.',
    });
  } else {
    const profit = exGstCents(order.totalIncGstCents, order.gstCents) - checks.supplierCostExGstCents;
    const pass = profit >= env.minGrossProfitCents;
    checksOut.push({
      id: 'gross_profit',
      pass,
      reason: pass
        ? 'Gross profit is at or above the floor.'
        : 'Gross profit is below the floor.',
    });
  }

  checksOut.push({
    id: 'cost_rechecked',
    pass: checks.costRechecked === true,
    reason: checks.costRechecked
      ? 'Cost was re-checked on the supplier portal today.'
      : 'Tick cost re-checked on the supplier portal today.',
  });

  if (order.preOrder) {
    checksOut.push({
      id: 'availability',
      pass: true,
      reason: 'This is a pre-order. The dispatch date is an estimate.',
    });
  } else if (freshAvailability(order.availabilityAsOf, now)) {
    checksOut.push({
      id: 'availability',
      pass: true,
      reason: 'Availability was confirmed within the last 24 hours.',
    });
  } else {
    checksOut.push({
      id: 'availability',
      pass: false,
      reason: 'Availability is older than 24 hours. Confirm it before continuing.',
    });
  }

  if (!order.preOrder) {
    checksOut.push({
      id: 'pre_order',
      pass: true,
      reason: 'Not a pre-order.',
    });
  } else if (checks.allocationConfirmed && checks.balanceCleared) {
    checksOut.push({
      id: 'pre_order',
      pass: true,
      reason: 'Allocation is confirmed and the balance is cleared.',
    });
  } else {
    checksOut.push({
      id: 'pre_order',
      pass: false,
      reason: 'A pre-order needs allocation confirmed and the balance cleared.',
    });
  }

  return checksOut;
}

export function gateAllowsSupplierOrder(checks: GateCheck[]): boolean {
  return checks.length > 0 && checks.every((check) => check.pass);
}

export function freshAvailability(asOf: string | null, now: Date): boolean {
  if (!asOf) return false;
  const parsed = Date.parse(asOf);
  if (!Number.isFinite(parsed)) return false;
  const age = now.getTime() - parsed;
  return age >= 0 && age <= DAY_MS;
}

export function availabilityText(asOf: string | null, preOrder: boolean, now: Date): string {
  if (preOrder) {
    return 'This is a pre-order. Dispatch is an estimate, not a promise.';
  }
  if (!freshAvailability(asOf, now)) {
    return 'Availability confirmed on your quote';
  }
  return `In stock as at ${asOf?.slice(0, 16)} UTC.`;
}

export function daysUntilNextTenth(now: Date): number {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  const target = day <= 10
    ? Date.UTC(year, month, 10)
    : Date.UTC(year, month + 1, 10);
  return Math.max(0, Math.round((target - Date.UTC(year, month, day)) / DAY_MS));
}
