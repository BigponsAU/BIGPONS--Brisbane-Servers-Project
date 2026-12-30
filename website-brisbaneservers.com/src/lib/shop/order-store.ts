import { createPgOrderStore, type ShopOrderStore } from '../db/shop-pg';
import { usePostgres } from '../db/pg-pool';
import { emptyChecks, type OrderEvent, type OrderLine, type ShopOrder, type ShopReturn, type SupplierChecks } from './order-types';
import { getRuntimeEnv } from '../../utils/runtime-env';

interface MemoryState {
  orders: Map<string, ShopOrder>;
  lines: Map<string, OrderLine[]>;
  events: OrderEvent[];
  stripeEvents: Map<string, string>;
  checks: Map<string, SupplierChecks>;
  returns: ShopReturn[];
  seq: Map<number, number>;
}

function emptyMemory(): MemoryState {
  return {
    orders: new Map(),
    lines: new Map(),
    events: [],
    stripeEvents: new Map(),
    checks: new Map(),
    returns: [],
    seq: new Map(),
  };
}

let memory = emptyMemory();

export function resetShopStoreForTests(): void {
  memory = emptyMemory();
}

function memoryStore(): ShopOrderStore {
  return {
    async ensure() {
      return undefined;
    },
    async nextRef(now) {
      const year = now.getUTCFullYear();
      const next = (memory.seq.get(year) ?? 0) + 1;
      memory.seq.set(year, next);
      return `BP-ORD-${year}-${String(next).padStart(4, '0')}`;
    },
    async insertOrder(order, lines) {
      memory.orders.set(order.ref, { ...order });
      memory.lines.set(order.id, lines.map((line) => ({ ...line })));
      memory.checks.set(order.id, emptyChecks(order.id));
    },
    async getByRef(ref) {
      const order = memory.orders.get(ref);
      return order ? { ...order, deliveryAddress: { ...order.deliveryAddress } } : null;
    },
    async getByPaymentIntent(paymentIntentId) {
      for (const order of memory.orders.values()) {
        if (order.stripePaymentIntentId === paymentIntentId) {
          return { ...order, deliveryAddress: { ...order.deliveryAddress } };
        }
      }
      return null;
    },
    async saveOrder(order) {
      memory.orders.set(order.ref, { ...order, deliveryAddress: { ...order.deliveryAddress } });
    },
    async listLines(orderId) {
      return (memory.lines.get(orderId) ?? []).map((line) => ({ ...line }));
    },
    async appendEvent(event) {
      memory.events.push({ ...event, detail: { ...event.detail } });
    },
    async listEvents(orderId) {
      return memory.events
        .filter((event) => event.orderId === orderId)
        .map((event) => ({ ...event, detail: { ...event.detail } }));
    },
    async recordStripeEvent(eventId, type) {
      if (memory.stripeEvents.has(eventId)) return false;
      memory.stripeEvents.set(eventId, type);
      return true;
    },
    async forgetStripeEvent(eventId) {
      memory.stripeEvents.delete(eventId);
    },
    async getChecks(orderId) {
      return { ...(memory.checks.get(orderId) ?? emptyChecks(orderId)) };
    },
    async saveChecks(checks) {
      memory.checks.set(checks.orderId, { ...checks });
    },
    async listOrders() {
      return [...memory.orders.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.ref.localeCompare(a.ref));
    },
    async listOrdersByEmail(email) {
      const presented = email.trim().toLowerCase();
      return [...memory.orders.values()]
        .filter((order) => order.customerEmail.trim().toLowerCase() === presented)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.ref.localeCompare(a.ref))
        .map((order) => ({ ...order, deliveryAddress: { ...order.deliveryAddress } }));
    },
    async insertReturn(row) {
      memory.returns.push({ ...row });
    },
    async listReturns(orderId) {
      return memory.returns.filter((row) => row.orderId === orderId).map((row) => ({ ...row }));
    },
    async saveReturn(row) {
      const index = memory.returns.findIndex((item) => item.id === row.id && item.orderId === row.orderId);
      if (index >= 0) memory.returns[index] = { ...row };
    },
  };
}

export function getOrderStore(): ShopOrderStore {
  if (usePostgres()) return createPgOrderStore();
  if ((getRuntimeEnv('NODE_ENV') ?? '') === 'production') {
    throw new Error('DATABASE_URL is required for shop orders');
  }
  return memoryStore();
}
