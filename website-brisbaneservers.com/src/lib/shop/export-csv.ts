import { gstIncludedCents } from './money';
import type { OrderLine, ShopOrder, SupplierChecks } from './order-types';

function cell(value: string | number | null | undefined): string {
  const text = value == null ? '' : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function decimal(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const whole = Math.trunc(abs / 100);
  const fraction = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

export function buildShopExport(
  orders: ShopOrder[],
  linesFor: (orderId: string) => OrderLine[],
  checksFor: (orderId: string) => SupplierChecks,
  includeCost: boolean,
): string {
  const headers = [
    'order_ref',
    'date',
    'customer',
    'item',
    'qty',
    'ex_gst',
    'gst',
    'inc_gst',
    'payment_rail',
    'stripe_payment_intent_id',
    'stripe_fee',
    'funds_cleared_date',
    'bank_reference',
    'state',
  ];
  if (includeCost) headers.push('supplier_cost_ex_gst');
  const rows = [headers.join(',')];
  for (const order of orders) {
    const checks = checksFor(order.id);
    const lines = linesFor(order.id);
    lines.forEach((line, index) => {
      const inc = line.unitIncGstCents * line.qty;
      const gst = gstIncludedCents(inc);
      const values: Array<string | number | null> = [
        order.ref,
        order.createdAt,
        order.customerName,
        line.nameSnapshot,
        line.qty,
        decimal(inc - gst),
        decimal(gst),
        decimal(inc),
        order.paymentRail,
        order.stripePaymentIntentId ?? '',
        index === 0 && order.stripeFeeCents !== null ? decimal(order.stripeFeeCents) : '',
        checks.fundsClearedAt ?? '',
        checks.bankReference ?? '',
        order.state,
      ];
      if (includeCost) values.push(checks.supplierCostExGstCents === null ? '' : decimal(checks.supplierCostExGstCents));
      rows.push(values.map(cell).join(','));
    });
  }
  return `${rows.join('\n')}\n`;
}
