import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { algorithmListingCards } from '../src/lib/shop/category-listings';
import { publicCatalogueIndex } from '../src/lib/shop/catalogue-index';
import { listCatalogueProducts } from '../src/lib/shop/catalogue-model';
import { bundleSuggestions, pairedProducts, similarProducts } from '../src/lib/shop/catalogue-recommend';
import { filterCatalogueProducts, searchCatalogue } from '../src/lib/shop/catalogue-search';
import { CHECKOUT_ENABLED, ORDER_TRACKING_ENABLED, QUOTE_ENABLED } from '../src/data/shop/shop-config';
import { PRICES_APPROVED } from '../src/data/shop/prices';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('product catalogue', () => {
  const index = publicCatalogueIndex();

  it('keeps featured order aligned with the category listing order', () => {
    const networking = listCatalogueProducts().filter((product) => product.categorySlug === 'networking');
    const cards = algorithmListingCards('networking');
    expect(networking.slice(0, cards.length).map((product) => product.href)).toEqual(cards.map((card) => card.href));
  });

  it('finds use-case matches beyond the words in the query', () => {
    const quiet = searchCatalogue('quiet switch for 10-person office', index.products, index.bundles);
    expect(quiet.hits[0]?.product.subcategory).toBe('switches');
    expect(quiet.hits[0]?.product.title.toLowerCase()).not.toContain('quiet');
    expect(quiet.bundles.some((bundle) => /network/i.test(bundle.name))).toBe(true);

    const nas = searchCatalogue('offsite backup NAS for small business', index.products, index.bundles);
    expect(nas.hits.some((hit) => hit.product.subcategory === 'nas')).toBe(true);
    expect(nas.hits[0]?.product.concepts).toContain('nas-appliance');
    expect(nas.bundles.some((bundle) => /nas/i.test(bundle.name))).toBe(true);

    const cad = searchCatalogue('workstation laptop for CAD', index.products, index.bundles);
    expect(cad.hits[0]?.product.categorySlug).toBe('business-notebooks');
    expect(cad.hits[0]?.product.concepts).toContain('high-memory');

    const wifi = searchCatalogue('Wi-Fi 6 access point for warehouse', index.products, index.bundles);
    expect(wifi.hits[0]?.product.subcategory).toBe('access-points');
    expect(wifi.hits[0]?.product.concepts).toContain('wifi6');

    const power = searchCatalogue('redundant power server', index.products, index.bundles);
    expect(power.hits[0]?.product.subcategory).toBe('power-protection');
  });

  it('tolerates a misspelled brand and model search', () => {
    const result = searchCatalogue('netgear swich', index.products, index.bundles);
    expect(result.hits.length).toBeGreaterThan(3);
    expect(result.hits[0]?.product.brand).toBe('Netgear');
    expect(result.corrected).toBe(true);
  });

  it('filters by brand, category, and specification', () => {
    const filtered = filterCatalogueProducts(index.products, {
      category: 'networking',
      brands: ['Netgear'],
      specs: ['spec:power:poe'],
    });
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((product) => product.brand === 'Netgear' && product.categorySlug === 'networking')).toBe(true);
  });

  it('suggests similar and paired items without exposing ranking fields', () => {
    const switche = listCatalogueProducts().find((product) => product.subcategory === 'switches');
    const nas = listCatalogueProducts().find((product) => product.slug === 'qnap-ts-264-4tb-bundle');
    expect(similarProducts(switche!.slug).length).toBeGreaterThan(1);
    expect(pairedProducts(nas!.slug).some((item) => /cloud vault/i.test(item.title))).toBe(true);
    expect(bundleSuggestions('business-nas-backup-pack').complementary.some((item) => /ironwolf/i.test(item.title))).toBe(true);
    expect(bundleSuggestions('office-network-essential').addOns.some((item) => /cloud vault/i.test(item.title))).toBe(true);
    const raw = JSON.stringify(index);
    expect(raw).not.toMatch(/"score"|"rank"|dealerEx|costExGst|marginHeadroom|featuredOrder/i);
    expect(raw).not.toMatch(/\$\d/);
  });

  it('keeps quote-only flags and customer-facing catalogue pages free of ranking labels', () => {
    expect(PRICES_APPROVED).toBe(false);
    expect(QUOTE_ENABLED).toBe(false);
    expect(CHECKOUT_ENABLED).toBe(false);
    expect(ORDER_TRACKING_ENABLED).toBe(false);
    const pages = [
      'src/pages/shop/catalogue.astro',
      'src/pages/shop/search.astro',
      'src/pages/shop/category/[slug].astro',
      'src/pages/shop/[slug].astro',
      'src/components/shop/ShopCatalogueBrowser.astro',
      'src/components/shop/ShopProductCard.astro',
    ];
    for (const file of pages) {
      const source = readFileSync(join(root, file), 'utf8');
      expect(source, file).not.toMatch(/Ranked|attractiveness|margin headroom|dealer cost/i);
    }
    for (const file of ['src/pages/shop/catalogue.astro', 'src/pages/shop/search.astro', 'src/pages/shop/category/[slug].astro', 'src/pages/shop/[slug].astro']) {
      expect(readFileSync(join(root, file), 'utf8'), file).toMatch(/quote on request/i);
    }
  });
});
