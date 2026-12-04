import { randomBytes } from 'crypto';
import { ORDER_STATES, type OrderEvent, type OrderState, type ShopOrder } from './order-types';

const ALLOWED: Record<OrderState, readonly OrderState[]> = {
  quote_requested: ['quoted', 'cancelled'],
  quoted: ['awaiting_payment', 'cancelled'],
  awaiting_payment: ['payment_received', 'paid_card_held', 'deposit_held', 'cancelled', 'dispute_open'],
  payment_received: ['funds_cleared', 'refund_pending', 'refunded', 'dispute_open', 'return_requested', 'cancelled'],
  paid_card_held: ['funds_cleared', 'refund_pending', 'refunded', 'dispute_open', 'return_requested'],
  deposit_held: ['payment_received', 'refund_pending', 'refunded', 'cancelled', 'dispute_open', 'return_requested'],
  funds_cleared: ['supplier_order_placed', 'refund_pending', 'refunded', 'dispute_open', 'return_requested'],
  supplier_order_placed: ['supplier_confirmed', 'return_requested', 'dispute_open'],
  supplier_confirmed: ['dispatched', 'return_requested'],
  dispatched: ['delivered', 'return_requested'],
  delivered: ['closed', 'return_requested'],
  closed: [],
  cancelled: [],
  refund_pending: ['refunded', 'dispute_open'],
  refunded: [],
  dispute_open: ['refund_pending', 'payment_received', 'paid_card_held', 'deposit_held', 'closed'],
  return_requested: ['return_resolved', 'refund_pending'],
  return_resolved: ['closed', 'refund_pending'],
};

export class OrderTransitionError extends Error {
  readonly from: OrderState;
  readonly to: OrderState;
  readonly reason: string;

  constructor(from: OrderState, to: OrderState, reason = 'ILLEGAL_TRANSITION') {
    super(`Cannot move an order from ${from} to ${to}`);
    this.name = 'OrderTransitionError';
    this.from = from;
    this.to = to;
    this.reason = reason;
  }
}

export function isOrderState(value: string): value is OrderState {
  return (ORDER_STATES as readonly string[]).includes(value);
}

export function allowedTransitions(from: OrderState): readonly OrderState[] {
  return ALLOWED[from];
}

export function canTransition(from: OrderState, to: OrderState): boolean {
  return ALLOWED[from].includes(to);
}

export function assertTransition(from: OrderState, to: OrderState): void {
  if (!canTransition(from, to)) {
    throw new OrderTransitionError(from, to);
  }
}

function eventId(): string {
  return `evt_${randomBytes(8).toString('hex')}`;
}

export interface MoveOrderInput {
  order: ShopOrder;
  to: OrderState;
  actor: string;
  event: string;
  detail?: Record<string, unknown>;
  now: Date;
  /** Required, and must be true, before supplier_order_placed. */
  gatePassed?: boolean;
  /** Required for card and PayTo before funds_cleared. */
  cardReleaseDecision?: string | null;
}

/**
 * The only state change helper. Card and PayTo payments cannot be marked
 * cleared without a recorded release decision. supplier_order_placed is
 * refused unless the cash gate has already passed. A stripe actor cannot
 * mark funds cleared or record a supplier order.
 */
export function moveOrder(input: MoveOrderInput): { order: ShopOrder; audit: OrderEvent } {
  const { order, to, actor, now } = input;
  if ((to === 'funds_cleared' || to === 'supplier_order_placed') && actor !== 'admin') {
    throw new OrderTransitionError(order.state, to, 'ADMIN_ONLY');
  }
  if (to === 'funds_cleared' && (order.paymentRail === 'stripe_card' || order.paymentRail === 'stripe_payto')) {
    const decision = input.cardReleaseDecision?.trim() ?? '';
    if (!decision) {
      throw new OrderTransitionError(order.state, to, 'CARD_RELEASE_REQUIRED');
    }
  }
  if (to === 'supplier_order_placed' && input.gatePassed !== true) {
    throw new OrderTransitionError(order.state, to, 'GATE_CLOSED');
  }
  assertTransition(order.state, to);
  const audit: OrderEvent = {
    id: eventId(),
    orderId: order.id,
    at: now.toISOString(),
    actor,
    event: input.event,
    detail: {
      ...(input.detail ?? {}),
      from: order.state,
      to,
    },
  };
  return { order: { ...order, state: to }, audit };
}
