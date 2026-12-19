import { chunkRows } from '../engine/feed';
import { assertNoCostFields } from '../engine/customer-facing';
import type { FeedRow } from '../engine/types';
import {
  candidateFromRow,
  SHOP_CATEGORIES,
  type RankedCandidate,
  type ShopCategoryName,
} from './score';

export interface CustomerFacingRankedItem {
  rank: number;
  title: string;
  brand: string;
  shopCategory: string;
  subcategory: string;
  score: number;
  priceAudIncGst: null;
  priceStatus: 'unapproved_placeholder';
  sourceType: 'catalogue_item' | 'curated_bundle';
}

export interface RankState {
  byCategory: Record<ShopCategoryName, RankedCandidate[]>;
}

export function createRankState(): RankState {
  return {
    byCategory: {
      Networking: [],
      Storage: [],
      'Business Notebooks': [],
      'Software and Licensing': [],
      Bundles: [],
    },
  };
}

export function ingestRankChunk(state: RankState, rows: FeedRow[], weeklyCodes?: Set<string>): RankState {
  for (const row of rows) {
    const candidate = candidateFromRow(row, weeklyCodes);
    if (!candidate) continue;
    state.byCategory[candidate.shopCategory].push(candidate);
  }
  return state;
}

export function addCuratedBundles(
  state: RankState,
  bundles: Array<{ id: string; name: string }>,
): RankState {
  for (const bundle of bundles) {
    state.byCategory.Bundles.push({
      shopCategory: 'Bundles',
      subcategory: 'bigpons-installed-packs',
      brand: 'BIGPONS',
      title: bundle.name,
      score: 96,
      stockScore: 20,
      dedupKey: `Bundles|BIGPONS|${bundle.id}`,
    });
  }
  return state;
}

export function finishRanking(state: RankState, topN = 48): Record<string, CustomerFacingRankedItem[]> {
  const categories: Record<string, CustomerFacingRankedItem[]> = {};
  for (const category of SHOP_CATEGORIES) {
    const sorted = [...state.byCategory[category]].sort(
      (a, b) => b.score - a.score || b.stockScore - a.stockScore || a.brand.localeCompare(b.brand) || a.title.localeCompare(b.title),
    );
    const seen = new Set<string>();
    const unique: RankedCandidate[] = [];
    for (const item of sorted) {
      if (seen.has(item.dedupKey)) continue;
      seen.add(item.dedupKey);
      unique.push(item);
    }
    categories[category] = unique.slice(0, topN).map((item, index) => ({
      rank: index + 1,
      title: item.title,
      brand: item.brand,
      shopCategory: item.shopCategory,
      subcategory: item.subcategory,
      score: item.score,
      priceAudIncGst: null,
      priceStatus: 'unapproved_placeholder',
      sourceType: item.subcategory === 'bigpons-installed-packs' ? 'curated_bundle' : 'catalogue_item',
    }));
  }
  assertNoCostFields(categories);
  return categories;
}

/** Rank a feed in small chunks. Each chunk can run in its own Worker invocation. */
export function rankFeedInChunks(
  rows: FeedRow[],
  options: { chunkSize?: number; topN?: number; weeklyCodes?: Set<string>; bundles?: Array<{ id: string; name: string }> } = {},
): Record<string, CustomerFacingRankedItem[]> {
  const state = createRankState();
  for (const chunk of chunkRows(rows, options.chunkSize ?? 250)) {
    ingestRankChunk(state, chunk, options.weeklyCodes);
  }
  if (options.bundles) addCuratedBundles(state, options.bundles);
  return finishRanking(state, options.topN ?? 48);
}
