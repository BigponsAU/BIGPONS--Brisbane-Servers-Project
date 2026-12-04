import { randomBytes } from 'crypto';
import { isValidEmail } from '../../utils/error-handling';
import { isShopCheckoutEnabled } from './flags';
import { newLinkToken } from './link-token';
import { trySend, sendOrderReceived } from './order-mail';
import { getOrderStore } from './order-store';
import type { OrderLine, PaymentRail, ShopOrder } from './order-types';
import { railAllowed } from './payment-policy';
import { priceOrder, type PriceLineRequest, type PricedLine } from './pricing';
import { preOrder } from '../../data/shop/policies';

const AU_STATES = new Set(['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA']);

export interface CreatedShopOrder {
  ok: true;
  spam?: false;
  ref: string;
  token: string;
  totalIncGstCents: number;
  gstCents: number;
  amountDueCents: number;
  depositCents: number | null;
  paymentRail: PaymentRail;
  preOrder: boolean;
  hardware: boolean;
}

export type CreateOrderResult =
  | CreatedShopOrder
  | { ok: true; spam: true }
  | { ok: false; status: number; code: string; error: string };

function textField(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function fail(status: number, code: string, error: string): { ok: false; status: number; code: string; error: string } {
  return { ok: false, status, code, error };
}

function readLines(value: unknown): PriceLineRequest[] | null {
  if (!Array.isArray(value)) return null;
  return value.map((line) => {
    const record = line && typeof line === 'object' ? (line as Record<string, unknown>) : {};
    const addOnIds = Array.isArray(record.addOnIds)
      ? record.addOnIds.filter((id): id is string => typeof id === 'string')
      : [];
    return {
      id: textField(record.id, 80),
      qty: typeof record.qty === 'number' ? record.qty : Number(record.qty),
      addOnIds,
      priceIncGstCents: typeof record.priceIncGstCents === 'number' ? record.priceIncGstCents : undefined,
    };
  });
}

export async function createShopOrder(body: unknown, now = new Date()): Promise<CreateOrderResult> {
  if (!isShopCheckoutEnabled()) {
    return fail(403, 'CHECKOUT_DISABLED', 'Checkout is not open.');
  }

  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (textField(record.company, 200)) {
    return { ok: true, spam: true };
  }

  const name = textField(record.name, 120);
  const email = textField(record.email, 200).toLowerCase();
  const phone = textField(record.phone, 40);
  const address = record.address && typeof record.address === 'object' ? (record.address as Record<string, unknown>) : {};
  const line1 = textField(address.line1, 160);
  const suburb = textField(address.suburb, 80);
  const state = textField(address.state, 8).toUpperCase();
  const postcode = textField(address.postcode, 8);
  const rail = textField(record.paymentRail, 40);

  if (name.length < 2) return fail(400, 'NAME_REQUIRED', 'Please enter your name.');
  if (!isValidEmail(email)) return fail(400, 'INVALID_EMAIL', 'Please provide a valid email address.');
  if (phone && !/^[0-9+().\s-]{6,40}$/.test(phone)) return fail(400, 'INVALID_PHONE', 'Please check the phone number.');
  if (line1.length < 3 || suburb.length < 2) return fail(400, 'ADDRESS_REQUIRED', 'Please enter the delivery address.');
  if (!AU_STATES.has(state)) return fail(400, 'ADDRESS_REQUIRED', 'Please choose an Australian state.');
  if (!/^[0-9]{4}$/.test(postcode)) return fail(400, 'ADDRESS_REQUIRED', 'Please check the postcode.');
  if (record.consent !== true) return fail(400, 'CONSENT_REQUIRED', 'Please confirm you have read the shop terms.');

  const lines = readLines(record.lines);
  if (!lines) return fail(400, 'LINES_REQUIRED', 'Choose at least one item.');

  const priced = priceOrder(lines);
  if (!priced.ok) return fail(400, priced.code, priced.error);
  const allowed = railAllowed(priced.value, rail);
  if (!allowed.ok) return fail(400, allowed.code, allowed.error);

  let store;
  try {
    store = getOrderStore();
    await store.ensure();
  } catch {
    return fail(503, 'ORDER_STORE_UNAVAILABLE', 'Orders are not available yet.');
  }

  const { token, hash } = newLinkToken();
  const id = `ord_${randomBytes(8).toString('hex')}`;
  const ref = await store.nextRef(now);
  const validUntil = new Date(now.getTime() + priced.value.validDays * 24 * 60 * 60 * 1000);
  const order: ShopOrder = {
    id,
    ref,
    state: 'awaiting_payment',
    customerName: name,
    customerEmail: email,
    customerPhone: phone,
    deliveryAddress: { line1, suburb, state, postcode },
    deliveryMode: priced.value.deliveryMode,
    paymentRail: allowed.rail,
    totalIncGstCents: priced.value.totalIncGstCents,
    gstCents: priced.value.gstCents,
    amountDueCents: priced.value.amountDueCents,
    depositCents: priced.value.depositCents,
    createdAt: now.toISOString(),
    quoteValidUntil: validUntil.toISOString(),
    linkTokenHash: hash,
    stripeSessionId: null,
    stripePaymentIntentId: null,
    stripeFeeCents: null,
    notes: '',
    hardware: priced.value.hardware,
    preOrder: priced.value.preOrder,
    individualHardware: priced.value.individualHardware,
    delayNote: '',
    etaText: '',
    trackingCarrier: '',
    trackingNumber: '',
    availabilityAsOf: null,
  };
  const storedLines: OrderLine[] = priced.value.lines.map((line) => ({
    id: `line_${randomBytes(6).toString('hex')}`,
    orderId: id,
    itemType: line.itemType,
    itemId: line.itemId,
    nameSnapshot: line.name,
    qty: line.qty,
    unitIncGstCents: line.unitIncGstCents,
  }));
  await store.insertOrder(order, storedLines);
  await store.appendEvent({
    id: `evt_${randomBytes(8).toString('hex')}`,
    orderId: id,
    at: now.toISOString(),
    actor: 'customer',
    event: 'order_created',
    detail: { to: 'awaiting_payment', rail: allowed.rail },
  });
  await trySend(() => sendOrderReceived(order, token));

  return {
    ok: true,
    ref,
    token,
    totalIncGstCents: order.totalIncGstCents,
    gstCents: order.gstCents,
    amountDueCents: order.amountDueCents,
    depositCents: order.depositCents,
    paymentRail: order.paymentRail,
    preOrder: order.preOrder,
    hardware: order.hardware,
  };
}

export interface PricePreview {
  ok: true;
  lines: PricedLine[];
  totalIncGstCents: number;
  gstCents: number;
  amountDueCents: number;
  depositCents: number | null;
  preOrder: boolean;
  preOrderNotice: string | null;
  hardware: boolean;
  cardAllowed: boolean;
  payidAllowed: boolean;
}

export async function previewShopPrice(
  body: unknown,
): Promise<PricePreview | { ok: false; status: number; code: string; error: string }> {
  if (!isShopCheckoutEnabled()) {
    return fail(403, 'CHECKOUT_DISABLED', 'Checkout is not open.');
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const lines = readLines(record.lines);
  if (!lines) return fail(400, 'LINES_REQUIRED', 'Choose at least one item.');
  const priced = priceOrder(lines);
  if (!priced.ok) return fail(400, priced.code, priced.error);
  if (priced.value.individualHardware) {
    return fail(400, 'HARDWARE_QUOTE_ONLY', 'Individual hardware is quoted. Request a quote.');
  }
  const card = railAllowed(priced.value, 'stripe_card');
  const payid = railAllowed(priced.value, 'payid');
  return {
    ok: true,
    lines: priced.value.lines,
    totalIncGstCents: priced.value.totalIncGstCents,
    gstCents: priced.value.gstCents,
    amountDueCents: priced.value.amountDueCents,
    depositCents: priced.value.depositCents,
    preOrder: priced.value.preOrder,
    preOrderNotice: priced.value.preOrder ? preOrder.text : null,
    hardware: priced.value.hardware,
    cardAllowed: card.ok,
    payidAllowed: payid.ok,
  };
}
