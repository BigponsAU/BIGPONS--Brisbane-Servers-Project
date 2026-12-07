import {
  DEFAULT_SETTINGS,
  type Approval,
  type DraftRow,
  type Flag,
  type Disposition,
  type PricingSettings,
} from './types';
import { priceLine } from './pricing';

export interface ReviewPolicy {
  /** Sell price move vs the last approved price that forces review. */
  maxPriceChangePct: number;
  /** Cost move vs the last approved cost that forces review. */
  maxCostChangePct: number;
  /** Proposed price above market median by more than this forces review. */
  maxAboveMarketPct: number;
  /** Below this stock the row is flagged LOW_STOCK (informational). */
  lowStock: number;
}

export const DEFAULT_POLICY: ReviewPolicy = {
  maxPriceChangePct: 0.05,
  maxCostChangePct: 0.03,
  maxAboveMarketPct: 0.1,
  lowStock: 3,
};

/** Flags that always send a row to the review queue. */
export const REVIEW_FLAGS: Flag[] = [
  'MISSING_DATA',
  'BELOW_FLOOR',
  'QUOTE_ONLY',
  'NO_MARKET',
  'OVER_RRP_CAPPED',
  'PRICE_CHANGE_OVER_X',
  'COST_JUMP',
  'NEW_SKU',
  'ABOVE_MARKET',
];

/** Flags that bulk approval will never clear. A person must decide these one by one. */
export const HARD_FLAGS: Flag[] = ['MISSING_DATA', 'BELOW_FLOOR'];

/** Flags that put the row on hold with no human action. It returns when the feed does. */
export const HOLD_FLAGS: Flag[] = ['NOT_IN_FEED', 'DISCONTINUED', 'OUT_OF_STOCK'];

/** Informational flags. They never block anything and never need a decision. */
export const INFO_FLAGS: Flag[] = ['LOW_STOCK', 'MIN_QTY_FOR_GP'];

export function classify(flags: Flag[]): Disposition {
  if (flags.some((flag) => HOLD_FLAGS.includes(flag))) return 'HOLD';
  if (flags.some((flag) => REVIEW_FLAGS.includes(flag))) return 'REVIEW';
  return 'AUTO';
}

export function autoApprovals(rows: DraftRow[], approvedOn: string, by = 'rules'): Approval[] {
  return rows
    .filter((row) => row.disposition === 'AUTO' && row.price?.proposedIncCents)
    .map((row) => ({
      id: row.id,
      priceIncCents: row.price!.proposedIncCents!,
      approvedOn,
      basis: 'AUTO_RULE' as const,
      by,
    }));
}

export interface BulkFilter {
  category?: string;
  brand?: string;
  /** Only rows whose flags are all inside this list are approved. */
  onlyFlags?: Flag[];
  ids?: string[];
}

export function bulkApprove(
  rows: DraftRow[],
  filter: BulkFilter,
  approvedOn: string,
  by: string,
): { approvals: Approval[]; skipped: { id: string; reason: string }[] } {
  const approvals: Approval[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const row of rows) {
    if (row.disposition !== 'REVIEW') continue;
    if (filter.category && row.category !== filter.category) continue;
    if (filter.brand && row.brand.toLowerCase() !== filter.brand.toLowerCase()) continue;
    if (filter.ids && !filter.ids.includes(row.id)) continue;
    const hard = row.flags.find((flag) => HARD_FLAGS.includes(flag));
    if (hard) {
      skipped.push({ id: row.id, reason: `${hard} needs a decision on its own` });
      continue;
    }
    if (filter.onlyFlags) {
      const outside = row.flags.find((flag) => !INFO_FLAGS.includes(flag) && !filter.onlyFlags!.includes(flag));
      if (outside) {
        skipped.push({ id: row.id, reason: `${outside} is outside this bulk approval` });
        continue;
      }
    }
    if (!row.price?.proposedIncCents) {
      skipped.push({ id: row.id, reason: 'no proposed price' });
      continue;
    }
    approvals.push({ id: row.id, priceIncCents: row.price.proposedIncCents, approvedOn, basis: 'BULK', by });
  }
  return { approvals, skipped };
}

/** Problems with a manually chosen price. Empty means it is allowed. */
export function validateApproval(row: DraftRow, priceIncCents: number, s: PricingSettings = DEFAULT_SETTINGS): string[] {
  const problems: string[] = [];
  if (!row.price) return ['no price data'];
  if (!Number.isInteger(priceIncCents) || priceIncCents <= 0) problems.push('price must be a positive whole number of cents');
  if (row.price.ceilingIncCents !== null && priceIncCents > row.price.ceilingIncCents) {
    problems.push('price is above RRP');
  }
  if (priceIncCents < row.price.floorIncCents) problems.push('price is below the margin floor');
  if (row.costExCents !== null) {
    const check = priceLine({ costExCents: row.costExCents, freightExCents: row.freightExCents, rrpExCents: row.rrpExCents }, s);
    if (check.gate === 'NO_DATA') problems.push('no cost data');
  }
  return problems;
}

export interface QueueSummary {
  total: number;
  auto: number;
  review: number;
  hold: number;
  excluded: number;
  byFlag: Partial<Record<Flag, number>>;
  byCategory: Record<string, { review: number; auto: number }>;
}

export function summarise(rows: DraftRow[]): QueueSummary {
  const summary: QueueSummary = { total: rows.length, auto: 0, review: 0, hold: 0, excluded: 0, byFlag: {}, byCategory: {} };
  for (const row of rows) {
    if (row.disposition === 'AUTO') summary.auto += 1;
    else if (row.disposition === 'REVIEW') summary.review += 1;
    else if (row.disposition === 'HOLD') summary.hold += 1;
    else summary.excluded += 1;
    for (const flag of row.flags) summary.byFlag[flag] = (summary.byFlag[flag] ?? 0) + 1;
    const cat = (summary.byCategory[row.category] ??= { review: 0, auto: 0 });
    if (row.disposition === 'REVIEW') cat.review += 1;
    if (row.disposition === 'AUTO') cat.auto += 1;
  }
  return summary;
}
