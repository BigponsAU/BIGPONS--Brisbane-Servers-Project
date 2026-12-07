import {
  FEATURED_APPROVED,
  FEATURED_ROTATION_DAYS,
  FEATURED_SLOTS,
  featuredPool,
  type FeaturedItem,
} from '../../data/shop/featured';
import { getDisplayPrice } from '../../data/shop/prices';

const BRISBANE_OFFSET_MS = 10 * 60 * 60 * 1000; // UTC+10, no daylight saving

/** Whole rotation periods counted in Brisbane time. Weekly periods start on Monday. */
export function rotationIndex(now: Date, days: number = FEATURED_ROTATION_DAYS): number {
  const epochDay = Math.floor((now.getTime() + BRISBANE_OFFSET_MS) / 86_400_000);
  const FIRST_MONDAY = 4; // 5 Jan 1970
  return Math.floor((epochDay - FIRST_MONDAY) / days);
}

/**
 * Rotate through a pool: each period shows the next `slots` items, wrapping at the end.
 * Same date gives the same answer, so a rebuild never reshuffles mid-week.
 */
export function selectRotation<T>(pool: T[], now: Date, slots: number = FEATURED_SLOTS, days: number = FEATURED_ROTATION_DAYS): T[] {
  if (pool.length === 0 || slots <= 0) return [];
  const count = Math.min(slots, pool.length);
  const start = (rotationIndex(now, days) * count) % pool.length;
  return Array.from({ length: count }, (_, i) => pool[(start + i) % pool.length]);
}

/** An item can show only when approved, and priced items need an approved price. */
export function isFeaturedEligible(item: FeaturedItem, priceLabel: (id: string) => string = getDisplayPrice): boolean {
  if (!item.approvedOn) return false;
  if (item.listing === 'quote_only') return true;
  return priceLabel(item.id) !== 'Quote on request';
}

export function getFeaturedNow(now: Date = new Date()): FeaturedItem[] {
  if (!FEATURED_APPROVED) return [];
  return selectRotation(featuredPool.filter((item) => isFeaturedEligible(item)), now);
}

/** Build-time checks for the pool. Returns problems; empty means fine. */
export function checkFeaturedPool(
  pool: FeaturedItem[],
  priceIds: Set<string>,
  approved: boolean,
  pricesApproved: boolean,
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const item of pool) {
    if (seen.has(item.id)) problems.push(`${item.id}: duplicate id`);
    seen.add(item.id);
    if (!priceIds.has(item.id)) problems.push(`${item.id}: no entry in prices.ts`);
    if (item.approvedOn && !/^\d{4}-\d{2}-\d{2}$/.test(item.approvedOn)) problems.push(`${item.id}: approvedOn must be YYYY-MM-DD`);
    if (item.approvedOn && !approved) problems.push(`${item.id}: approved while FEATURED_APPROVED is false`);
    if (item.approvedOn && item.listing === 'priced' && !pricesApproved) {
      problems.push(`${item.id}: priced item approved while PRICES_APPROVED is false`);
    }
  }
  return problems;
}
