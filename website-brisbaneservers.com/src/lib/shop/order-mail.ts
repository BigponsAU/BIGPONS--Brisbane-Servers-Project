import { seller } from '../../data/shop/policies';
import { isAuthEmailConfigured, sendAuthEmail } from '../auth-email';
import { siteMailboxes } from '../site-mailboxes';
import { isDevelopmentMode } from '../../utils/runtime-env';
import { isShopOrderTrackingEnabled } from './flags';
import { formatAud, formatAudIncGst } from './money';
import type { ShopOrder } from './order-types';
import { shopNotifyEmail } from './quote-request';
import { payidDetails, shopSiteUrl } from './shop-env';

export interface OrderMail {
  to: string;
  subject: string;
  text: string;
}

function contactLine(): string {
  return `${seller.text}. Email ${siteMailboxes.connect}.`;
}

function totals(order: ShopOrder): string {
  const deposit = order.depositCents !== null
    ? `\nAmount due now: ${formatAudIncGst(order.amountDueCents)}.`
    : '';
  return [
    `Order reference: ${order.ref}`,
    `Total price: ${formatAudIncGst(order.totalIncGstCents)}.`,
    `Total price includes GST of ${formatAud(order.gstCents)}.`,
    deposit,
    'This is not a tax invoice.',
  ].filter(Boolean).join('\n');
}

function payidBlock(order: ShopOrder): string {
  if (order.paymentRail !== 'payid') return '';
  const details = payidDetails();
  if (!details.payid) {
    return '\nWe will email the PayID details when they are configured.\n';
  }
  const bank = details.bsb && details.account
    ? `\nIf you cannot use PayID, use BSB ${details.bsb} and account ${details.account}.`
    : '';
  return [
    '',
    `PayID: ${details.payid}`,
    details.displayName ? `PayID name: ${details.displayName}` : '',
    `Amount: ${formatAudIncGst(order.amountDueCents)}`,
    `Payment reference: ${order.ref}`,
    bank,
    '',
  ].filter((line) => line !== '').join('\n');
}

export function buildOrderReceivedEmail(order: ShopOrder, token: string): { customer: OrderMail; notify: OrderMail } {
  const link = `${shopSiteUrl()}/shop/order/${encodeURIComponent(order.ref)}?t=${encodeURIComponent(token)}`;
  const lookup = isShopOrderTrackingEnabled()
    ? `You can also look up this order at ${shopSiteUrl()}/orders with the order reference and this email address.`
    : '';
  const shared = [
    totals(order),
    payidBlock(order),
    'We order your goods after your payment has cleared in our account.',
    `Order link: ${link}`,
    lookup,
    contactLine(),
  ].join('\n');
  return {
    customer: {
      to: order.customerEmail,
      subject: `Shop order: ${order.ref}`,
      text: `Hello ${order.customerName},\n\nWe have your order.\n\n${shared}\n`,
    },
    notify: {
      to: shopNotifyEmail(),
      subject: `Shop order: ${order.ref}`,
      text: `New shop order ${order.ref} for ${order.customerName} <${order.customerEmail}>.\n\n${shared}\n`,
    },
  };
}

export function buildPaymentReceivedEmail(order: ShopOrder): OrderMail {
  return {
    to: order.customerEmail,
    subject: `Shop order paid: ${order.ref}`,
    text: [
      `Hello ${order.customerName},`,
      '',
      'We have recorded your card payment.',
      '',
      totals(order),
      'We order your goods after your payment has cleared in our account.',
      contactLine(),
      '',
    ].join('\n'),
  };
}

export function buildPaymentClearedEmail(order: ShopOrder): OrderMail {
  return {
    to: order.customerEmail,
    subject: `Shop order cleared: ${order.ref}`,
    text: [
      `Hello ${order.customerName},`,
      '',
      'Your payment has cleared in our account.',
      '',
      totals(order),
      'We will email you when the goods are dispatched.',
      contactLine(),
      '',
    ].join('\n'),
  };
}

async function deliver(message: OrderMail): Promise<void> {
  if (!isAuthEmailConfigured() && !isDevelopmentMode()) return;
  await sendAuthEmail({
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>'),
  });
}

export async function sendOrderReceived(order: ShopOrder, token: string): Promise<void> {
  const messages = buildOrderReceivedEmail(order, token);
  await deliver(messages.notify);
  await deliver(messages.customer);
}

export async function sendPaymentReceived(order: ShopOrder): Promise<void> {
  if (order.paymentRail === 'payid') return;
  await deliver(buildPaymentReceivedEmail(order));
}

export async function sendPaymentCleared(order: ShopOrder): Promise<void> {
  await deliver(buildPaymentClearedEmail(order));
}

export function buildStatusEmail(order: ShopOrder, status: string): OrderMail {
  const tracking = order.trackingNumber
    ? `Carrier: ${order.trackingCarrier}\nTracking number: ${order.trackingNumber}`
    : '';
  const estimate = order.etaText ? `Estimate: ${order.etaText}` : '';
  const delay = order.delayNote ? order.delayNote : '';
  return {
    to: order.customerEmail,
    subject: `Shop order ${status.toLowerCase()}: ${order.ref}`,
    text: [
      `Hello ${order.customerName},`,
      '',
      `Order reference: ${order.ref}`,
      `Status: ${status}`,
      tracking,
      estimate,
      delay,
      contactLine(),
      'This is not a tax invoice.',
      '',
    ].filter((line) => line !== '').join('\n'),
  };
}

export function buildReturnNotifyEmail(order: ShopOrder, reason: string, description: string): OrderMail {
  return {
    to: shopNotifyEmail(),
    subject: `Shop return: ${order.ref}`,
    text: [
      `Return request for ${order.ref}.`,
      `Customer: ${order.customerName} <${order.customerEmail}>`,
      `Reason: ${reason}`,
      description,
      '',
    ].join('\n'),
  };
}

export async function sendStatusUpdate(order: ShopOrder, status: string): Promise<void> {
  await deliver(buildStatusEmail(order, status));
}

export async function sendReturnNotify(order: ShopOrder, reason: string, description: string): Promise<void> {
  await deliver(buildReturnNotifyEmail(order, reason, description));
}

export async function trySend(task: () => Promise<void>): Promise<void> {
  try {
    await task();
  } catch {
    /* The order is already stored. A missed email can be sent again from the back office later. */
  }
}
