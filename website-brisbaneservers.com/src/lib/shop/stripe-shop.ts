import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { getRuntimeEnv } from '../../utils/runtime-env';
import { isShopCheckoutEnabled } from './flags';
import { tokenMatches } from './link-token';
import { sendPaymentReceived, trySend } from './order-mail';
import { getOrderStore } from './order-store';
import type { OrderEvent, ShopOrder } from './order-types';
import { shopSiteUrl } from './shop-env';
import { OrderTransitionError, moveOrder } from './states';

const STRIPE_URL = 'https://api.stripe.com/v1/checkout/sessions';
const TOLERANCE_SECONDS = 300;

let fetchOverride: typeof fetch | null = null;

export function useStripeFetchForTests(next: typeof fetch | null): void {
  if ((getRuntimeEnv('NODE_ENV') ?? '') === 'production') {
    throw new Error('Test fetch is not available in production');
  }
  fetchOverride = next;
}

export function verifyStripeSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowSeconds: number,
  toleranceSeconds = TOLERANCE_SECONDS,
): { ok: true } | { ok: false; reason: string } {
  if (!header || !secret) return { ok: false, reason: 'missing' };
  const timestampPart = header.split(',').map((part) => part.trim()).find((part) => part.startsWith('t='));
  const timestamp = Number(timestampPart?.slice(2));
  if (!Number.isFinite(timestamp)) return { ok: false, reason: 'timestamp' };
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) return { ok: false, reason: 'tolerance' };
  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const signatures = header
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1='))
    .map((part) => part.slice(3));
  const expectedBuf = Buffer.from(expected);
  const match = signatures.some((signature) => {
    const actual = Buffer.from(signature);
    if (actual.length !== expectedBuf.length) return false;
    return timingSafeEqual(actual, expectedBuf);
  });
  return match ? { ok: true } : { ok: false, reason: 'mismatch' };
}

function stripeKey(): string {
  return getRuntimeEnv('STRIPE_SHOP_SECRET_KEY') || '';
}

function webhookSecret(): string {
  return getRuntimeEnv('STRIPE_SHOP_WEBHOOK_SECRET') || '';
}

interface CheckoutResult {
  ok: true;
  url: string;
  id: string;
}

export async function startCardCheckout(
  ref: string,
  token: string,
  now = new Date(),
): Promise<CheckoutResult | { ok: false; status: number; code: string; error: string }> {
  if (!isShopCheckoutEnabled()) {
    return { ok: false, status: 403, code: 'CHECKOUT_DISABLED', error: 'Checkout is not open.' };
  }
  const key = stripeKey();
  if (!key) {
    return { ok: false, status: 503, code: 'STRIPE_NOT_CONFIGURED', error: 'Card checkout is not configured.' };
  }
  const store = getOrderStore();
  await store.ensure();
  const order = await store.getByRef(ref);
  if (!order || !tokenMatches(token, order.linkTokenHash)) {
    return { ok: false, status: 404, code: 'ORDER_NOT_FOUND', error: 'We could not find that order.' };
  }
  if (order.paymentRail === 'payid') {
    return { ok: false, status: 400, code: 'NOT_CARD_ORDER', error: 'This order is paid by PayID.' };
  }
  if (order.state !== 'awaiting_payment') {
    return { ok: false, status: 409, code: 'ORDER_NOT_PAYABLE', error: 'This order is not waiting for payment.' };
  }
  if (Date.parse(order.quoteValidUntil) < now.getTime()) {
    return { ok: false, status: 409, code: 'QUOTE_EXPIRED', error: 'This price has expired. Request a new quote.' };
  }

  const site = shopSiteUrl();
  const back = `${site}/shop/order/${encodeURIComponent(order.ref)}?t=${encodeURIComponent(token)}`;
  const body = new URLSearchParams();
  body.set('mode', 'payment');
  body.set('currency', 'aud');
  body.set('client_reference_id', order.ref);
  body.set('customer_email', order.customerEmail);
  body.set('success_url', back);
  body.set('cancel_url', back);
  body.set('metadata[orderRef]', order.ref);
  body.set('payment_method_types[0]', order.paymentRail === 'stripe_payto' ? 'payto' : 'card');
  body.set('line_items[0][quantity]', '1');
  body.set('line_items[0][price_data][currency]', 'aud');
  body.set('line_items[0][price_data][unit_amount]', String(order.amountDueCents));
  body.set('line_items[0][price_data][product_data][name]', `Order ${order.ref}`);
  body.set('line_items[0][price_data][product_data][description]', 'Supplied by BIGPONS. Total includes GST.');
  body.set('payment_intent_data[statement_descriptor]', 'BIGPONS');

  const response = await (fetchOverride ?? fetch)(STRIPE_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  const payload = (await response.json().catch(() => null)) as { id?: string; url?: string } | null;
  if (!response.ok || !payload?.id || !payload.url) {
    return { ok: false, status: 502, code: 'STRIPE_CHECKOUT_FAILED', error: 'Card checkout could not be started.' };
  }
  order.stripeSessionId = payload.id;
  await store.saveOrder(order);
  return { ok: true, url: payload.url, id: payload.id };
}

function objectOf(event: Record<string, unknown>): Record<string, unknown> {
  const data = event.data;
  if (!data || typeof data !== 'object') return {};
  const object = (data as { object?: unknown }).object;
  return object && typeof object === 'object' ? (object as Record<string, unknown>) : {};
}

function paymentIntentId(object: Record<string, unknown>): string | null {
  const value = object.payment_intent;
  if (typeof value === 'string' && value) return value;
  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    return (value as { id: string }).id;
  }
  return null;
}

function orderRef(object: Record<string, unknown>): string {
  const metadata = object.metadata;
  if (metadata && typeof metadata === 'object') {
    const ref = (metadata as Record<string, unknown>).orderRef;
    if (typeof ref === 'string' && ref) return ref;
  }
  return typeof object.client_reference_id === 'string' ? object.client_reference_id : '';
}

function feeCents(object: Record<string, unknown>): number | null {
  const balance = object.balance_transaction;
  if (balance && typeof balance === 'object' && typeof (balance as { fee?: unknown }).fee === 'number') {
    return (balance as { fee: number }).fee;
  }
  return null;
}

function audit(order: ShopOrder, now: Date, event: string, detail: Record<string, unknown>): OrderEvent {
  return {
    id: `evt_${randomBytes(8).toString('hex')}`,
    orderId: order.id,
    at: now.toISOString(),
    actor: 'stripe',
    event,
    detail,
  };
}

async function remember(order: ShopOrder, now: Date, event: string, detail: Record<string, unknown>): Promise<void> {
  const store = getOrderStore();
  await store.saveOrder(order);
  await store.appendEvent(audit(order, now, event, detail));
}

function paidState(order: ShopOrder): 'deposit_held' | 'paid_card_held' | 'payment_received' {
  if (order.preOrder) return 'deposit_held';
  if (order.hardware && order.paymentRail !== 'payid') return 'paid_card_held';
  return 'payment_received';
}

async function markPaid(order: ShopOrder, object: Record<string, unknown>, now: Date): Promise<void> {
  const intent = paymentIntentId(object);
  if (typeof object.id === 'string' && object.object === 'checkout.session') order.stripeSessionId = object.id;
  if (intent) order.stripePaymentIntentId = intent;
  const fee = feeCents(object);
  if (fee !== null) order.stripeFeeCents = fee;
  const next = paidState(order);
  if (order.state !== 'awaiting_payment') {
    await remember(order, now, 'payment_already_recorded', { state: order.state });
    return;
  }
  try {
    const moved = moveOrder({
      order,
      to: next,
      actor: 'stripe',
      event: 'payment_recorded',
      now,
      detail: { rail: order.paymentRail },
    });
    await remember(moved.order, now, moved.audit.event, moved.audit.detail);
    await trySend(() => sendPaymentReceived(moved.order));
  } catch (error) {
    if (!(error instanceof OrderTransitionError)) throw error;
    await remember(order, now, 'payment_not_applied', { reason: error.reason, to: next });
  }
}

export async function handleStripeWebhook(
  rawBody: string,
  signature: string | null,
  now = new Date(),
): Promise<{ status: number; body: Record<string, unknown> }> {
  const secret = webhookSecret();
  if (!secret) {
    return { status: 503, body: { received: false, code: 'STRIPE_NOT_CONFIGURED' } };
  }
  const verified = verifyStripeSignature(rawBody, signature, secret, Math.floor(now.getTime() / 1000));
  if (!verified.ok) {
    return { status: 400, body: { received: false, code: 'BAD_SIGNATURE' } };
  }
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { received: false, code: 'BAD_PAYLOAD' } };
  }
  const eventId = typeof event.id === 'string' ? event.id : '';
  const type = typeof event.type === 'string' ? event.type : '';
  if (!eventId || !type) {
    return { status: 400, body: { received: false, code: 'BAD_PAYLOAD' } };
  }

  const store = getOrderStore();
  await store.ensure();
  const fresh = await store.recordStripeEvent(eventId, type, now.toISOString());
  if (!fresh) {
    return { status: 200, body: { received: true, duplicate: true } };
  }

  try {
    await applyStripeEvent(type, objectOf(event), now);
  } catch (error) {
    await store.forgetStripeEvent(eventId);
    throw error;
  }
  return { status: 200, body: { received: true, duplicate: false } };
}

async function applyStripeEvent(type: string, object: Record<string, unknown>, now: Date): Promise<void> {
  const store = getOrderStore();
  if (type.startsWith('checkout.session.')) {
    const ref = orderRef(object);
    const order = ref ? await store.getByRef(ref) : null;
    if (!order) return;
    if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
      const paid = type === 'checkout.session.async_payment_succeeded' || object.payment_status === 'paid';
      if (!paid) {
        if (typeof object.id === 'string') order.stripeSessionId = object.id;
        await remember(order, now, 'session_pending', { paymentStatus: object.payment_status ?? null });
        return;
      }
      await markPaid(order, object, now);
      return;
    }
    if (type === 'checkout.session.async_payment_failed') {
      await remember(order, now, 'payment_failed', {});
      return;
    }
    if (type === 'checkout.session.expired') {
      await remember(order, now, 'session_expired', {});
    }
    return;
  }

  if (type === 'charge.refunded' || type === 'charge.dispute.created' || type === 'charge.dispute.closed') {
    const intent = paymentIntentId(object);
    const order = intent ? await store.getByPaymentIntent(intent) : null;
    if (!order) return;
    const fee = feeCents(object);
    if (fee !== null) order.stripeFeeCents = fee;
    if (type === 'charge.refunded') {
      await tryMove(order, 'refunded', now, 'refund_recorded', {});
      return;
    }
    if (type === 'charge.dispute.created') {
      await tryMove(order, 'dispute_open', now, 'dispute_opened', {});
      return;
    }
    const status = typeof object.status === 'string' ? object.status : '';
    if (status === 'won') {
      const back = order.hardware && order.paymentRail !== 'payid' ? 'paid_card_held' : 'payment_received';
      await tryMove(order, back, now, 'dispute_closed', { status });
      return;
    }
    await tryMove(order, 'refund_pending', now, 'dispute_closed', { status });
  }
}

async function tryMove(
  order: ShopOrder,
  to: 'refunded' | 'dispute_open' | 'paid_card_held' | 'payment_received' | 'refund_pending',
  now: Date,
  event: string,
  detail: Record<string, unknown>,
): Promise<void> {
  try {
    const moved = moveOrder({ order, to, actor: 'stripe', event, now, detail });
    await remember(moved.order, now, moved.audit.event, moved.audit.detail);
  } catch (error) {
    if (!(error instanceof OrderTransitionError)) throw error;
    await remember(order, now, 'payment_not_applied', { ...detail, reason: error.reason, to });
  }
}
