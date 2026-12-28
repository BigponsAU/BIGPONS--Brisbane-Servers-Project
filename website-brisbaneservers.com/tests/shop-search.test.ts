import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { searchCatalogue } from '../src/lib/shop/catalogue-search';
import { shopSearchIndex } from '../src/lib/shop/shop-search-index';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('Shop semantic search', () => {
  it('indexes every catalogue product, bundle, category, brand, and Cloud Vault', () => {
    const index = shopSearchIndex();
    expect(index.products).toHaveLength(207);
    expect(index.bundles.length).toBeGreaterThan(0);
    expect(index.categories.length).toBe(4);
    expect(index.brands.length).toBeGreaterThan(10);
    expect(index.products.some((product) => product.slug === 'wasabi-cloud-vault-1tb')).toBe(true);
    expect(index.products.every((product) => product.title && product.href.startsWith('/shop/'))).toBe(true);
    expect(index.products.some((product) => product.partNumber)).toBe(true);
  });

  it('ranks shop-only queries to a product, bundle, or Cloud Vault page', () => {
    const index = shopSearchIndex();
    const nas = searchCatalogue('4-bay NAS', index.products, index.bundles);
    const wifi = searchCatalogue('office wifi', index.products, index.bundles);
    const vault = searchCatalogue('ransomware backup', index.products, index.bundles);
    const ups = searchCatalogue('UPS', index.products, index.bundles);

    expect(nas.hits.length + nas.bundles.length).toBeGreaterThan(0);
    expect(wifi.hits.length).toBeGreaterThan(0);
    expect(vault.hits.some((hit) => hit.product.slug === 'wasabi-cloud-vault-1tb')).toBe(true);
    expect(vault.hits.every((hit) => hit.product.concepts.includes('backup') || /vault|wasabi|object lock|ransomware|immutable/i.test(hit.product.searchText))).toBe(true);
    expect(ups.hits.length).toBeGreaterThan(0);
  });

  it('wires the shop home search bar to the shop index and public API', () => {
    const home = readFileSync(join(root, 'src/pages/shop/index.astro'), 'utf8');
    const search = readFileSync(join(root, 'src/components/shop/ShopSemanticSearch.astro'), 'utf8');
    const rail = readFileSync(join(root, 'src/components/shop/ShopRail.astro'), 'utf8');
    const css = readFileSync(join(root, 'src/styles/shop-catalogue.css'), 'utf8');
    const landing = readFileSync(join(root, 'src/components/shop/WasabiLanding.astro'), 'utf8');
    const banner = readFileSync(join(root, 'src/components/shop/ShopAddonShowcase.astro'), 'utf8');

    expect(home).toContain('ShopSemanticSearch');
    expect(home).not.toContain('Product catalogue');
    expect(home).not.toContain('eyebrow="Catalogue"');
    expect(search).toContain('/shop-search-index.json');
    expect(search).toContain('getPublicApiBaseUrl');
    expect(rail).toContain('data-shop-rail-progress');
    expect(css).toContain('scrollbar-width: none');
    expect(landing).toContain('Low-touch Sydney storage');
    expect(landing).toContain('Automated Sydney vault & Object Lock');
    expect(landing).not.toContain('How it works');
    expect(landing).not.toContain('wasabi-landing__kicker');
    expect(css).toContain('.shop-semantic-search__results[hidden]');
    expect(banner).toContain('wasabi-dash__lens');
    expect(banner).toContain('Sydney Vault');
  });
});
