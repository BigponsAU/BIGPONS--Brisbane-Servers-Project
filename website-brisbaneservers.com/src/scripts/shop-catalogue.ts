import {
  autocompleteCatalogue,
  filterCatalogueProducts,
  searchCatalogue,
  sortCatalogueProducts,
  type CatalogueSearchBundle,
  type CatalogueSearchProduct,
} from '../lib/shop/catalogue-search';
import { productVisualMarkup } from '../lib/shop/product-visual';

interface CatalogueIndex {
  products: CatalogueSearchProduct[];
  bundles: CatalogueSearchBundle[];
  prompts: string[];
}

const PAGE_SIZE_FALLBACK = 24;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

function cardHtml(product: CatalogueSearchProduct): string {
  const specs = product.specs
    .filter((spec) => spec.label !== 'Detail')
    .slice(0, 3)
    .map((spec) => `<li>${escapeHtml(spec.label)}: ${escapeHtml(spec.value)}</li>`)
    .join('');
  const part = product.partNumber ? `<p class="shop-product-card__part">Part ${escapeHtml(product.partNumber)}</p>` : '';
  const visual = productVisualMarkup({
    title: product.title,
    brand: product.brand,
    categorySlug: product.categorySlug,
    subcategory: product.subcategory,
    specs: product.specs,
    imageSrc: product.imageSrc,
    imageAlt: product.imageAlt,
  });
  return `<article class="shop-product-card">
    ${visual}
    <p class="shop-product-card__meta">${escapeHtml(product.brand)} · ${escapeHtml(product.categoryName)}</p>
    <h3 class="shop-product-card__title"><a href="${escapeHtml(product.href)}">${escapeHtml(product.title)}</a></h3>
    ${part}
    ${specs ? `<ul class="shop-product-card__specs">${specs}</ul>` : ''}
    <p class="shop-product-card__availability">${escapeHtml(product.availabilityLabel)}</p>
    <p class="shop-product-card__action"><a class="btn btn-secondary" href="${escapeHtml(product.href)}">View details</a></p>
  </article>`;
}

function selectedValues(root: HTMLElement, name: string): string[] {
  return [...root.querySelectorAll<HTMLInputElement>(`[data-shop-filter="${name}"]:checked`)].map((input) => input.value);
}

function selectedLabels(root: HTMLElement, name: string): string[] {
  return [...root.querySelectorAll<HTMLInputElement>(`[data-shop-filter="${name}"]:checked`)].map((input) => input.dataset.label || input.value);
}

function selectedLabel(root: HTMLElement, name: string): string {
  const input = root.querySelector<HTMLInputElement>(`[data-shop-filter="${name}"]:checked`);
  return input?.dataset.label || input?.value || '';
}

function selectedValue(root: HTMLElement, name: string): string {
  return root.querySelector<HTMLInputElement>(`[data-shop-filter="${name}"]:checked`)?.value ?? '';
}

async function loadIndex(path: string): Promise<CatalogueIndex> {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Catalogue index unavailable');
  return response.json() as Promise<CatalogueIndex>;
}

function bindBrowser(root: HTMLElement, index: CatalogueIndex): void {
  const category = root.dataset.category ?? '';
  const pageSize = Number(root.dataset.pageSize || PAGE_SIZE_FALLBACK);
  const featured = index.products.filter((product) => !category || product.categorySlug === category);
  const grid = root.querySelector<HTMLElement>('[data-shop-catalogue-grid]');
  const count = root.querySelector<HTMLElement>('[data-shop-catalogue-count]');
  const more = root.querySelector<HTMLButtonElement>('[data-shop-catalogue-more]');
  const empty = root.querySelector<HTMLElement>('[data-shop-catalogue-empty]');
  const chips = root.querySelector<HTMLElement>('[data-shop-catalogue-chips]');
  const clear = root.querySelector<HTMLButtonElement>('[data-shop-catalogue-clear]');
  const sort = root.querySelector<HTMLSelectElement>('[data-shop-catalogue-sort]');
  const query = root.querySelector<HTMLInputElement>('[data-shop-catalogue-query]');
  const suggest = root.querySelector<HTMLElement>('[data-shop-catalogue-suggest]');
  let shown = pageSize;

  const currentFilters = () => ({
    category: category || selectedValue(root, 'category'),
    brands: selectedValues(root, 'brand'),
    subcategory: selectedValue(root, 'subcategory'),
    availability: selectedValue(root, 'availability'),
    specs: selectedValues(root, 'spec'),
  });

  const render = () => {
    const filters = currentFilters();
    const filtered = sortCatalogueProducts(filterCatalogueProducts(featured, filters), sort?.value ?? 'featured', featured);
    const page = filtered.slice(0, shown);
    if (grid) grid.innerHTML = page.map(cardHtml).join('');
    if (count) count.textContent = `${filtered.length} product${filtered.length === 1 ? '' : 's'}`;
    if (more) more.hidden = shown >= filtered.length;
    if (empty) empty.hidden = filtered.length > 0;
    const active = [
      filters.category && !category ? `Category: ${selectedLabel(root, 'category')}` : '',
      ...selectedLabels(root, 'brand').map((brand) => `Brand: ${brand}`),
      filters.subcategory ? `Type: ${selectedLabel(root, 'subcategory')}` : '',
      filters.availability ? `Availability: ${selectedLabel(root, 'availability')}` : '',
      ...selectedLabels(root, 'spec'),
    ].filter(Boolean);
    if (chips) {
      chips.hidden = active.length === 0;
      chips.innerHTML = active.map((label) => `<span class="shop-catalogue-chip">${escapeHtml(label)}</span>`).join('');
    }
    if (clear) clear.hidden = active.length === 0;
  };

  root.querySelectorAll<HTMLInputElement>('[data-shop-filter]').forEach((input) => {
    input.addEventListener('change', () => {
      shown = pageSize;
      render();
    });
  });
  sort?.addEventListener('change', () => {
    shown = pageSize;
    render();
  });
  more?.addEventListener('click', () => {
    shown += pageSize;
    render();
  });
  clear?.addEventListener('click', () => {
    root.querySelectorAll<HTMLInputElement>('[data-shop-filter]').forEach((input) => {
      input.checked = false;
    });
    shown = pageSize;
    render();
  });

  const paintSuggest = () => {
    if (!query || !suggest) return;
    const options = autocompleteCatalogue(query.value, featured);
    if (options.length === 0 || query.value.trim().length === 0) {
      suggest.hidden = true;
      suggest.innerHTML = '';
      return;
    }
    const searchPath = root.dataset.searchPath || '/shop/search';
    suggest.hidden = false;
    suggest.innerHTML = options
      .map((option) => `<li><a href="${escapeHtml(searchPath)}?q=${encodeURIComponent(option)}">${escapeHtml(option)}</a></li>`)
      .join('');
  };
  query?.addEventListener('input', paintSuggest);
  query?.addEventListener('focus', paintSuggest);
  render();
}

function bindSearch(root: HTMLElement, index: CatalogueIndex): void {
  const params = new URLSearchParams(window.location.search);
  const query = params.get('q')?.trim() ?? '';
  const input = root.querySelector<HTMLInputElement>('[data-shop-search-query]');
  const status = root.querySelector<HTMLElement>('[data-shop-search-status]');
  const grid = root.querySelector<HTMLElement>('[data-shop-search-grid]');
  const bundles = root.querySelector<HTMLElement>('[data-shop-search-bundles]');
  const fallback = root.querySelector<HTMLElement>('[data-shop-search-fallback]');
  const suggest = root.querySelector<HTMLElement>('[data-shop-catalogue-suggest]');
  if (input) input.value = query;

  const paintSuggest = () => {
    if (!input || !suggest) return;
    const options = autocompleteCatalogue(input.value, index.products);
    if (!input.value.trim()) {
      suggest.hidden = true;
      return;
    }
    suggest.hidden = options.length === 0;
    suggest.innerHTML = options
      .map((option) => `<li><a href="?q=${encodeURIComponent(option)}">${escapeHtml(option)}</a></li>`)
      .join('');
  };
  input?.addEventListener('input', paintSuggest);

  const suggested = root.querySelector<HTMLElement>('[data-shop-search-suggested]');
  if (!query) {
    if (status) status.textContent = 'Search the catalogue by product, brand, part number, or use case.';
    return;
  }
  if (suggested) suggested.hidden = true;

  const result = searchCatalogue(query, index.products, index.bundles);
  if (status) {
    status.textContent = result.total
      ? `${result.total} catalogue match${result.total === 1 ? '' : 'es'} for “${query}”.`
      : `No close catalogue matches for “${query}”.`;
  }
  if (grid) grid.innerHTML = result.hits.map((hit) => cardHtml(hit.product)).join('');
  if (bundles) {
    bundles.hidden = result.bundles.length === 0;
    bundles.innerHTML = result.bundles.length
      ? `<h2 class="section-title">Matching bundles</h2><div class="shop-product-grid">${result.bundles
          .map(
            (bundle) => `<article class="shop-product-card">
              ${productVisualMarkup({ title: bundle.name, brand: 'BIGPONS', categorySlug: 'bundles', subcategory: 'bundle', specs: [] })}
              <p class="shop-product-card__meta">Bundle</p>
              <h3 class="shop-product-card__title"><a href="${escapeHtml(bundle.href)}">${escapeHtml(bundle.name)}</a></h3>
              <p class="shop-product-card__availability">${escapeHtml(bundle.summary)}</p>
              <p class="shop-product-card__action"><a class="btn btn-secondary" href="${escapeHtml(bundle.href)}">View details</a></p>
            </article>`,
          )
          .join('')}</div>`
      : '';
  }
  if (fallback) {
    const prompts = result.suggestions.length > 0 ? result.suggestions : result.hits.length < 3 ? index.prompts : [];
    fallback.hidden = prompts.length === 0;
    fallback.innerHTML = prompts.length
      ? `<h2 class="section-title">Suggested searches</h2><div class="shop-catalogue-prompts">${prompts
          .map((prompt) => `<a class="shop-catalogue-prompt" href="?q=${encodeURIComponent(prompt)}">${escapeHtml(prompt)}</a>`)
          .join('')}</div>`
      : '';
  }
}

async function start(): Promise<void> {
  const browser = document.querySelector<HTMLElement>('[data-shop-catalogue]');
  const search = document.querySelector<HTMLElement>('[data-shop-search]');
  const path = browser?.dataset.indexPath || search?.dataset.indexPath;
  if (!path || (!browser && !search)) return;
  const index = await loadIndex(path);
  if (browser && window.matchMedia('(max-width: 768px)').matches) {
    browser.querySelector('details')?.removeAttribute('open');
  }
  if (browser) bindBrowser(browser, index);
  if (search) bindSearch(search, index);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void start());
else void start();
