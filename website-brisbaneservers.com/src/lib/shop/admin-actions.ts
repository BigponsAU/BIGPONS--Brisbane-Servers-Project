import { randomBytes } from 'crypto';
import {
  daysUntilNextTenth,
  evaluateSupplierOrderGate,
  gateAllowsSupplierOrder,
  type GateCheck,
} from './cash-gate';
import { trySend, sendPaymentCleared, sendStatusUpdate } from './order-mail';
import { getOrderStore } from './order-store';
import type { OrderEvent, OrderLine, ShopOrder, ShopReturn, SupplierChecks } from './order-types';
import { shopGateEnv } from './shop-env';
import { moveOrder, OrderTransitionError } from './states';

export class AdminActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AdminActionError';
    this.status = status;
    this.code = code;
  }
}

async function audit(order: ShopOrder, now: Date, event: string, detail: Record<string, unknown>): Promise<void> {
  const row: OrderEvent = {
    id: `evt_${randomBytes(8).toString('hex')}`,
    orderId: order.id,
    at: now.toISOString(),
    actor: 'admin',
    event,
    detail,
  };
  await getOrderStore().appendEvent(row);
}

async function saveMove(
  order: ShopOrder,
  to: ShopOrder['state'],
  event: string,
  now: Date,
  options: { gatePassed?: boolean; cardReleaseDecision?: string | null; detail?: Record<string, unknown> } = {},
): Promise<ShopOrder> {
  try {
    const moved = moveOrder({
      order,
      to,
      actor: 'admin',
      event,
      now,
      detail: options.detail,
      gatePassed: options.gatePassed,
      cardReleaseDecision: options.cardReleaseDecision,
    });
    await getOrderStore().saveOrder(moved.order);
    await getOrderStore().appendEvent(moved.audit);
    return moved.order;
  } catch (error) {
    if (error instanceof OrderTransitionError) {
      throw new AdminActionError(409, error.reason, error.message);
    }
    throw error;
  }
}

function requireText(value: unknown, code: string, message: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new AdminActionError(400, code, message);
  return value.trim();
}

function requireCents(value: unknown, code: string, message: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) throw new AdminActionError(400, code, message);
  return parsed;
}

export async function listAdminOrders(now = new Date()) {
  const store = getOrderStore();
  await store.ensure();
  const orders = await store.listOrders();
  const rows = [];
  for (const order of orders) {
    const checks = await store.getChecks(order.id);
    const ageMs = now.getTime() - Date.parse(order.createdAt);
    const approaching = Boolean(checks.supplierInvoiceDue)
      && !['closed', 'cancelled', 'refunded'].includes(order.state)
      && daysUntilNextTenth(now) <= 10;
    rows.push({
      ref: order.ref,
      state: order.state,
      paymentRail: order.paymentRail,
      totalIncGstCents: order.totalIncGstCents,
      createdAt: order.createdAt,
      ageDays: Number.isFinite(ageMs) ? Math.max(0, Math.floor(ageMs / 86_400_000)) : 0,
      cardHeld: order.state === 'paid_card_held',
      dispute: order.state === 'dispute_open',
      supplierPaymentApproaching: approaching,
      daysToSupplierPaymentDay: checks.supplierInvoiceDue ? daysUntilNextTenth(now) : null,
    });
  }
  return rows;
}

export async function adminOrderDetail(ref: string, now = new Date()) {
  const store = getOrderStore();
  await store.ensure();
  const order = await store.getByRef(ref);
  if (!order) throw new AdminActionError(404, 'ORDER_NOT_FOUND', 'We could not find that order.');
  const lines = await store.listLines(order.id);
  const checks = await store.getChecks(order.id);
  const gate = gateFor(order, checks, now);
  return {
    order,
    lines,
    checks,
    gate,
    events: await store.listEvents(order.id),
    returns: await store.listReturns(order.id),
    supplierOrderAllowed: order.state === 'funds_cleared' && gateAllowsSupplierOrder(gate),
  };
}

function gateFor(order: ShopOrder, checks: SupplierChecks, now: Date): GateCheck[] {
  return evaluateSupplierOrderGate({
    order: {
      paymentRail: order.paymentRail,
      hardware: order.hardware,
      preOrder: order.preOrder,
      totalIncGstCents: order.totalIncGstCents,
      gstCents: order.gstCents,
      state: order.state,
      availabilityAsOf: order.availabilityAsOf,
    },
    checks,
    env: shopGateEnv(),
    now,
  });
}

export async function runAdminAction(ref: string, body: unknown, now = new Date()): Promise<{ state: ShopOrder['state']; supplierOrderAllowed: boolean; gate: GateCheck[] }> {
  const store = getOrderStore();
  await store.ensure();
  let order = await store.getByRef(ref);
  if (!order) throw new AdminActionError(404, 'ORDER_NOT_FOUND', 'We could not find that order.');
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const action = typeof record.action === 'string' ? record.action : '';
  let checks = await store.getChecks(order.id);

  if (action === 'funds_cleared') {
    const at = requireText(record.at, 'FUNDS_REQUIRED', 'Enter the date the funds cleared.');
    const bankReference = requireText(record.bankReference, 'FUNDS_REQUIRED', 'Enter the bank reference.');
    if (!Number.isFinite(Date.parse(at))) throw new AdminActionError(400, 'FUNDS_REQUIRED', 'Enter a valid date.');
    checks = {
      ...checks,
      fundsClearedAt: new Date(at).toISOString(),
      fundsClearedBy: 'admin',
      bankReference,
    };
    await store.saveChecks(checks);
    await audit(order, now, 'funds_recorded', { at: checks.fundsClearedAt, bankReference });
    order = await advanceFunds(order, checks, now);
  } else if (action === 'card_release') {
    const decision = requireText(record.decision, 'CARD_RELEASE_REQUIRED', 'Type the card-release reason.');
    checks = { ...checks, cardReleaseDecision: decision, cardReleaseAt: now.toISOString() };
    await store.saveChecks(checks);
    await audit(order, now, 'card_release', { decision });
  } else if (action === 'limit_balance') {
    checks = {
      ...checks,
      limitGateBalanceCents: requireCents(record.balanceCents, 'LIMIT_REQUIRED', 'Enter the unpaid supplier balance in cents.'),
    };
    await store.saveChecks(checks);
    await audit(order, now, 'limit_balance', { balanceCents: checks.limitGateBalanceCents });
  } else if (action === 'cost') {
    checks = {
      ...checks,
      supplierCostExGstCents: requireCents(record.costExGstCents, 'COST_REQUIRED', 'Enter the cost ex GST in cents.'),
      costRechecked: record.rechecked === true,
    };
    await store.saveChecks(checks);
    await audit(order, now, 'cost_recorded', { rechecked: checks.costRechecked });
  } else if (action === 'availability') {
    order = { ...order, availabilityAsOf: now.toISOString() };
    await store.saveOrder(order);
    await audit(order, now, 'availability_confirmed', { at: order.availabilityAsOf });
  } else if (action === 'allocation') {
    checks = { ...checks, allocationConfirmed: record.confirmed === true };
    await store.saveChecks(checks);
    await audit(order, now, 'allocation_confirmed', { confirmed: checks.allocationConfirmed });
  } else if (action === 'balance_cleared') {
    checks = { ...checks, balanceCleared: true };
    await store.saveChecks(checks);
    await audit(order, now, 'balance_cleared', {});
    order = await advanceFunds(order, checks, now);
  } else if (action === 'supplier_order_placed') {
    const supplierOrderRef = requireText(record.supplierOrderRef, 'SUPPLIER_REF_REQUIRED', 'Enter the reference from the supplier portal.');
    const eta = requireText(record.eta, 'ETA_REQUIRED', 'Enter the estimate.');
    const gate = gateFor(order, checks, now);
    if (order.state !== 'funds_cleared' || !gateAllowsSupplierOrder(gate)) {
      throw new AdminActionError(409, 'GATE_CLOSED', 'The checklist is not complete.');
    }
    order = {
      ...order,
      etaText: eta,
    };
    checks = {
      ...checks,
      supplierOrderRef,
      placedAt: now.toISOString(),
      supplierInvoiceDue: typeof record.invoiceDue === 'string' ? record.invoiceDue : checks.supplierInvoiceDue,
    };
    await store.saveChecks(checks);
    order = await saveMove(order, 'supplier_order_placed', 'supplier_order_recorded', now, {
      gatePassed: true,
      detail: { supplierOrderRef },
    });
  } else if (action === 'supplier_confirmed') {
    order = await saveMove(order, 'supplier_confirmed', 'supplier_confirmed', now);
  } else if (action === 'tracking') {
    order = {
      ...order,
      trackingCarrier: requireText(record.carrier, 'TRACKING_REQUIRED', 'Enter the carrier.'),
      trackingNumber: requireText(record.number, 'TRACKING_REQUIRED', 'Enter the tracking number.'),
    };
    await store.saveOrder(order);
    await audit(order, now, 'tracking_set', { carrier: order.trackingCarrier, number: order.trackingNumber });
    const tracked = order;
    await trySend(() => sendStatusUpdate(tracked, 'Tracking'));
  } else if (action === 'dispatch') {
    order = await saveMove(order, 'dispatched', 'dispatched', now);
    const dispatched = order;
    await trySend(() => sendStatusUpdate(dispatched, 'Dispatched'));
  } else if (action === 'delay_note') {
    order = {
      ...order,
      delayNote: requireText(record.note, 'DELAY_REQUIRED', 'Enter the delay note.'),
      etaText: requireText(record.eta, 'ETA_REQUIRED', 'Enter the new estimate.'),
    };
    await store.saveOrder(order);
    await audit(order, now, 'delay_note', { eta: order.etaText });
    const delayed = order;
    await trySend(() => sendStatusUpdate(delayed, 'Updated estimate'));
  } else if (action === 'delivered') {
    order = await saveMove(order, 'delivered', 'delivered', now);
    const delivered = order;
    await trySend(() => sendStatusUpdate(delivered, 'Delivered'));
  } else if (action === 'return_update') {
    const updated = await updateReturn(order, record, now);
    order = updated;
  } else if (action === 'refund') {
    order = await saveMove(order, 'refund_pending', 'refund_started', now);
  } else if (action === 'close') {
    order = await saveMove(order, 'closed', 'closed', now);
  } else {
    throw new AdminActionError(400, 'UNKNOWN_ACTION', 'That action is not available.');
  }

  checks = await store.getChecks(order.id);
  const gate = gateFor(order, checks, now);
  return {
    state: order.state,
    gate,
    supplierOrderAllowed: order.state === 'funds_cleared' && gateAllowsSupplierOrder(gate),
  };
}

function isOn(value: unknown): boolean {
  return value === true || value === 'on' || value === '1';
}

async function updateReturn(order: ShopOrder, record: Record<string, unknown>, now: Date): Promise<ShopOrder> {
  const returnId = requireText(record.returnId, 'RETURN_REQUIRED', 'Enter the return id.');
  const store = getOrderStore();
  const current = (await store.listReturns(order.id)).find((row) => row.id === returnId);
  if (!current) throw new AdminActionError(404, 'RETURN_NOT_FOUND', 'We could not find that return.');
  const next: ShopReturn = {
    ...current,
    rmaNumber: typeof record.rmaNumber === 'string' ? record.rmaNumber.trim().slice(0, 80) : current.rmaNumber,
    returnShipped: isOn(record.returnShipped),
    creditReceived: isOn(record.creditReceived),
    remedyDone: isOn(record.remedyDone),
  };
  await store.saveReturn(next);
  await audit(order, now, 'return_checklist', {
    returnId: next.id,
    rmaNumber: next.rmaNumber,
    returnShipped: next.returnShipped,
    creditReceived: next.creditReceived,
    remedyDone: next.remedyDone,
  });
  if (!isOn(record.resolve)) return order;
  if (!next.rmaNumber || !next.returnShipped || !next.creditReceived || !next.remedyDone) {
    throw new AdminActionError(409, 'RETURN_INCOMPLETE', 'Complete the return checklist before closing it.');
  }
  next.status = 'resolved';
  await store.saveReturn(next);
  return saveMove(order, 'return_resolved', 'return_resolved', now, { detail: { returnId: next.id } });
}

async function advanceFunds(order: ShopOrder, checks: SupplierChecks, now: Date): Promise<ShopOrder> {
  if (!checks.fundsClearedAt || !checks.bankReference) return order;
  if (order.preOrder && !checks.balanceCleared) {
    if (order.state === 'awaiting_payment') {
      return saveMove(order, 'deposit_held', 'deposit_recorded', now);
    }
    return order;
  }
  let current = order;
  if (current.state === 'awaiting_payment' && current.paymentRail === 'payid') {
    current = await saveMove(current, 'payment_received', 'payment_recorded', now);
  }
  if (current.state === 'deposit_held' && checks.balanceCleared) {
    current = await saveMove(current, 'payment_received', 'balance_recorded', now);
  }
  if (current.state === 'payment_received' || current.state === 'paid_card_held') {
    current = await saveMove(current, 'funds_cleared', 'funds_cleared', now, {
      cardReleaseDecision: checks.cardReleaseDecision,
    });
    await trySend(() => sendPaymentCleared(current));
  }
  return current;
}

export async function ordersForExport(from: string | null, to: string | null): Promise<ShopOrder[]> {
  const store = getOrderStore();
  await store.ensure();
  const fromMs = from ? Date.parse(from) : Number.NEGATIVE_INFINITY;
  const toMs = to ? Date.parse(to) : Number.POSITIVE_INFINITY;
  return (await store.listOrders()).filter((order) => {
    const created = Date.parse(order.createdAt);
    return created >= fromMs && created <= toMs;
  });
}

export type { OrderLine };
