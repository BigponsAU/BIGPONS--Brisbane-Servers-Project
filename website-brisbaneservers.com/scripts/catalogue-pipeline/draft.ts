import { toCsv, parseCsvObjects } from './csv';
import { indexBySku, normaliseSku } from './feed';
import { priceLine } from './pricing';
import { classify, DEFAULT_POLICY, validateApproval, type ReviewPolicy } from './review';
import {
  DEFAULT_SETTINGS,
  type Approval,
  type DraftRow,
  type FeedRow,
  type Flag,
  type MarketPrice,
  type PreviousApproved,
  type PricingSettings,
  type WatchEntry,
} from './types';

/** The curated range: only these are ever priced. Everything else in the feed is ignored. */
export interface CuratedRange {
  /** Dicker PrimaryCategory values (upper case) eligible for new-SKU discovery. */
  discoverCategories: string[];
  /** Shop category slug for each discoverable Dicker PrimaryCategory. */
  categoryMap: Record<string, string>;
  /** Vendors eligible for discovery (upper case). Empty means any vendor in those categories. */
  discoverVendors: string[];
  minStock: number;
  maxNewPerRun: number;
  maxRrpExCents: number;
}

export interface DraftOptions {
  settings?: PricingSettings;
  policy?: ReviewPolicy;
  previous?: PreviousApproved[];
  market?: MarketPrice[];
  range?: CuratedRange;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function marketRange(market: MarketPrice[], sku: string): { low: number | null; median: number | null; high: number | null } {
  const values = market.filter((m) => m.sku === sku).map((m) => m.priceIncCents);
  if (values.length === 0) return { low: null, median: null, high: null };
  return { low: Math.min(...values), median: median(values), high: Math.max(...values) };
}

function buildRow(
  entry: WatchEntry,
  feed: FeedRow | undefined,
  prev: PreviousApproved | undefined,
  market: MarketPrice[],
  s: PricingSettings,
  policy: ReviewPolicy,
): DraftRow {
  const flags: Flag[] = [];
  const range = marketRange(market, normaliseSku(entry.sku));
  const base: DraftRow = {
    id: entry.id,
    sku: normaliseSku(entry.sku),
    title: entry.title,
    mpn: entry.mpn ?? feed?.vendorSku ?? '',
    brand: entry.brand,
    category: entry.category,
    featured: entry.featured,
    costExCents: feed?.dealerExCents ?? null,
    freightExCents: entry.freightExCents,
    rrpExCents: feed?.rrpExCents ?? null,
    stock: feed?.stock ?? null,
    price: null,
    previous: prev ?? null,
    priceChangePct: null,
    costChangePct: null,
    marketLowIncCents: range.low,
    marketMedianIncCents: range.median,
    marketHighIncCents: range.high,
    flags,
    disposition: 'EXCLUDED',
  };
  if (!feed) {
    flags.push('NOT_IN_FEED');
    base.disposition = classify(flags);
    return base;
  }
  if (feed.status !== 'A') flags.push('DISCONTINUED');
  const minStock = entry.minStock ?? 1;
  if (!feed.stockUnlimited && (feed.stock ?? 0) < minStock) flags.push('OUT_OF_STOCK');
  else if (!feed.stockUnlimited && (feed.stock ?? 0) < policy.lowStock) flags.push('LOW_STOCK');
  if (feed.issues.some((issue) => issue === 'missing cost' || issue === 'missing RRP')) flags.push('MISSING_DATA');
  const price = priceLine({
    costExCents: feed.dealerExCents,
    freightExCents: entry.freightExCents,
    rrpExCents: feed.rrpExCents,
    marketHighIncCents: range.high,
  }, s);
  base.price = price;
  if (price.gate === 'BELOW_FLOOR') flags.push('BELOW_FLOOR');
  if (price.gate === 'QUOTE_ONLY') flags.push('QUOTE_ONLY');
  if (price.gate === 'NO_MARKET') flags.push('NO_MARKET');
  if (price.cappedByRrp) flags.push('OVER_RRP_CAPPED');
  if (price.minQtyForGpFloor > 1) flags.push('MIN_QTY_FOR_GP');
  if (prev && price.proposedIncCents) {
    base.priceChangePct = (price.proposedIncCents - prev.priceIncCents) / prev.priceIncCents;
    if (Math.abs(base.priceChangePct) > policy.maxPriceChangePct) flags.push('PRICE_CHANGE_OVER_X');
    if (prev.costExCents && feed.dealerExCents) {
      base.costChangePct = (feed.dealerExCents - prev.costExCents) / prev.costExCents;
      if (Math.abs(base.costChangePct) > policy.maxCostChangePct) flags.push('COST_JUMP');
    }
  } else if (!prev) {
    flags.push('NEW_SKU');
  }
  // ABOVE_MARKET is a policy breach: a proposed price above the observed market high.
  // The default policy prices at the market high, so this should not fire on a normal draft.
  if (range.high && price.proposedIncCents && price.proposedIncCents > range.high) {
    flags.push('ABOVE_MARKET');
  }
  base.disposition = classify([...new Set(flags)]);
  base.flags = [...new Set(flags)];
  return base;
}

/** Find new SKUs inside the curated range. They always land in the review queue. */
export function discoverNewSkus(
  feed: FeedRow[],
  known: Set<string>,
  range: CuratedRange,
  s: PricingSettings,
): WatchEntry[] {
  const cats = new Set(range.discoverCategories.map((c) => c.toUpperCase()));
  const vendors = new Set(range.discoverVendors.map((v) => v.toUpperCase()));
  const found: { entry: WatchEntry; margin: number }[] = [];
  for (const row of feed) {
    if (known.has(row.sku) || row.status !== 'A' || row.type !== 'StockedItem') continue;
    if (!cats.has(row.category.toUpperCase())) continue;
    if (vendors.size > 0 && !vendors.has(row.vendor.toUpperCase())) continue;
    if (row.stockUnlimited || (row.stock ?? 0) < range.minStock) continue;
    if (!row.dealerExCents || !row.rrpExCents || row.rrpExCents > range.maxRrpExCents) continue;
    // Discovery does not need market data yet. A line is a candidate if it can
    // hold the 10% floor at or below RRP; a person then adds market prices.
    const price = priceLine({ costExCents: row.dealerExCents, rrpExCents: row.rrpExCents }, s);
    if (price.gate === 'NO_DATA' || !price.floorIncCents) continue;
    if (price.ceilingIncCents !== null && price.ceilingIncCents < price.floorIncCents) continue;
    found.push({
      margin: price.ceilingIncCents != null ? price.ceilingIncCents - price.floorIncCents : 0,
      entry: {
        id: `new-${row.sku.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        sku: row.sku,
        title: '(write own title)',
        mpn: row.vendorSku,
        category: range.categoryMap[row.category.toUpperCase()] ?? 'uncategorised',
        brand: row.vendor,
        featured: false,
        freightExCents: 0,
      },
    });
  }
  return found
    .sort((a, b) => b.margin - a.margin || a.entry.sku.localeCompare(b.entry.sku))
    .slice(0, range.maxNewPerRun)
    .map((item) => item.entry);
}

export function buildDraft(feed: FeedRow[], watch: WatchEntry[], options: DraftOptions = {}): DraftRow[] {
  const s = options.settings ?? DEFAULT_SETTINGS;
  const policy = options.policy ?? DEFAULT_POLICY;
  const index = indexBySku(feed);
  const prevById = new Map((options.previous ?? []).map((p) => [p.id, p]));
  const market = options.market ?? [];
  const rows = watch.map((entry) => buildRow(entry, index.get(normaliseSku(entry.sku)), prevById.get(entry.id), market, s, policy));
  if (options.range) {
    const known = new Set(watch.map((entry) => normaliseSku(entry.sku)));
    for (const entry of discoverNewSkus(feed, known, options.range, s)) {
      const row = buildRow(entry, index.get(entry.sku), undefined, market, s, policy);
      // New SKUs always need a human to write a title and approve.
      if (!row.flags.includes('NEW_SKU')) row.flags.push('NEW_SKU');
      row.disposition = row.flags.some((flag) => ['DISCONTINUED', 'OUT_OF_STOCK', 'NOT_IN_FEED'].includes(flag)) ? 'HOLD' : 'REVIEW';
      rows.push(row);
    }
  }
  return rows;
}

const REVIEW_HEADER = [
  'id', 'sku', 'title', 'brand', 'category', 'disposition', 'flags',
  'cost_ex_PRIVATE', 'rrp_ex', 'proposed_inc', 'floor_inc', 'margin_pct', 'gp', 'min_qty_for_gp', 'prev_inc',
  'price_change_pct', 'market_low_inc', 'market_median_inc', 'market_high_inc', 'stock_PRIVATE', 'approve_YN', 'approved_inc', 'initials',
];

const dollars = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2));

/** Private review sheet. Contains cost and stock. Never commit it. */
export function toReviewCsv(rows: DraftRow[]): string {
  const body = rows
    .filter((row) => row.disposition === 'REVIEW' || row.disposition === 'HOLD')
    .map((row) => [
      row.id, row.sku, row.title, row.brand, row.category, row.disposition, row.flags.join(' '),
      dollars(row.costExCents), dollars(row.rrpExCents), dollars(row.price?.proposedIncCents ?? null),
      dollars(row.price?.floorIncCents ?? null),
      row.price?.marginAtProposed != null ? (row.price.marginAtProposed * 100).toFixed(1) : '',
      dollars(row.price?.gpAtProposedCents ?? null), row.price?.minQtyForGpFloor ?? '', dollars(row.previous?.priceIncCents ?? null),
      row.priceChangePct != null ? (row.priceChangePct * 100).toFixed(1) : '',
      dollars(row.marketLowIncCents), dollars(row.marketMedianIncCents), dollars(row.marketHighIncCents),
      row.stock ?? '', '', '', '',
    ]);
  return toCsv(REVIEW_HEADER, body);
}

/** Read the reviewed sheet back. Rows marked Y become manual approvals. */
export function readReviewed(
  text: string,
  rows: DraftRow[],
  approvedOn: string,
  s: PricingSettings = DEFAULT_SETTINGS,
): { approvals: Approval[]; errors: string[] } {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const approvals: Approval[] = [];
  const errors: string[] = [];
  for (const rec of parseCsvObjects(text)) {
    if ((rec.approve_YN ?? '').toUpperCase() !== 'Y') continue;
    const row = byId.get(rec.id);
    if (!row) {
      errors.push(`${rec.id}: not in this draft`);
      continue;
    }
    const raw = rec.approved_inc || rec.proposed_inc;
    const cents = Math.round(Number(raw) * 100);
    const problems = validateApproval(row, cents, s);
    if (!rec.initials) problems.push('initials missing');
    if (problems.length) {
      errors.push(`${rec.id}: ${problems.join('; ')}`);
      continue;
    }
    approvals.push({ id: row.id, priceIncCents: cents, approvedOn, basis: 'MANUAL', by: rec.initials });
  }
  return { approvals, errors };
}
