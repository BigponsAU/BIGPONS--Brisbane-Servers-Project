import { productsInCategory, type PublicShopItem } from '../../data/shop/catalogue';
import { products } from '../../data/shop/products';
import { categories } from '../../data/shop/categories';
import { rankedListingsForCategory, type RankedListing } from './ranking/listings';
import { shopProductPath } from '../../data/shop/wasabi-capacity';

export interface CategoryListingCard {
  title: string;
  description: string;
  href: string;
  slug: string;
}

export interface CategoryListingItem {
  slug: string;
  title: string;
  brand: string;
  summary: string;
  categorySlug: string;
  categoryName: string;
}

const STOP = new Set([
  'the',
  'and',
  'for',
  'with',
  'inch',
  'sata',
  'hard',
  'drive',
  'drives',
  'managed',
  'switch',
  'business',
  'notebook',
  'subscription',
  'licence',
  'license',
  'year',
  'pack',
  'nas',
  'per',
  'user',
]);

const ALIAS: Record<string, string> = {
  microsoft: 'ms',
  m365: '365',
  wifi: 'wi',
};

function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => ALIAS[token] ?? token);
}

function distinctiveTokens(name: string, brand: string): string[] {
  const brandTokens = new Set(tokens(brand));
  return tokens(name).filter((token) => token.length > 1 && !STOP.has(token) && !brandTokens.has(token));
}

function mpnInTitle(mpn: string, title: string): boolean {
  const needle = compact(mpn);
  return needle.length >= 4 && compact(title).includes(needle);
}

function listingHasExtraLine(productName: string, listingTitle: string): boolean {
  const productTokens = new Set(tokens(productName));
  const listingTokens = new Set(tokens(listingTitle));
  return ['pro', 'plus', 'max'].some((token) => listingTokens.has(token) && !productTokens.has(token));
}

function sameProduct(product: { brand: string; mpn: string; name: string }, listing: RankedListing): boolean {
  if (mpnInTitle(product.mpn, listing.title)) return true;
  if (product.brand.toLowerCase() !== listing.brand.toLowerCase()) return false;
  if (listingHasExtraLine(product.name, listing.title)) return false;
  const needed = distinctiveTokens(product.name, product.brand);
  if (needed.length < 2) return false;
  const haystack = new Set(tokens(listing.title));
  return needed.every((token) => haystack.has(token));
}

function matchScore(productName: string, listingTitle: string): number {
  const listingTokens = new Set(tokens(listingTitle));
  const shared = tokens(productName).filter((token) => listingTokens.has(token)).length;
  const extras = [...listingTokens].filter((token) => !tokens(productName).includes(token)).length;
  return shared * 10 - extras;
}

function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
    .replace(/-+$/g, '');
  return slug || 'item';
}

function categoryName(slug: string): string {
  return categories.find((category) => category.slug === slug)?.name ?? slug;
}

function curatedProduct(item: PublicShopItem) {
  return products.find((product) => product.id === item.id);
}

function uniqueSlug(base: string, used: Set<string>): string {
  let slug = base;
  let n = 2;
  while (used.has(slug)) {
    slug = `${base}-${n}`;
    n += 1;
  }
  used.add(slug);
  return slug;
}

interface MatchedListing {
  listing: RankedListing;
  curated: PublicShopItem | null;
  slug: string;
}

function matchedListings(categorySlug: string): MatchedListing[] {
  const curated = productsInCategory(categorySlug);
  const listings = rankedListingsForCategory(categorySlug);
  const usedCurated = new Set<string>();
  const usedSlugs = new Set(curated.map((item) => item.slug));
  const matched: MatchedListing[] = [];

  for (const listing of listings) {
    const candidates = curated
      .map((item) => ({ item, product: curatedProduct(item) }))
      .filter((row) => row.product && !usedCurated.has(row.item.id) && sameProduct(row.product, listing))
      .sort((a, b) => matchScore(b.item.name, listing.title) - matchScore(a.item.name, listing.title));
    const winner = candidates[0]?.item ?? null;
    if (winner) usedCurated.add(winner.id);
    const slug = winner ? winner.slug : uniqueSlug(slugifyTitle(listing.title), usedSlugs);
    matched.push({ listing, curated: winner, slug });
  }

  return matched;
}

/** Curated catalogue cards that are not already in the algorithm selection. */
export function remainingCatalogueCards(categorySlug: string): CategoryListingCard[] {
  const matchedIds = new Set(
    matchedListings(categorySlug)
      .map((row) => row.curated?.id)
      .filter((id): id is string => Boolean(id)),
  );
  return productsInCategory(categorySlug)
    .filter((item) => !matchedIds.has(item.id))
    .map((item) => ({
      title: item.name,
      description: item.summary,
      href: shopProductPath(item.slug),
      slug: item.slug,
    }));
}

/** Algorithm selection as product cards, in algorithm order. */
export function algorithmListingCards(categorySlug: string): CategoryListingCard[] {
  return matchedListings(categorySlug).map((row) => {
    if (row.curated) {
      return {
        title: row.curated.name,
        description: row.curated.summary,
        href: shopProductPath(row.curated.slug),
        slug: row.curated.slug,
      };
    }
    return {
      title: row.listing.title,
      description: `${row.listing.brand}. Quote on request.`,
      href: `/shop/${row.slug}`,
      slug: row.slug,
    };
  });
}

export function categoryListingItem(slug: string): CategoryListingItem | undefined {
  for (const category of categories) {
    const row = matchedListings(category.slug).find((item) => item.slug === slug && !item.curated);
    if (!row) continue;
    return {
      slug: row.slug,
      title: row.listing.title,
      brand: row.listing.brand,
      summary: `${row.listing.brand}. Quote on request.`,
      categorySlug: category.slug,
      categoryName: categoryName(category.slug),
    };
  }
  return undefined;
}

export function listCategoryListingItems(): CategoryListingItem[] {
  return categories.flatMap((category) =>
    matchedListings(category.slug)
      .filter((row) => !row.curated)
      .map((row) => ({
        slug: row.slug,
        title: row.listing.title,
        brand: row.listing.brand,
        summary: `${row.listing.brand}. Quote on request.`,
        categorySlug: category.slug,
        categoryName: category.name,
      })),
  );
}
