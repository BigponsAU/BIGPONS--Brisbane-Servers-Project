import { customerPaymentStatus } from './customer-view';
import { getOrderStore } from './order-store';
import type { OrderEvent, OrderLine, ShopOrder } from './order-types';

export interface AccountOrderItem {
  name: string;
  qty: number;
}

export interface AccountOrderSummary {
  ref: string;
  status: string;
  placedAt: string;
  expectedDelivery: string | null;
  actualDelivery: string | null;
  items: AccountOrderItem[];
  totalIncGstCents: number;
}

function deliveredAt(order: ShopOrder, events: OrderEvent[]): string | null {
  if (order.state !== 'delivered' && order.state !== 'closed') return null;
  const dated = events.find((event) => {
    const to = event.detail.to;
    return typeof to === 'string' && (to === 'delivered' || to === 'closed');
  });
  return dated?.at ?? null;
}

export function accountOrderSummary(
  order: ShopOrder,
  lines: OrderLine[],
  events: OrderEvent[] = [],
): AccountOrderSummary {
  const expected = order.etaText.trim();
  return {
    ref: order.ref,
    status: customerPaymentStatus(order),
    placedAt: order.createdAt,
    expectedDelivery: expected || null,
    actualDelivery: deliveredAt(order, events),
    items: lines.map((line) => ({ name: line.nameSnapshot, qty: line.qty })),
    totalIncGstCents: order.totalIncGstCents,
  };
}

/** Orders for the signed-in account email. Empty when the store has none. */
export async function listAccountOrdersForEmail(email: string): Promise<AccountOrderSummary[]> {
  const presented = email.trim().toLowerCase();
  if (!presented) return [];
  const store = getOrderStore();
  await store.ensure();
  const orders = await store.listOrdersByEmail(presented);
  const summaries: AccountOrderSummary[] = [];
  for (const order of orders) {
    const lines = await store.listLines(order.id);
    const events = await store.listEvents(order.id);
    summaries.push(accountOrderSummary(order, lines, events));
  }
  return summaries;
}
