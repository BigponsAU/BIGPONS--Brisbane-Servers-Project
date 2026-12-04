import { randomBytes } from 'crypto';
import { isShopCheckoutEnabled, isShopOrderTrackingEnabled } from './flags';
import { secretMatches, tokenMatches } from './link-token';
import { trySend, sendReturnNotify } from './order-mail';
import { getOrderStore } from './order-store';
import type { ShopReturn } from './order-types';
import { moveOrder, OrderTransitionError } from './states';

export const RETURN_REASONS = {
  faulty_or_damaged: 'Faulty or damaged on arrival',
  wrong_item: 'Wrong item',
  not_received: 'Not received',
  other: 'Other',
} as const;

export type ReturnReason = keyof typeof RETURN_REASONS;

export async function submitShopReturn(
  body: unknown,
  now = new Date(),
): Promise<{ ok: true; state: string } | { ok: false; status: number; code: string; error: string }> {
  if (!isShopCheckoutEnabled() && !isShopOrderTrackingEnabled()) {
    return { ok: false, status: 403, code: 'ORDERS_DISABLED', error: 'Order pages are not open.' };
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const ref = typeof record.ref === 'string' ? record.ref.trim() : '';
  const token = typeof record.token === 'string' ? record.token : '';
  const email = typeof record.email === 'string' ? record.email.trim().toLowerCase() : '';
  const reason = typeof record.reason === 'string' ? record.reason : '';
  const description = typeof record.description === 'string' ? record.description.replace(/[\r\n]+/g, ' ').trim().slice(0, 2000) : '';
  if (reason === 'change_of_mind' || !(reason in RETURN_REASONS)) {
    return { ok: false, status: 400, code: 'REASON_REQUIRED', error: 'Choose a reason from the list.' };
  }
  if (description.length < 4) {
    return { ok: false, status: 400, code: 'DESCRIPTION_REQUIRED', error: 'Please describe the problem.' };
  }
  const store = getOrderStore();
  await store.ensure();
  const order = await store.getByRef(ref);
  const owns = order
    ? (token ? tokenMatches(token, order.linkTokenHash) : false) || (email ? secretMatches(email, order.customerEmail) : false)
    : false;
  if (!order || !owns) {
    return { ok: false, status: 404, code: 'ORDER_NOT_FOUND', error: 'We could not find that order.' };
  }
  const row: ShopReturn = {
    id: `ret_${randomBytes(8).toString('hex')}`,
    orderId: order.id,
    reason: RETURN_REASONS[reason as ReturnReason],
    description,
    createdAt: now.toISOString(),
    status: 'open',
    rmaNumber: '',
    returnShipped: false,
    creditReceived: false,
    remedyDone: false,
  };
  if (order.state !== 'return_requested') {
    try {
      const moved = moveOrder({
        order,
        to: 'return_requested',
        actor: 'customer',
        event: 'return_requested',
        detail: { returnId: row.id, reason: row.reason },
        now,
      });
      await store.saveOrder(moved.order);
      await store.appendEvent(moved.audit);
    } catch (error) {
      if (error instanceof OrderTransitionError) {
        return { ok: false, status: 409, code: 'RETURN_NOT_AVAILABLE', error: 'This order cannot take a return request yet.' };
      }
      throw error;
    }
  }
  await store.insertReturn(row);
  await trySend(() => sendReturnNotify(order, row.reason, row.description));
  return { ok: true, state: 'return_requested' };
}
