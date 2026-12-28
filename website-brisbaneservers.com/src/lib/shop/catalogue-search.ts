import { fuzzyTokenMatch, collectSearchTokens } from '../search/fuzzy-text';

export interface CatalogueSearchProduct {
  slug: string;
  href: string;
  title: string;
  summary: string;
  brand: string;
  partNumber: string;
  categorySlug: string;
  categoryName: string;
  subcategory: string;
  availability: string;
  availabilityLabel: string;
  specs: Array<{ label: string; value: string }>;
  facets: string[];
  concepts: string[];
  searchText: string;
  imageSrc?: string;
  imageAlt?: string;
}

export interface CatalogueSearchBundle {
  id: string;
  slug: string;
  name: string;
  summary: string;
  href: string;
  included: string[];
}

export interface CatalogueSearchHit {
  product: CatalogueSearchProduct;
  reason: string;
}

export interface CatalogueSearchResult {
  query: string;
  hits: CatalogueSearchHit[];
  total: number;
  bundles: CatalogueSearchBundle[];
  suggestions: string[];
  corrected: boolean;
}

export const CATALOGUE_PROMPTS = [
  'Quiet switch for a 10-person office',
  'Offsite backup NAS for a small business',
  'Workstation laptop for CAD',
  'Wi-Fi 6 access point for a warehouse',
  'Redundant power for network gear',
];

const STOP = new Set(['a', 'an', 'the', 'for', 'and', 'with', 'to', 'of', 'in', 'on', 'my', 'our']);

const CONCEPT_ALIASES: Record<string, string[]> = {
  quiet: ['quiet', 'silent', 'fanless', 'noise'],
  office: ['office', 'desk', 'workplace', 'staff', 'person', 'people', 'seat'],
  'small-office': ['small', '10-person', 'ten', 'smb'],
  switch: ['switch', 'switching', 'ethernet'],
  'access-point': ['access', 'wifi', 'wi-fi', 'wireless', 'ap', 'coverage'],
  wifi6: ['wifi6', 'wi-fi6', 'ax'],
  warehouse: ['warehouse', 'factory', 'outdoor', 'yard', 'shed'],
  nas: ['nas', 'storage server', '4-bay', '4 bay', 'four-bay'],
  ransomware: ['ransomware', 'immutable', 'object lock'],
  'nas-appliance': ['nas'],
  backup: ['backup', 'backups'],
  offsite: ['offsite', 'off-site', 'cloud', 'disaster'],
  notebook: ['laptop', 'notebook', 'computer', 'workstation'],
  'high-memory': ['cad', 'design', 'workstation', '32gb', 'memory'],
  ups: ['ups', 'battery'],
  'redundant-power': ['redundant', 'power', 'outage', 'ups', 'battery'],
  poe: ['poe', 'powered'],
  security: ['security', 'firewall', 'threat'],
  gateway: ['gateway', 'router', 'firewall'],
};

function normalise(value: string): string {
  return value.toLowerCase().replace(/wi[\s-]?fi/g, 'wifi');
}

function aliasPattern(alias: string): RegExp {
  return new RegExp(`(?:^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`);
}

export function queryConcepts(query: string): string[] {
  const text = normalise(query);
  const concepts = new Set<string>();
  for (const [concept, aliases] of Object.entries(CONCEPT_ALIASES)) {
    if (aliases.some((alias) => aliasPattern(alias).test(text))) concepts.add(concept);
  }
  if (/\b\d+\s*-?\s*person|\b\d+\s*staff|\bsmall\b/.test(text)) concepts.add('small-office');
  if (/wifi\s*6/.test(text)) concepts.add('wifi6');
  if (/wifi\s*7/.test(text)) concepts.add('wifi7');
  if (/cad|workstation/.test(text)) {
    concepts.add('notebook');
    concepts.add('high-memory');
  }
  if (/redundant|outage|battery backup/.test(text)) concepts.add('redundant-power');
  if (/offsite|off-site|small business/.test(text) && /backup|nas/.test(text)) {
    concepts.add('backup');
    concepts.add('offsite');
  }
  return [...concepts];
}

function lexicalScore(query: string, product: CatalogueSearchProduct): { score: number; fuzzy: boolean } {
  const tokens = collectSearchTokens(normalise(query)).filter((token) => !STOP.has(token) && token.length >= 2);
  if (tokens.length === 0) return { score: 0, fuzzy: false };
  const haystack = collectSearchTokens(normalise(product.searchText));
  let score = 0;
  let fuzzy = false;
  for (const token of tokens) {
    if (haystack.some((candidate) => candidate === token || candidate.includes(token))) {
      score += 8;
      continue;
    }
    if (haystack.some((candidate) => fuzzyTokenMatch(token, candidate))) {
      score += 4;
      fuzzy = true;
    }
  }
  if (normalise(product.title).includes(normalise(query))) score += 12;
  if (product.partNumber && normalise(query).includes(normalise(product.partNumber))) score += 16;
  return { score, fuzzy };
}

function conceptScore(concepts: string[], product: CatalogueSearchProduct): number {
  if (concepts.length === 0) return 0;
  let score = 0;
  for (const concept of concepts) {
    if (product.concepts.includes(concept)) score += 10;
  }
  if (concepts.includes('nas') && product.concepts.includes('nas-appliance')) score += 14;
  if (concepts.includes('ransomware') && (product.concepts.includes('backup') || /vault|wasabi|object lock/i.test(product.searchText))) score += 16;
  if (concepts.includes('nas') && product.concepts.includes('nas-drive') && !product.concepts.includes('nas-appliance')) score -= 4;
  if (concepts.includes('quiet') && product.concepts.includes('switch') && product.concepts.includes('small-office')) score += 8;
  if (concepts.includes('warehouse') && product.concepts.includes('access-point')) score += 8;
  if (concepts.includes('wifi6') && product.concepts.includes('wifi6')) score += 12;
  if (concepts.includes('high-memory') && product.concepts.includes('notebook')) score += 8;
  if (concepts.includes('redundant-power') && product.concepts.includes('ups')) score += 18;
  if (concepts.includes('offsite') && product.concepts.includes('backup')) score += 10;
  return score;
}

function matchingBundles(query: string, concepts: string[], bundles: CatalogueSearchBundle[]): CatalogueSearchBundle[] {
  const text = normalise(query);
  return bundles
    .map((item) => {
      const hay = normalise(`${item.name} ${item.summary} ${item.included.join(' ')}`);
      let score = 0;
      if (concepts.includes('nas') || concepts.includes('offsite') || /\bnas\b|offsite|off-site/.test(text)) {
        if (/\bnas\b|wasabi|offsite/.test(hay)) score += 5;
      }
      if (concepts.includes('notebook') || /laptop|cad/.test(text)) {
        if (/laptop|thinkpad/.test(hay)) score += 5;
      }
      if (!concepts.includes('warehouse') && (concepts.includes('switch') || concepts.includes('office') || concepts.includes('access-point') || /office|wifi|network/.test(text))) {
        if (/network|office|wi-fi|switch/.test(hay)) score += 4;
      }
      if (hay.includes(text) && text.length > 3) score += 3;
      return { item, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((row) => row.item);
}

export function searchCatalogue(
  query: string,
  products: CatalogueSearchProduct[],
  bundles: CatalogueSearchBundle[] = [],
): CatalogueSearchResult {
  const trimmed = query.trim();
  const concepts = queryConcepts(trimmed);
  const scored = products
    .map((product, index) => {
      const lexical = lexicalScore(trimmed, product);
      const semantic = conceptScore(concepts, product);
      const score = lexical.score + semantic + Math.max(0, 4 - index / 80);
      const reason = semantic >= lexical.score && semantic > 0 ? 'Matched the use case' : lexical.fuzzy ? 'Close spelling match' : 'Matched the catalogue text';
      return { product, score, reason, semantic, lexical: lexical.score };
    })
    .filter((row) => row.score >= 8 || row.semantic >= 10)
    .sort((a, b) => b.score - a.score);

  const focused = scored.filter((row) => matchesPrimaryIntent(trimmed, concepts, row.product));
  const hits = focused.map(({ product, reason }) => ({ product, reason }));
  const suggestions = hits.length >= 3 ? [] : fallbackSuggestions(trimmed, concepts);
  return {
    query: trimmed,
    hits,
    total: focused.length,
    bundles: trimmed ? matchingBundles(trimmed, concepts, bundles) : [],
    suggestions,
    corrected: focused.some((row) => row.reason === 'Close spelling match'),
  };
}

function matchesPrimaryIntent(query: string, concepts: string[], product: CatalogueSearchProduct): boolean {
  const needle = normalise(query);
  if (product.partNumber && needle.includes(normalise(product.partNumber))) return true;
  if (needle.length > 8 && normalise(product.title).includes(needle)) return true;
  if (concepts.includes('switch') && !concepts.includes('nas') && !concepts.includes('notebook')) {
    return product.concepts.includes('switch');
  }
  if (concepts.includes('access-point') && concepts.includes('wifi6')) {
    return product.concepts.includes('access-point') && product.concepts.includes('wifi6');
  }
  if (concepts.includes('ransomware')) {
    if (product.concepts.includes('ups') || product.concepts.includes('power-protection')) return false;
    return /vault|wasabi|object lock|ransomware|immutable/i.test(product.searchText) || product.concepts.includes('backup');
  }
  if (concepts.includes('nas') && (concepts.includes('offsite') || concepts.includes('backup'))) {
    return product.concepts.includes('nas-appliance') || product.concepts.includes('nas-drive') || product.concepts.includes('backup');
  }
  if (concepts.includes('notebook') && concepts.includes('high-memory')) {
    return product.concepts.includes('notebook');
  }
  if (concepts.includes('redundant-power') || (concepts.includes('ups') && !concepts.includes('switch'))) {
    return product.concepts.includes('ups') || product.subcategory === 'power-protection';
  }
  return true;
}

function fallbackSuggestions(query: string, concepts: string[]): string[] {
  const suggestions = [...CATALOGUE_PROMPTS];
  if (concepts.includes('notebook') || /laptop|cad/.test(query)) suggestions.unshift('Business notebook with 32GB memory');
  if (concepts.includes('nas') || /backup/.test(query)) suggestions.unshift('NAS and offsite backup');
  return [...new Set(suggestions)].slice(0, 5);
}

export function autocompleteCatalogue(query: string, products: CatalogueSearchProduct[]): string[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return CATALOGUE_PROMPTS;
  const lower = normalise(trimmed);
  const titles = products
    .filter((product) => normalise(product.title).includes(lower) || normalise(product.brand).includes(lower) || fuzzyTokenMatch(lower, product.brand))
    .slice(0, 6)
    .map((product) => product.title);
  const prompts = CATALOGUE_PROMPTS.filter((prompt) => normalise(prompt).includes(lower) || lower.split(/\s+/).some((token) => token.length > 3 && normalise(prompt).includes(token)));
  return [...new Set([...prompts, ...titles])].slice(0, 8);
}

export interface CatalogueFilters {
  category?: string;
  brands: string[];
  subcategory?: string;
  availability?: string;
  specs: string[];
}

export function filterCatalogueProducts(products: CatalogueSearchProduct[], filters: CatalogueFilters): CatalogueSearchProduct[] {
  return products.filter((product) => {
    if (filters.category && product.categorySlug !== filters.category) return false;
    if (filters.brands.length > 0 && !filters.brands.includes(product.brand)) return false;
    if (filters.subcategory && product.subcategory !== filters.subcategory) return false;
    if (filters.availability && product.availability !== filters.availability) return false;
    if (filters.specs.length > 0 && !filters.specs.every((spec) => product.facets.includes(spec))) return false;
    return true;
  });
}

export function sortCatalogueProducts(products: CatalogueSearchProduct[], sort: string, featured: CatalogueSearchProduct[]): CatalogueSearchProduct[] {
  const order = new Map(featured.map((product, index) => [product.slug, index]));
  const rows = [...products];
  if (sort === 'name') rows.sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === 'brand') rows.sort((a, b) => a.brand.localeCompare(b.brand) || a.title.localeCompare(b.title));
  else rows.sort((a, b) => (order.get(a.slug) ?? 0) - (order.get(b.slug) ?? 0));
  return rows;
}
