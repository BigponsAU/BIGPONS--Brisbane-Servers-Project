/**
 * Shop order tables on the existing Postgres database (DATABASE_URL / Hyperdrive).
 * Tables are created on the first shop call that needs them. This file does not
 * open an account, change a Cloudflare binding, or edit the auth tables.
 */
import type { Pool } from 'pg';
import { getSharedPool } from './pg-pool';
import type { OrderEvent, OrderLine, ShopOrder, ShopReturn, SupplierChecks } from '../shop/order-types';
import { emptyChecks } from '../shop/order-types';
import type { OrderState, PaymentRail, ShopItemType } from '../shop/order-types';

export const SHOP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shop_orders (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  delivery_address TEXT NOT NULL DEFAULT '{}',
  delivery_mode TEXT NOT NULL,
  payment_rail TEXT NOT NULL,
  total_inc_gst_cents INTEGER NOT NULL,
  gst_cents INTEGER NOT NULL,
  amount_due_cents INTEGER NOT NULL,
  deposit_cents INTEGER,
  created_at TEXT NOT NULL,
  quote_valid_until TEXT NOT NULL,
  link_token_hash TEXT NOT NULL,
  stripe_session_id TEXT,
  stripe_payment_intent_id TEXT,
  stripe_fee_cents INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  hardware BOOLEAN NOT NULL DEFAULT FALSE,
  pre_order BOOLEAN NOT NULL DEFAULT FALSE,
  individual_hardware BOOLEAN NOT NULL DEFAULT FALSE,
  delay_note TEXT NOT NULL DEFAULT '',
  eta_text TEXT NOT NULL DEFAULT '',
  tracking_carrier TEXT NOT NULL DEFAULT '',
  tracking_number TEXT NOT NULL DEFAULT '',
  availability_as_of TEXT
);
CREATE TABLE IF NOT EXISTS shop_order_lines (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  name_snapshot TEXT NOT NULL,
  qty INTEGER NOT NULL,
  unit_inc_gst_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_order_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  event TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS shop_stripe_events (
  event_id TEXT PRIMARY KEY,
  received_at TEXT NOT NULL,
  type TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_supplier_checks (
  order_id TEXT PRIMARY KEY,
  funds_cleared_at TEXT,
  funds_cleared_by TEXT,
  bank_reference TEXT,
  card_release_decision TEXT,
  card_release_at TEXT,
  limit_gate_balance_cents INTEGER,
  supplier_cost_ex_gst_cents INTEGER,
  cost_rechecked BOOLEAN NOT NULL DEFAULT FALSE,
  supplier_order_ref TEXT,
  supplier_invoice_due TEXT,
  placed_at TEXT,
  allocation_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  balance_cleared BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE IF NOT EXISTS shop_order_seq (
  year INTEGER PRIMARY KEY,
  last_value INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS shop_orders_email_idx ON shop_orders (customer_email);
CREATE INDEX IF NOT EXISTS shop_orders_payment_intent_idx ON shop_orders (stripe_payment_intent_id);
CREATE INDEX IF NOT EXISTS shop_order_lines_order_idx ON shop_order_lines (order_id);
CREATE INDEX IF NOT EXISTS shop_order_events_order_idx ON shop_order_events (order_id);
CREATE TABLE IF NOT EXISTS shop_returns (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES shop_orders(id),
  reason TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL,
  rma_number TEXT NOT NULL DEFAULT '',
  return_shipped BOOLEAN NOT NULL DEFAULT FALSE,
  credit_received BOOLEAN NOT NULL DEFAULT FALSE,
  remedy_done BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS shop_returns_order_idx ON shop_returns (order_id);
`;

let schemaReady: Promise<void> | null = null;

export async function ensureShopSchema(pool: Pool = getSharedPool()): Promise<void> {
  if (!schemaReady) {
    schemaReady = pool.query(SHOP_SCHEMA_SQL).then(() => undefined);
  }
  await schemaReady;
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function asNullable(value: unknown): string | null {
  if (value == null || value === '') return null;
  return String(value);
}

function asInt(value: unknown): number {
  return typeof value === 'number' ? value : Number(value);
}

function asBool(value: unknown): boolean {
  return value === true || value === 't' || value === 'true' || value === 1;
}

function parseJson(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value !== 'string' || !value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

function parseAddress(value: unknown): Record<string, string> {
  const record = parseJson(value);
  const address: Record<string, string> = {};
  for (const [key, item] of Object.entries(record)) {
    if (typeof item === 'string') address[key] = item;
  }
  return address;
}

export function rowToOrder(row: Record<string, unknown>): ShopOrder {
  return {
    id: asText(row.id),
    ref: asText(row.ref),
    state: asText(row.state) as OrderState,
    customerName: asText(row.customer_name),
    customerEmail: asText(row.customer_email),
    customerPhone: asText(row.customer_phone),
    deliveryAddress: parseAddress(row.delivery_address),
    deliveryMode: asText(row.delivery_mode) === 'pre_order' ? 'pre_order' : 'drop_ship',
    paymentRail: asText(row.payment_rail) as PaymentRail,
    totalIncGstCents: asInt(row.total_inc_gst_cents),
    gstCents: asInt(row.gst_cents),
    amountDueCents: asInt(row.amount_due_cents),
    depositCents: row.deposit_cents == null ? null : asInt(row.deposit_cents),
    createdAt: asText(row.created_at),
    quoteValidUntil: asText(row.quote_valid_until),
    linkTokenHash: asText(row.link_token_hash),
    stripeSessionId: asNullable(row.stripe_session_id),
    stripePaymentIntentId: asNullable(row.stripe_payment_intent_id),
    stripeFeeCents: row.stripe_fee_cents == null ? null : asInt(row.stripe_fee_cents),
    notes: asText(row.notes),
    hardware: asBool(row.hardware),
    preOrder: asBool(row.pre_order),
    individualHardware: asBool(row.individual_hardware),
    delayNote: asText(row.delay_note),
    etaText: asText(row.eta_text),
    trackingCarrier: asText(row.tracking_carrier),
    trackingNumber: asText(row.tracking_number),
    availabilityAsOf: asNullable(row.availability_as_of),
  };
}

export function rowToLine(row: Record<string, unknown>): OrderLine {
  return {
    id: asText(row.id),
    orderId: asText(row.order_id),
    itemType: asText(row.item_type) as ShopItemType,
    itemId: asText(row.item_id),
    nameSnapshot: asText(row.name_snapshot),
    qty: asInt(row.qty),
    unitIncGstCents: asInt(row.unit_inc_gst_cents),
  };
}

export function rowToEvent(row: Record<string, unknown>): OrderEvent {
  return {
    id: asText(row.id),
    orderId: asText(row.order_id),
    at: asText(row.at),
    actor: asText(row.actor),
    event: asText(row.event),
    detail: parseJson(row.detail),
  };
}

export function rowToChecks(row: Record<string, unknown> | undefined, orderId: string): SupplierChecks {
  if (!row) return emptyChecks(orderId);
  return {
    orderId,
    fundsClearedAt: asNullable(row.funds_cleared_at),
    fundsClearedBy: asNullable(row.funds_cleared_by),
    bankReference: asNullable(row.bank_reference),
    cardReleaseDecision: asNullable(row.card_release_decision),
    cardReleaseAt: asNullable(row.card_release_at),
    limitGateBalanceCents: row.limit_gate_balance_cents == null ? null : asInt(row.limit_gate_balance_cents),
    supplierCostExGstCents: row.supplier_cost_ex_gst_cents == null ? null : asInt(row.supplier_cost_ex_gst_cents),
    costRechecked: asBool(row.cost_rechecked),
    supplierOrderRef: asNullable(row.supplier_order_ref),
    supplierInvoiceDue: asNullable(row.supplier_invoice_due),
    placedAt: asNullable(row.placed_at),
    allocationConfirmed: asBool(row.allocation_confirmed),
    balanceCleared: asBool(row.balance_cleared),
  };
}

function rowToReturn(row: Record<string, unknown>): ShopReturn {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    reason: String(row.reason ?? ''),
    description: String(row.description ?? ''),
    createdAt: String(row.created_at ?? ''),
    status: String(row.status ?? ''),
    rmaNumber: String(row.rma_number ?? ''),
    returnShipped: asBool(row.return_shipped),
    creditReceived: asBool(row.credit_received),
    remedyDone: asBool(row.remedy_done),
  };
}

const ORDER_COLUMNS = `
  id, ref, state, customer_name, customer_email, customer_phone, delivery_address, delivery_mode,
  payment_rail, total_inc_gst_cents, gst_cents, amount_due_cents, deposit_cents, created_at,
  quote_valid_until, link_token_hash, stripe_session_id, stripe_payment_intent_id, stripe_fee_cents,
  notes, hardware, pre_order, individual_hardware, delay_note, eta_text, tracking_carrier,
  tracking_number, availability_as_of
`;

function orderValues(order: ShopOrder): unknown[] {
  return [
    order.id,
    order.ref,
    order.state,
    order.customerName,
    order.customerEmail,
    order.customerPhone,
    JSON.stringify(order.deliveryAddress),
    order.deliveryMode,
    order.paymentRail,
    order.totalIncGstCents,
    order.gstCents,
    order.amountDueCents,
    order.depositCents,
    order.createdAt,
    order.quoteValidUntil,
    order.linkTokenHash,
    order.stripeSessionId,
    order.stripePaymentIntentId,
    order.stripeFeeCents,
    order.notes,
    order.hardware,
    order.preOrder,
    order.individualHardware,
    order.delayNote,
    order.etaText,
    order.trackingCarrier,
    order.trackingNumber,
    order.availabilityAsOf,
  ];
}

export interface ShopOrderStore {
  ensure(): Promise<void>;
  nextRef(now: Date): Promise<string>;
  insertOrder(order: ShopOrder, lines: OrderLine[]): Promise<void>;
  getByRef(ref: string): Promise<ShopOrder | null>;
  getByPaymentIntent(paymentIntentId: string): Promise<ShopOrder | null>;
  saveOrder(order: ShopOrder): Promise<void>;
  listLines(orderId: string): Promise<OrderLine[]>;
  appendEvent(event: OrderEvent): Promise<void>;
  listEvents(orderId: string): Promise<OrderEvent[]>;
  recordStripeEvent(eventId: string, type: string, receivedAt: string): Promise<boolean>;
  forgetStripeEvent(eventId: string): Promise<void>;
  getChecks(orderId: string): Promise<SupplierChecks>;
  saveChecks(checks: SupplierChecks): Promise<void>;
  listOrders(): Promise<ShopOrder[]>;
  listOrdersByEmail(email: string): Promise<ShopOrder[]>;
  insertReturn(row: ShopReturn): Promise<void>;
  listReturns(orderId: string): Promise<ShopReturn[]>;
  saveReturn(row: ShopReturn): Promise<void>;
}

export function createPgOrderStore(pool: Pool = getSharedPool()): ShopOrderStore {
  return {
    async ensure() {
      await ensureShopSchema(pool);
    },
    async nextRef(now) {
      const year = now.getUTCFullYear();
      const result = await pool.query<{ last_value: number }>(
        `INSERT INTO shop_order_seq (year, last_value) VALUES ($1, 1)
         ON CONFLICT (year) DO UPDATE SET last_value = shop_order_seq.last_value + 1
         RETURNING last_value`,
        [year],
      );
      const value = result.rows[0]?.last_value ?? 1;
      return `BP-ORD-${year}-${String(value).padStart(4, '0')}`;
    },
    async insertOrder(order, lines) {
      await pool.query(
        `INSERT INTO shop_orders (${ORDER_COLUMNS}) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28
        )`,
        orderValues(order),
      );
      for (const line of lines) {
        await pool.query(
          `INSERT INTO shop_order_lines (id, order_id, item_type, item_id, name_snapshot, qty, unit_inc_gst_cents)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [line.id, line.orderId, line.itemType, line.itemId, line.nameSnapshot, line.qty, line.unitIncGstCents],
        );
      }
      await pool.query(
        `INSERT INTO shop_supplier_checks (order_id) VALUES ($1) ON CONFLICT (order_id) DO NOTHING`,
        [order.id],
      );
    },
    async getByRef(ref) {
      const result = await pool.query(`SELECT ${ORDER_COLUMNS} FROM shop_orders WHERE ref = $1`, [ref]);
      const row = result.rows[0] as Record<string, unknown> | undefined;
      return row ? rowToOrder(row) : null;
    },
    async getByPaymentIntent(paymentIntentId) {
      const result = await pool.query(
        `SELECT ${ORDER_COLUMNS} FROM shop_orders WHERE stripe_payment_intent_id = $1`,
        [paymentIntentId],
      );
      const row = result.rows[0] as Record<string, unknown> | undefined;
      return row ? rowToOrder(row) : null;
    },
    async saveOrder(order) {
      await pool.query(
        `UPDATE shop_orders SET
          state = $3,
          customer_name = $4,
          customer_email = $5,
          customer_phone = $6,
          delivery_address = $7,
          delivery_mode = $8,
          payment_rail = $9,
          total_inc_gst_cents = $10,
          gst_cents = $11,
          amount_due_cents = $12,
          deposit_cents = $13,
          created_at = $14,
          quote_valid_until = $15,
          link_token_hash = $16,
          stripe_session_id = $17,
          stripe_payment_intent_id = $18,
          stripe_fee_cents = $19,
          notes = $20,
          hardware = $21,
          pre_order = $22,
          individual_hardware = $23,
          delay_note = $24,
          eta_text = $25,
          tracking_carrier = $26,
          tracking_number = $27,
          availability_as_of = $28
        WHERE id = $1 AND ref = $2`,
        orderValues(order),
      );
    },
    async listLines(orderId) {
      const result = await pool.query(
        `SELECT id, order_id, item_type, item_id, name_snapshot, qty, unit_inc_gst_cents
         FROM shop_order_lines WHERE order_id = $1 ORDER BY id`,
        [orderId],
      );
      return result.rows.map((row) => rowToLine(row as Record<string, unknown>));
    },
    async appendEvent(event) {
      await pool.query(
        `INSERT INTO shop_order_events (id, order_id, at, actor, event, detail) VALUES ($1,$2,$3,$4,$5,$6)`,
        [event.id, event.orderId, event.at, event.actor, event.event, JSON.stringify(event.detail)],
      );
    },
    async listEvents(orderId) {
      const result = await pool.query(
        `SELECT id, order_id, at, actor, event, detail FROM shop_order_events WHERE order_id = $1 ORDER BY at, id`,
        [orderId],
      );
      return result.rows.map((row) => rowToEvent(row as Record<string, unknown>));
    },
    async recordStripeEvent(eventId, type, receivedAt) {
      const result = await pool.query(
        `INSERT INTO shop_stripe_events (event_id, received_at, type) VALUES ($1,$2,$3)
         ON CONFLICT (event_id) DO NOTHING`,
        [eventId, receivedAt, type],
      );
      return (result.rowCount ?? 0) > 0;
    },
    async forgetStripeEvent(eventId) {
      await pool.query(`DELETE FROM shop_stripe_events WHERE event_id = $1`, [eventId]);
    },
    async getChecks(orderId) {
      const result = await pool.query(`SELECT * FROM shop_supplier_checks WHERE order_id = $1`, [orderId]);
      return rowToChecks(result.rows[0] as Record<string, unknown> | undefined, orderId);
    },
    async saveChecks(checks) {
      await pool.query(
        `INSERT INTO shop_supplier_checks (
          order_id, funds_cleared_at, funds_cleared_by, bank_reference, card_release_decision,
          card_release_at, limit_gate_balance_cents, supplier_cost_ex_gst_cents, cost_rechecked,
          supplier_order_ref, supplier_invoice_due, placed_at, allocation_confirmed, balance_cleared
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        ON CONFLICT (order_id) DO UPDATE SET
          funds_cleared_at = EXCLUDED.funds_cleared_at,
          funds_cleared_by = EXCLUDED.funds_cleared_by,
          bank_reference = EXCLUDED.bank_reference,
          card_release_decision = EXCLUDED.card_release_decision,
          card_release_at = EXCLUDED.card_release_at,
          limit_gate_balance_cents = EXCLUDED.limit_gate_balance_cents,
          supplier_cost_ex_gst_cents = EXCLUDED.supplier_cost_ex_gst_cents,
          cost_rechecked = EXCLUDED.cost_rechecked,
          supplier_order_ref = EXCLUDED.supplier_order_ref,
          supplier_invoice_due = EXCLUDED.supplier_invoice_due,
          placed_at = EXCLUDED.placed_at,
          allocation_confirmed = EXCLUDED.allocation_confirmed,
          balance_cleared = EXCLUDED.balance_cleared`,
        [
          checks.orderId,
          checks.fundsClearedAt,
          checks.fundsClearedBy,
          checks.bankReference,
          checks.cardReleaseDecision,
          checks.cardReleaseAt,
          checks.limitGateBalanceCents,
          checks.supplierCostExGstCents,
          checks.costRechecked,
          checks.supplierOrderRef,
          checks.supplierInvoiceDue,
          checks.placedAt,
          checks.allocationConfirmed,
          checks.balanceCleared,
        ],
      );
    },
    async listOrders() {
      const result = await pool.query(`SELECT ${ORDER_COLUMNS} FROM shop_orders ORDER BY created_at DESC, ref DESC`);
      return result.rows.map((row) => rowToOrder(row as Record<string, unknown>));
    },
    async listOrdersByEmail(email) {
      const result = await pool.query(
        `SELECT ${ORDER_COLUMNS} FROM shop_orders WHERE lower(customer_email) = lower($1) ORDER BY created_at DESC, ref DESC`,
        [email.trim()],
      );
      return result.rows.map((row) => rowToOrder(row as Record<string, unknown>));
    },
    async insertReturn(row) {
      await pool.query(
        `INSERT INTO shop_returns (
          id, order_id, reason, description, created_at, status, rma_number, return_shipped, credit_received, remedy_done
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [row.id, row.orderId, row.reason, row.description, row.createdAt, row.status, row.rmaNumber, row.returnShipped, row.creditReceived, row.remedyDone],
      );
    },
    async listReturns(orderId) {
      const result = await pool.query(
        `SELECT id, order_id, reason, description, created_at, status, rma_number, return_shipped, credit_received, remedy_done
         FROM shop_returns WHERE order_id = $1 ORDER BY created_at, id`,
        [orderId],
      );
      return result.rows.map((row) => rowToReturn(row as Record<string, unknown>));
    },
    async saveReturn(row) {
      await pool.query(
        `UPDATE shop_returns SET
          reason = $2,
          description = $3,
          status = $4,
          rma_number = $5,
          return_shipped = $6,
          credit_received = $7,
          remedy_done = $8
        WHERE id = $1 AND order_id = $9`,
        [row.id, row.reason, row.description, row.status, row.rmaNumber, row.returnShipped, row.creditReceived, row.remedyDone, row.orderId],
      );
    },
  };
}
