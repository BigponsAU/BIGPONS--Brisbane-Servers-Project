import rankedJson from '../../../data/shop/ranked-catalogue-customer-facing.json';

export interface RankedListing {
  rank: number;
  title: string;
  brand: string;
  shopCategory: string;
  subcategory: string;
  score: number;
  priceAudIncGst: number | null;
  priceStatus: string;
  sourceType: string;
}

export interface RankedCatalogue {
  status: string;
  note: string;
  categories: Record<string, RankedListing[]>;
}

const CATEGORY_SLUG: Record<string, string> = {
  Networking: 'networking',
  Storage: 'storage',
  'Business Notebooks': 'business-notebooks',
  'Software and Licensing': 'software-and-licensing',
  Bundles: 'bundles',
};

const rankedCatalogue = rankedJson as RankedCatalogue;

export function rankedCategoryName(slug: string): string | null {
  return Object.entries(CATEGORY_SLUG).find(([, value]) => value === slug)?.[0] ?? null;
}

/** Category listings ordered by the precomputed attractiveness rank. */
export function rankedListingsForCategory(slug: string): RankedListing[] {
  const name = rankedCategoryName(slug);
  if (!name) return [];
  const rows = rankedCatalogue.categories[name] ?? [];
  return [...rows].sort((a, b) => a.rank - b.rank || b.score - a.score);
}

export function rankedBundleListings(): RankedListing[] {
  return rankedListingsForCategory('bundles');
}

export function rankedCatalogueStatus(): string {
  return rankedCatalogue.status;
}
