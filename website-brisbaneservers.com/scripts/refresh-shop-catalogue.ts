/**
 * Load a supplier feed and write customer-facing shop files.
 *
 * Usage:
 *   npx tsx scripts/refresh-shop-catalogue.ts --feed path/to/feed.csv
 *
 * The feed may contain dealer costs. Those values are used in memory and are
 * never written to src/data/shop or public/. Private dumps, if requested, must
 * go outside the website tree.
 */
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { products } from '../src/data/shop/products';
import { bundles } from '../src/data/shop/bundles';
import { refreshFromFeed } from '../src/lib/shop/engine/refresh';
import { proposedBundlePrices } from '../src/lib/shop/preview-prices';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const feedPath = arg('--feed');
if (!feedPath) {
  const beforeAfter = proposedBundlePrices().map((bundle) => ({
    bundleId: bundle.bundleId,
    before: bundle.priceBeforeCardFeeIncGst,
    after: bundle.proposedPriceIncGst,
  }));
  console.log('No feed supplied. Preview uses the checked-in customer-facing catalogue.');
  console.log(JSON.stringify({ cardFeeInclusion: beforeAfter }, null, 2));
  process.exit(0);
}

const feedCsv = readFileSync(feedPath, 'utf8');
const result = refreshFromFeed({
  feedCsv,
  products: products.map((product) => ({ id: product.id, category: product.category, mpn: product.mpn })),
  bundles: bundles.map((bundle) => ({ id: bundle.id, name: bundle.name })),
});

const outDir = join(root, 'src', 'data', 'shop');
writeFileSync(join(outDir, 'proposed-prices-customer-facing.json'), `${JSON.stringify({
  status: result.status,
  note: 'Proposed prices only. Not approved. Prices include GST. No dealer costs.',
  bundles: result.bundles,
  products: result.products,
}, null, 2)}\n`);
writeFileSync(join(outDir, 'ranked-catalogue-customer-facing.json'), `${JSON.stringify({
  status: result.status,
  note: 'Customer-facing ranked catalogue. Prices are null until approved.',
  categories: result.ranked,
}, null, 2)}\n`);
console.log('Wrote customer-facing proposed prices and ranked catalogue.');
