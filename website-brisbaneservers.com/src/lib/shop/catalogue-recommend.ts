import { listPublicItems } from '../../data/shop/catalogue';
import { catalogueProductBySlug, listCatalogueProducts, type CatalogueProduct } from './catalogue-model';
import { queryConcepts } from './catalogue-search';

export interface CatalogueSuggestion {
  title: string;
  summary: string;
  href: string;
  brand: string;
}

function asSuggestion(product: CatalogueProduct): CatalogueSuggestion {
  return {
    title: product.title,
    summary: `${product.brand}. Quote on request.`,
    href: product.href,
    brand: product.brand,
  };
}

function similarity(a: CatalogueProduct, b: CatalogueProduct): number {
  if (a.slug === b.slug) return -1;
  let score = 0;
  if (a.categorySlug === b.categorySlug) score += 4;
  if (a.subcategory && a.subcategory === b.subcategory) score += 6;
  if (a.brand === b.brand) score += 2;
  const shared = a.concepts.filter((concept) => b.concepts.includes(concept)).length;
  score += shared;
  score += Math.max(0, 3 - Math.abs(a.featuredOrder - b.featuredOrder) / 20);
  return score;
}

export function similarProducts(slug: string, limit = 4): CatalogueSuggestion[] {
  const product = catalogueProductBySlug(slug);
  if (!product) return [];
  return listCatalogueProducts()
    .map((candidate) => ({ candidate, score: similarity(product, candidate) }))
    .filter((row) => row.score > 4)
    .sort((a, b) => b.score - a.score || a.candidate.featuredOrder - b.candidate.featuredOrder)
    .slice(0, limit)
    .map((row) => asSuggestion(row.candidate));
}

function firstMatching(exclude: Set<string>, predicate: (product: CatalogueProduct) => boolean): CatalogueProduct | undefined {
  return listCatalogueProducts().find((product) => !exclude.has(product.slug) && predicate(product));
}

export function pairedProducts(slug: string, limit = 4): CatalogueSuggestion[] {
  const product = catalogueProductBySlug(slug);
  if (!product) return [];
  const exclude = new Set([product.slug]);
  const picks: CatalogueProduct[] = [];
  const take = (predicate: (candidate: CatalogueProduct) => boolean) => {
    const match = firstMatching(exclude, predicate);
    if (!match) return;
    exclude.add(match.slug);
    picks.push(match);
  };

  if (product.concepts.includes('switch') || product.subcategory === 'switches') {
    take((candidate) => candidate.subcategory === 'access-points');
    take((candidate) => candidate.subcategory === 'power-protection');
    take((candidate) => candidate.subcategory === 'gateways');
  } else if (product.concepts.includes('access-point') || product.subcategory === 'access-points') {
    take((candidate) => candidate.concepts.includes('poe') && candidate.subcategory === 'switches');
    take((candidate) => candidate.subcategory === 'gateways');
    take((candidate) => candidate.subcategory === 'power-protection');
  } else if (product.concepts.includes('nas-appliance') || product.subcategory === 'nas') {
    take((candidate) => candidate.concepts.includes('nas-drive'));
    take((candidate) => candidate.subcategory === 'power-protection');
    take((candidate) => candidate.brand === 'Wasabi' || /cloud vault/i.test(candidate.title));
  } else if (product.concepts.includes('nas-drive')) {
    take((candidate) => candidate.subcategory === 'nas' || candidate.concepts.includes('nas-appliance'));
    take((candidate) => candidate.subcategory === 'power-protection');
    take((candidate) => candidate.brand === 'Wasabi' || /cloud vault/i.test(candidate.title));
  } else if (product.concepts.includes('notebook')) {
    take((candidate) => candidate.concepts.includes('backup'));
    take((candidate) => candidate.categorySlug === 'software-and-licensing');
    take((candidate) => candidate.concepts.includes('portable-storage'));
  } else if (product.concepts.includes('ups')) {
    take((candidate) => candidate.subcategory === 'switches');
    take((candidate) => candidate.subcategory === 'nas' || candidate.concepts.includes('nas-appliance'));
  } else {
    take((candidate) => candidate.categorySlug === product.categorySlug);
  }

  return picks.slice(0, limit).map(asSuggestion);
}

export function bundleSuggestions(bundleId: string): {
  addOns: CatalogueSuggestion[];
  complementary: CatalogueSuggestion[];
} {
  const bundle = listPublicItems().find((item) => item.id === bundleId && item.kind === 'bundle');
  if (!bundle) return { addOns: [], complementary: [] };
  const text = `${bundle.name} ${bundle.summary} ${bundle.included.join(' ')}`.toLowerCase();
  const addOns: CatalogueSuggestion[] = [];
  const complementary: CatalogueSuggestion[] = [];
  const products = listCatalogueProducts();
  const alreadyIncluded = (product: CatalogueProduct) =>
    text.includes(product.title.toLowerCase()) || (product.partNumber.length > 2 && text.includes(product.partNumber.toLowerCase()));
  const wasabi = products.find((product) => product.brand === 'Wasabi' || /cloud vault/i.test(product.title));
  if (wasabi && !/wasabi|cloud vault/.test(text)) {
    addOns.push(asSuggestion(wasabi));
  }
  const take = (predicate: (product: CatalogueProduct) => boolean) => {
    const match = products.find((product) => !alreadyIncluded(product) && !complementary.some((item) => item.href === product.href) && predicate(product));
    if (match) complementary.push(asSuggestion(match));
  };
  if (/\bnas\b|offsite|wasabi/.test(text)) {
    take((product) => product.concepts.includes('nas-drive') && !/wasabi/i.test(product.title));
    take((product) => product.concepts.includes('nas-appliance'));
    take((product) => product.subcategory === 'power-protection');
    take((product) => product.subcategory === 'gateways');
    take((product) => product.concepts.includes('portable-storage'));
    take((product) => product.subcategory === 'switches');
  } else if (/laptop|thinkpad/.test(text)) {
    take((product) => product.concepts.includes('backup') && !/wasabi/i.test(product.title));
    take((product) => product.concepts.includes('portable-storage'));
    take((product) => product.subcategory === 'power-protection');
    take((product) => product.concepts.includes('notebook'));
    take((product) => product.categorySlug === 'software-and-licensing');
    take((product) => product.subcategory === 'access-points');
  } else {
    take((product) => product.subcategory === 'gateways');
    take((product) => product.subcategory === 'access-points');
    take((product) => product.subcategory === 'power-protection');
    take((product) => product.subcategory === 'switches');
    take((product) => product.concepts.includes('nas-appliance'));
    take((product) => product.concepts.includes('portable-storage'));
  }
  return { addOns, complementary: complementary.slice(0, 6) };
}

export function suggestionsForQuery(query: string): CatalogueSuggestion[] {
  const concepts = queryConcepts(query);
  return listCatalogueProducts()
    .filter((product) => concepts.some((concept) => product.concepts.includes(concept)))
    .sort((a, b) => a.featuredOrder - b.featuredOrder)
    .slice(0, 4)
    .map(asSuggestion);
}
