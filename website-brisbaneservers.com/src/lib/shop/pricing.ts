import { bundles } from '../../data/shop/bundles';
import { PRICES_APPROVED, prices, type PriceEntry } from '../../data/shop/prices';
import { products } from '../../data/shop/products';
import { services } from '../../data/shop/services';
import type { Bundle, Product, ServiceAddOn } from '../../data/shop/types';
import { gstIncludedCents } from './money';
import { getRuntimeEnv } from '../../utils/runtime-env';

const HARDWARE_CATEGORIES = new Set(['networking', 'storage', 'business-notebooks']);

export function isHardwareCategory(category: string): boolean {
  return HARDWARE_CATEGORIES.has(category);
}

export interface PriceCatalog {
  pricesApproved: boolean;
  prices: Record<string, PriceEntry>;
  products: Product[];
  bundles: Bundle[];
  services: ServiceAddOn[];
}

export interface PriceLineRequest {
  id: string;
  qty: number;
  addOnIds?: string[];
  /** Ignored. Clients cannot set the price. */
  priceIncGstCents?: number;
}

export interface PricedLine {
  itemType: 'product' | 'bundle' | 'service';
  itemId: string;
  name: string;
  qty: number;
  unitIncGstCents: number;
  lineIncGstCents: number;
}

export interface PricedOrder {
  lines: PricedLine[];
  totalIncGstCents: number;
  gstCents: number;
  amountDueCents: number;
  depositCents: number | null;
  hardware: boolean;
  preOrder: boolean;
  individualHardware: boolean;
  deliveryMode: 'drop_ship' | 'pre_order';
  validDays: number;
}

export type PriceResult =
  | { ok: true; value: PricedOrder }
  | { ok: false; code: string; error: string };

let catalogOverride: PriceCatalog | null = null;

export function livePriceCatalog(): PriceCatalog {
  return {
    pricesApproved: PRICES_APPROVED,
    prices,
    products,
    bundles,
    services,
  };
}

/** Test-only. Refuses in production so a preview cannot swap the price table. */
export function usePriceCatalogForTests(catalog: PriceCatalog | null): void {
  if ((getRuntimeEnv('NODE_ENV') ?? '') === 'production') {
    throw new Error('Test catalogue is not available in production');
  }
  catalogOverride = catalog;
}

export function getPriceCatalog(): PriceCatalog {
  return catalogOverride ?? livePriceCatalog();
}

function fail(code: string, error: string): PriceResult {
  return { ok: false, code, error };
}

function approvedUnit(catalog: PriceCatalog, id: string): { ok: true; cents: number; validDays: number } | { ok: false; code: string; error: string } {
  const entry = catalog.prices[id];
  if (!entry || entry.priceIncGstCents === null || !entry.approvedOn) {
    return { ok: false, code: 'PRICE_MISSING', error: 'This item has no approved price.' };
  }
  return { ok: true, cents: entry.priceIncGstCents, validDays: entry.validDays };
}

function productById(catalog: PriceCatalog, id: string): Product | undefined {
  return catalog.products.find((product) => product.id === id);
}

function bundleById(catalog: PriceCatalog, id: string): Bundle | undefined {
  return catalog.bundles.find((bundle) => bundle.id === id);
}

function serviceById(catalog: PriceCatalog, id: string): ServiceAddOn | undefined {
  return catalog.services.find((service) => service.id === id);
}

/**
 * Prices come only from the catalogue passed in (the live table by default).
 * Any price on the request is ignored. There is no fee line.
 */
export function priceOrder(requests: PriceLineRequest[], catalog: PriceCatalog = getPriceCatalog()): PriceResult {
  if (!catalog.pricesApproved) {
    return fail('PRICES_NOT_APPROVED', 'Prices are not approved.');
  }
  if (!Array.isArray(requests) || requests.length === 0) {
    return fail('LINES_REQUIRED', 'Choose at least one item.');
  }
  if (requests.length > 20) {
    return fail('TOO_MANY_LINES', 'Too many items.');
  }

  const seen = new Set<string>();
  const lines: PricedLine[] = [];
  let hardware = false;
  let individualHardware = false;
  let preOrder = false;
  let validDays = 7;
  let depositPercent: number | null = null;

  for (const request of requests) {
    const id = typeof request?.id === 'string' ? request.id.trim() : '';
    const qty = request?.qty;
    if (!id || seen.has(id)) {
      return fail(id && seen.has(id) ? 'DUPLICATE_LINE' : 'LINES_REQUIRED', 'Check the items and try again.');
    }
    seen.add(id);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return fail('BAD_QTY', 'Quantity must be a whole number from 1 to 99.');
    }

    const bundle = bundleById(catalog, id);
    const product = bundle ? undefined : productById(catalog, id);
    const service = bundle || product ? undefined : serviceById(catalog, id);
    if (!bundle && !product && !service) {
      return fail('UNKNOWN_ITEM', 'That item is not in the catalogue.');
    }

    if (bundle?.placeholder || product?.placeholder) {
      return fail('PLACEHOLDER', 'This item is an example and is not for sale.');
    }
    if (bundle) {
      for (const included of bundle.includes) {
        const part = productById(catalog, included.productId);
        if (!part) return fail('UNKNOWN_ITEM', 'That item is not in the catalogue.');
        if (part.placeholder) return fail('PLACEHOLDER', 'This item is an example and is not for sale.');
        if (part.freight === 'quoted') {
          return fail('FREIGHT_QUOTED', 'Delivery for this item is quoted separately.');
        }
        if (isHardwareCategory(part.category)) hardware = true;
      }
    }
    if (product) {
      if (product.freight === 'quoted') {
        return fail('FREIGHT_QUOTED', 'Delivery for this item is quoted separately.');
      }
      if (isHardwareCategory(product.category)) {
        hardware = true;
        individualHardware = true;
      }
    }

    const unit = approvedUnit(catalog, id);
    if (!unit.ok) return unit;
    validDays = Math.min(validDays, unit.validDays);
    lines.push({
      itemType: bundle ? 'bundle' : product ? 'product' : 'service',
      itemId: id,
      name: bundle?.name ?? product?.name ?? service?.name ?? id,
      qty,
      unitIncGstCents: unit.cents,
      lineIncGstCents: unit.cents * qty,
    });

    if ((bundle?.deliveryMode ?? product?.deliveryMode) === 'pre_order') {
      preOrder = true;
      if (bundle) {
        if (depositPercent !== null && depositPercent !== bundle.depositPercent) {
          return fail('DEPOSIT_MISMATCH', 'These pre-order items do not share one deposit rate.');
        }
        depositPercent = bundle.depositPercent ?? null;
      }
    }

    const addOnIds = Array.isArray(request.addOnIds) ? request.addOnIds : [];
    for (const addOnId of addOnIds) {
      if (typeof addOnId !== 'string' || !addOnId.trim()) {
        return fail('UNKNOWN_ADD_ON', 'That add-on is not available.');
      }
      const addOn = serviceById(catalog, addOnId);
      if (!addOn) return fail('UNKNOWN_ADD_ON', 'That add-on is not available.');
      if (bundle) {
        const allowed = bundle.services.some((row) => row.serviceId === addOnId && row.optional);
        if (!allowed) return fail('UNKNOWN_ADD_ON', 'That add-on is not available on this bundle.');
      }
      const addOnUnit = approvedUnit(catalog, addOnId);
      if (!addOnUnit.ok) return addOnUnit;
      validDays = Math.min(validDays, addOnUnit.validDays);
      lines.push({
        itemType: 'service',
        itemId: addOnId,
        name: addOn.name,
        qty,
        unitIncGstCents: addOnUnit.cents,
        lineIncGstCents: addOnUnit.cents * qty,
      });
    }
  }

  const totalIncGstCents = lines.reduce((sum, line) => sum + line.lineIncGstCents, 0);
  const gstCents = gstIncludedCents(totalIncGstCents);
  let depositCents: number | null = null;
  let amountDueCents = totalIncGstCents;
  if (preOrder) {
    if (depositPercent === null || depositPercent < 20 || depositPercent > 30) {
      return fail('DEPOSIT_NOT_SET', 'This pre-order has no deposit rate set.');
    }
    depositCents = Math.round((totalIncGstCents * depositPercent) / 100);
    amountDueCents = depositCents;
  }

  return {
    ok: true,
    value: {
      lines,
      totalIncGstCents,
      gstCents,
      amountDueCents,
      depositCents,
      hardware,
      preOrder,
      individualHardware,
      deliveryMode: preOrder ? 'pre_order' : 'drop_ship',
      validDays,
    },
  };
}
