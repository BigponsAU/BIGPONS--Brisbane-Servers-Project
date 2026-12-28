import { searchCatalogue, type CatalogueSearchBundle, type CatalogueSearchProduct } from '../lib/shop/catalogue-search';
import { fuzzyTokenMatch } from '../lib/search/fuzzy-text';

interface ShopSearchCategory {
  slug: string;
  name: string;
  sentence: string;
  href: string;
}

interface ShopSearchBrand {
  name: string;
  href: string;
}

interface ShopSearchIndex {
  products: CatalogueSearchProduct[];
  bundles: CatalogueSearchBundle[];
  categories: ShopSearchCategory[];
  brands: ShopSearchBrand[];
}

interface ShopSearchHit {
  title: string;
  detail: string;
  href: string;
  kind: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
}

function siteHref(path: string): string {
  const base = document.body?.dataset.siteBase ?? '/';
  if (/^https?:\/\//i.test(path)) return path;
  if (base === '/' || path.startsWith(base)) return path;
  return `${base.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

function textMatch(query: string, text: string): boolean {
  const needle = query.toLowerCase().trim();
  const hay = text.toLowerCase();
  if (hay.includes(needle)) return true;
  return needle.split(/\s+/).every((token) => token.length < 2 || hay.includes(token) || hay.split(/\s+/).some((word) => fuzzyTokenMatch(token, word)));
}

function rankShopHits(query: string, index: ShopSearchIndex): ShopSearchHit[] {
  const result = searchCatalogue(query, index.products, index.bundles);
  const hits: ShopSearchHit[] = [];
  const vaultQuery = /\b(cloud vault|wasabi|ransomware|immutable)\b/i.test(query);

  const vault = index.products.find((product) => product.slug === 'wasabi-cloud-vault-1tb');
  if (vault && (vaultQuery || result.hits.some((hit) => hit.product.slug === vault.slug))) {
    hits.push({
      title: vault.title,
      detail: `${vault.brand} · ${vault.partNumber || 'Sydney Cloud Vault'}`,
      href: vault.href,
      kind: 'Cloud Vault',
    });
  }

  for (const bundle of result.bundles) {
    hits.push({
      title: bundle.name,
      detail: bundle.summary,
      href: bundle.href,
      kind: 'Bundle',
    });
  }

  for (const hit of result.hits.slice(0, 6)) {
    hits.push({
      title: hit.product.title,
      detail: `${hit.product.brand} · ${hit.product.partNumber || hit.product.categoryName}`,
      href: hit.product.href,
      kind: hit.product.slug === 'wasabi-cloud-vault-1tb' ? 'Cloud Vault' : 'Product',
    });
  }

  for (const category of index.categories) {
    if (textMatch(query, `${category.name} ${category.slug}`)) {
      hits.push({
        title: category.name,
        detail: category.sentence,
        href: category.href,
        kind: 'Category',
      });
    }
  }

  for (const brand of index.brands) {
    if (textMatch(query, brand.name)) {
      hits.push({
        title: brand.name,
        detail: 'Brand catalogue',
        href: brand.href,
        kind: 'Brand',
      });
    }
  }

  const seen = new Set<string>();
  return hits.filter((hit) => {
    const key = hit.href;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 8);
}

export function initShopSemanticSearch(): void {
  const root = document.querySelector<HTMLElement>('[data-shop-semantic-search]');
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  const input = root.querySelector<HTMLInputElement>('.shop-semantic-search__input');
  const results = root.querySelector<HTMLElement>('.shop-semantic-search__results');
  const form = root.querySelector<HTMLFormElement>('.shop-semantic-search__form');
  if (!input || !results || !form) return;

  const indexPath = root.dataset.shopSearchIndex ?? '/shop-search-index.json';
  const apiBase = (root.dataset.publicApiUrl ?? '').replace(/\/+$/, '');
  let index: ShopSearchIndex | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let abort: AbortController | null = null;

  const loadIndex = async () => {
    if (index) return index;
    const response = await fetch(indexPath, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Shop search index unavailable');
    index = (await response.json()) as ShopSearchIndex;
    return index;
  };

  const render = (hits: ShopSearchHit[], query: string) => {
    if (!hits.length) {
      results.hidden = false;
      results.innerHTML = `<div class="shop-semantic-search__empty" role="status">No shop match for “${escapeHtml(query)}”.</div>`;
      input.setAttribute('aria-expanded', 'true');
      return;
    }
    results.hidden = false;
    results.innerHTML = hits
        .map(
        (hit) => `<a class="shop-semantic-search__hit" role="option" href="${escapeHtml(siteHref(hit.href))}">
          <span class="shop-semantic-search__kind">${escapeHtml(hit.kind)}</span>
          <span class="shop-semantic-search__title">${escapeHtml(hit.title)}</span>
          <span class="shop-semantic-search__detail">${escapeHtml(hit.detail)}</span>
        </a>`,
      )
      .join('');
    input.setAttribute('aria-expanded', 'true');
  };

  const remoteShopHits = async (query: string): Promise<ShopSearchHit[]> => {
    if (!apiBase || query.trim().length < 3) return [];
    abort?.abort();
    abort = new AbortController();
    try {
      const response = await fetch(`${apiBase}/resources/search?q=${encodeURIComponent(query)}&limit=8`, {
        signal: abort.signal,
        credentials: 'omit',
      });
      if (!response.ok) return [];
      const data = (await response.json()) as { results?: Array<{ title?: string; description?: string; url?: string }> };
      return (data.results ?? [])
        .filter((hit) => typeof hit.url === 'string' && hit.url.includes('/shop/'))
        .map((hit) => ({
          title: hit.title || 'Shop match',
          detail: hit.description || 'Matched the shop index',
          href: hit.url || '/shop/',
          kind: 'Shop',
        }));
    } catch {
      return [];
    }
  };

  const run = async (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      results.hidden = true;
      results.innerHTML = '';
      input.setAttribute('aria-expanded', 'false');
      return [] as ShopSearchHit[];
    }
    const loaded = await loadIndex();
    const local = rankShopHits(trimmed, loaded);
    const remote = await remoteShopHits(trimmed);
    const merged = [...local];
    for (const hit of remote) {
      if (!merged.some((row) => row.href === hit.href)) merged.push(hit);
    }
    const hits = merged.slice(0, 8);
    render(hits, trimmed);
    return hits;
  };

  input.addEventListener('input', () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void run(input.value);
    }, 120);
  });

  input.addEventListener('focus', () => {
    if (input.value.trim().length >= 2) void run(input.value);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void run(input.value).then((hits) => {
      const top = hits[0];
      if (top) window.location.assign(siteHref(top.href));
    });
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      results.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }
    if (event.key === 'ArrowDown') {
      const first = results.querySelector<HTMLAnchorElement>('a.shop-semantic-search__hit');
      if (first) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  document.addEventListener('click', (event) => {
    if (!root.contains(event.target as Node)) {
      results.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }
  });
}
