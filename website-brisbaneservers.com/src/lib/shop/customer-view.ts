import { preOrder, seller } from '../../data/shop/policies';
import { siteMailboxes } from '../site-mailboxes';
import { isShopCheckoutEnabled, isShopOrderTrackingEnabled } from './flags';
import { tokenMatches } from './link-token';
import { availabilityText } from './cash-gate';
import { getOrderStore } from './order-store';
import type { OrderLine, ShopOrder } from './order-types';
import { payidDetails } from './shop-env';

export interface CustomerOrderLine {
  name: string;
  qty: number;
  lineIncGstCents: number;
}

export interface CustomerPayId {
  payid: string;
  displayName: string;
  reference: string;
  amountDueCents: number;
  bsb?: string;
  account?: string;
}

export interface CustomerOrderView {
  ref: string;
  state: ShopOrder['state'];
  lines: CustomerOrderLine[];
  totalIncGstCents: number;
  gstCents: number;
  amountDueCents: number;
  depositCents: number | null;
  preOrder: boolean;
  preOrderNotice: string | null;
  paymentRail: ShopOrder['paymentRail'];
  paymentStatus: string;
  nextStep: string;
  confirmingPayment: boolean;
  contactLine: string;
  sellerLine: string;
  notTaxInvoice: true;
  availabilityText: string;
  payid: CustomerPayId | null;
}

export function customerOrderView(order: ShopOrder, lines: OrderLine[], now = new Date()): CustomerOrderView {
  const confirmingPayment = order.state === 'awaiting_payment' && order.paymentRail !== 'payid' && Boolean(order.stripeSessionId);
  const details = payidDetails();
  const payid = order.paymentRail === 'payid' && order.state === 'awaiting_payment'
    ? {
        payid: details.payid,
        displayName: details.displayName,
        reference: order.ref,
        amountDueCents: order.amountDueCents,
        ...(details.bsb && details.account ? { bsb: details.bsb, account: details.account } : {}),
      }
    : null;

  return {
    ref: order.ref,
    state: order.state,
    lines: lines.map((line) => ({
      name: line.nameSnapshot,
      qty: line.qty,
      lineIncGstCents: line.unitIncGstCents * line.qty,
    })),
    totalIncGstCents: order.totalIncGstCents,
    gstCents: order.gstCents,
    amountDueCents: order.amountDueCents,
    depositCents: order.depositCents,
    preOrder: order.preOrder,
    preOrderNotice: order.preOrder ? preOrder.text : null,
    paymentRail: order.paymentRail,
    paymentStatus: paymentStatus(order, confirmingPayment),
    nextStep: nextStep(order, confirmingPayment),
    confirmingPayment,
    contactLine: `${seller.text}. Email ${siteMailboxes.connect}.`,
    sellerLine: seller.text,
    notTaxInvoice: true,
    availabilityText: availabilityText(order.availabilityAsOf, order.preOrder, now),
    payid,
  };
}

function paymentStatus(order: ShopOrder, confirmingPayment: boolean): string {
  if (confirmingPayment) return 'We are confirming your payment';
  switch (order.state) {
    case 'awaiting_payment':
      return order.paymentRail === 'payid' ? 'Waiting for your PayID payment' : 'Waiting for payment';
    case 'payment_received':
      return 'Payment received';
    case 'paid_card_held':
      return 'Payment received';
    case 'deposit_held':
      return 'Deposit received';
    case 'funds_cleared':
      return 'Payment cleared';
    case 'supplier_order_placed':
    case 'supplier_confirmed':
      return 'Order placed';
    case 'dispatched':
      return 'Dispatched';
    case 'delivered':
    case 'closed':
      return 'Delivered';
    case 'cancelled':
      return 'Cancelled';
    case 'refund_pending':
      return 'Refund in progress';
    case 'refunded':
      return 'Refunded';
    case 'dispute_open':
      return 'Payment in dispute';
    case 'return_requested':
      return 'Return requested';
    case 'return_resolved':
      return 'Return closed';
    default:
      return 'Order received';
  }
}

function nextStep(order: ShopOrder, confirmingPayment: boolean): string {
  if (confirmingPayment) return 'We are confirming your payment. This page does not decide that a payment succeeded.';
  if (order.state === 'awaiting_payment' && order.paymentRail === 'payid') {
    return 'Pay the amount and put the order reference in the payment reference. We order your goods after your payment has cleared in our account.';
  }
  if (order.state === 'paid_card_held' || order.state === 'payment_received' || order.state === 'deposit_held') {
    return 'We order your goods after your payment has cleared in our account.';
  }
  if (order.state === 'funds_cleared' || order.state === 'supplier_order_placed' || order.state === 'supplier_confirmed') {
    return 'We will email you when the goods are dispatched.';
  }
  if (order.state === 'dispatched') return 'Your goods have been dispatched.';
  if (order.state === 'delivered' || order.state === 'closed') return 'This order is complete.';
  return 'We will email you when there is a change.';
}

export async function loadCustomerOrder(
  ref: string,
  token: string,
): Promise<{ ok: true; view: CustomerOrderView } | { ok: false; status: number; code: string; error: string }> {
  if (!isShopCheckoutEnabled() && !isShopOrderTrackingEnabled()) {
    return { ok: false, status: 403, code: 'ORDERS_DISABLED', error: 'Order pages are not open.' };
  }
  const store = getOrderStore();
  await store.ensure();
  const order = await store.getByRef(ref);
  if (!order || !tokenMatches(token, order.linkTokenHash)) {
    return { ok: false, status: 404, code: 'ORDER_NOT_FOUND', error: 'We could not find that order.' };
  }
  const lines = await store.listLines(order.id);
  return { ok: true, view: customerOrderView(order, lines) };
}
