import { parseCsvObjects } from './csv';
import type { FeedRow } from './types';

const UNLIMITED_STOCK = 999999999;

function cents(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null;
  const value = Number(raw.replace(/[$,\s]/g, ''));
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

/** Normalise a SKU so feed, watchlist and approvals compare cleanly. */
export function normaliseSku(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

/** Parse the Dicker "Stock Availability CSV" text into normalised rows. */
export function parseDickerFeed(text: string): FeedRow[] {
  const out: FeedRow[] = [];
  for (const rec of parseCsvObjects(text)) {
    const sku = normaliseSku(rec.StockCode ?? '');
    if (!sku) continue;
    const issues: string[] = [];
    const rrpExCents = cents(rec.RRPEx);
    const dealerExCents = cents(rec.DealerEx);
    if (dealerExCents === null || dealerExCents === 0) issues.push('missing cost');
    if (rrpExCents === null || rrpExCents === 0) issues.push('missing RRP');
    const stockRaw = (rec.StockAvailable ?? '').trim();
    const stockNum = stockRaw === '' ? NaN : Number(stockRaw);
    const stockUnlimited = stockNum === UNLIMITED_STOCK;
    let stock: number | null = null;
    if (Number.isFinite(stockNum) && !stockUnlimited) stock = Math.max(0, Math.trunc(stockNum));
    if (!Number.isFinite(stockNum)) issues.push('missing stock');
    out.push({
      sku,
      vendor: (rec.Vendor ?? '').trim(),
      vendorSku: (rec.VendorStockCode ?? '').trim(),
      description: (rec.StockDescription ?? '').trim(),
      category: (rec.PrimaryCategory ?? '').trim(),
      subCategory: (rec.SecondaryCategory ?? '').trim(),
      rrpExCents: rrpExCents === 0 ? null : rrpExCents,
      dealerExCents: dealerExCents === 0 ? null : dealerExCents,
      stock,
      stockUnlimited,
      eta: (rec.ETA ?? '').trim(),
      status: (rec.Status ?? '').trim().toUpperCase(),
      type: (rec.Type ?? '').trim(),
      issues,
    });
  }
  return out;
}

export function indexBySku(rows: FeedRow[]): Map<string, FeedRow> {
  const map = new Map<string, FeedRow>();
  for (const row of rows) map.set(row.sku, row);
  return map;
}
