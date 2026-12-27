import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import manifest from '../src/data/shop/images-manifest-full.json';
import { listCatalogueProducts, verifiedImages } from '../src/lib/shop/catalogue-model';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const imageDir = join(root, 'public/images/shop');

afterEach(() => {
  delete process.env.PUBLIC_SHOP_BUY_PREVIEW;
});

describe('shop product photo pack', () => {
  it('installs every manifest image and keeps rights clearance limited to the Wasabi logos', () => {
    const files = readdirSync(imageDir);
    expect(files).toHaveLength(199);
    expect(manifest.products).toHaveLength(150);
    expect(manifest.images).toHaveLength(263);
    expect(manifest.images.filter((image) => image.rightsCleared).map((image) => image.filename).sort()).toEqual([
      'wasabi-brand-primary.webp',
      'wasabi-brand-stacked.webp',
    ]);
    for (const image of manifest.images) {
      expect(existsSync(join(imageDir, image.filename)), image.filename).toBe(true);
    }
  });

  it('shows preview photos for covered products and leaves unmatched items on category icons', () => {
    process.env.PUBLIC_SHOP_BUY_PREVIEW = '1';
    const products = listCatalogueProducts();
    const covered = new Set(manifest.products.map((product) => product.productId));
    expect(products).toHaveLength(207);
    expect(covered.size).toBe(150);
    for (const product of products) {
      const images = verifiedImages(product.slug);
      if (!covered.has(product.slug)) {
        expect(images, product.slug).toEqual([]);
        continue;
      }
      expect(images.length, product.slug).toBeGreaterThan(0);
      expect(images[0]?.src.startsWith('/images/shop/')).toBe(true);
      expect(existsSync(join(root, 'public', images[0]!.src.replace(/^\//, '')))).toBe(true);
    }
    expect(verifiedImages('wasabi-cloud-vault-1tb')[0]?.src).toContain('wasabi-brand-stacked.webp');
  });

  it('keeps old png shop image references out of customer-facing source', () => {
    const files = [
      'src/data/shop/catalogue-customer-facing.json',
      'src/components/shop/ShopAddonShowcase.astro',
    ];
    for (const file of files) {
      const source = readFileSync(join(root, file), 'utf8');
      expect(source, file).not.toMatch(/\/images\/shop\/[^"']+\.png/);
    }
  });
});
