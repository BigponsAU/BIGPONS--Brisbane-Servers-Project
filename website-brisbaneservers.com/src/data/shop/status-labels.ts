import type { OrderState } from '../../lib/shop/order-types';

export interface StatusStep {
  id: string;
  label: string;
  states: readonly OrderState[];
}

/** Customer-facing labels. Internal state names stay on the server. */
export const statusSteps: StatusStep[] = [
  {
    id: 'received',
    label: 'Order received',
    states: [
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
      'refund_pending',
      'refunded',
      'dispute_open',
      'return_requested',
      'return_resolved',
    ],
  },
  {
    id: 'payment',
    label: 'Payment received',
    states: [
      'payment_received',
      'paid_card_held',
      'deposit_held',
      'funds_cleared',
      'supplier_order_placed',
      'supplier_confirmed',
      'dispatched',
      'delivered',
      'closed',
      'refund_pending',
      'refunded',
      'dispute_open',
      'return_requested',
      'return_resolved',
    ],
  },
  {
    id: 'cleared',
    label: 'Payment cleared',
    states: [
      'funds_cleared',
      'supplier_order_placed',
      'supplier_confirmed',
      'dispatched',
      'delivered',
      'closed',
      'return_requested',
      'return_resolved',
    ],
  },
  {
    id: 'ordered',
    label: 'Ordered from our supplier',
    states: ['supplier_order_placed', 'supplier_confirmed', 'dispatched', 'delivered', 'closed', 'return_requested', 'return_resolved'],
  },
  {
    id: 'dispatched',
    label: 'Dispatched',
    states: ['dispatched', 'delivered', 'closed'],
  },
  {
    id: 'delivered',
    label: 'Delivered',
    states: ['delivered', 'closed'],
  },
];
