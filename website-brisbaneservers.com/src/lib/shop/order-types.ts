export const ORDER_STATES = [
  'quote_requested',
  'quoted',
  'awaiting_payment',
  'payment_received',
  'paid_card_held',
  'deposit_held',
  'funds_cleared',
  'supplier_order_placed',
  'supplier_confirmed',
  'dispatched',
  'delivered',
  'closed',
  'cancelled',
  'refund_pending',
  'refunded',
  'dispute_open',
  'return_requested',
  'return_resolved',
] as const;

export type OrderState = (typeof ORDER_STATES)[number];

export const PAYMENT_RAILS = ['payid', 'stripe_card', 'stripe_payto'] as const;

export type PaymentRail = (typeof PAYMENT_RAILS)[number];

export type ShopItemType = 'product' | 'bundle' | 'service';

export interface OrderLine {
  id: string;
  orderId: string;
  itemType: ShopItemType;
  itemId: string;
  nameSnapshot: string;
  qty: number;
  unitIncGstCents: number;
}

export interface OrderEvent {
  id: string;
  orderId: string;
  at: string;
  actor: string;
  event: string;
  detail: Record<string, unknown>;
}

export interface SupplierChecks {
  orderId: string;
  fundsClearedAt: string | null;
  fundsClearedBy: string | null;
  bankReference: string | null;
  cardReleaseDecision: string | null;
  cardReleaseAt: string | null;
  limitGateBalanceCents: number | null;
  supplierCostExGstCents: number | null;
  costRechecked: boolean;
  supplierOrderRef: string | null;
  supplierInvoiceDue: string | null;
  placedAt: string | null;
  allocationConfirmed: boolean;
  balanceCleared: boolean;
}

export interface ShopOrder {
  id: string;
  ref: string;
  state: OrderState;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: Record<string, string>;
  deliveryMode: 'drop_ship' | 'pre_order';
  paymentRail: PaymentRail;
  totalIncGstCents: number;
  gstCents: number;
  amountDueCents: number;
  depositCents: number | null;
  createdAt: string;
  quoteValidUntil: string;
  linkTokenHash: string;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  stripeFeeCents: number | null;
  notes: string;
  hardware: boolean;
  preOrder: boolean;
  individualHardware: boolean;
  delayNote: string;
  etaText: string;
  trackingCarrier: string;
  trackingNumber: string;
  availabilityAsOf: string | null;
}

export interface ShopReturn {
  id: string;
  orderId: string;
  reason: string;
  description: string;
  createdAt: string;
  status: string;
  rmaNumber: string;
  returnShipped: boolean;
  creditReceived: boolean;
  remedyDone: boolean;
}

export function emptyChecks(orderId: string): SupplierChecks {
  return {
    orderId,
    fundsClearedAt: null,
    fundsClearedBy: null,
    bankReference: null,
    cardReleaseDecision: null,
    cardReleaseAt: null,
    limitGateBalanceCents: null,
    supplierCostExGstCents: null,
    costRechecked: false,
    supplierOrderRef: null,
    supplierInvoiceDue: null,
    placedAt: null,
    allocationConfirmed: false,
    balanceCleared: false,
  };
}
