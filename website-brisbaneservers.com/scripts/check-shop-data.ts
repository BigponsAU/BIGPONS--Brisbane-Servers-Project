/**
 * Build-time shop catalogue checks.
 *
 * A null price with a null approvedOn is the unapproved state and is allowed.
 * approvedOn is required only when priceIncGstCents is a number. Requiring a
 * date on every null row would fail the build for the whole quote-only phase.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';
import { bundles } from '../src/data/shop/bundles';
import { categories } from '../src/data/shop/categories';
import { policyBlocks, type PolicyBlock } from '../src/data/shop/policies';
import { prices, PRICES_APPROVED, type PriceEntry } from '../src/data/shop/prices';
import { products } from '../src/data/shop/products';
import { services } from '../src/data/shop/services';
import type { Bundle, Product, ServiceAddOn } from '../src/data/shop/types';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

export interface ShopIssue {
  code: string;
  message: string;
}

export interface ShopCheckResult {
  name: string;
  passed: boolean;
  message: string;
}

const FORBIDDEN_PATTERNS: { label: string; pattern: RegExp }[] = [
  { label: 'DealerEx', pattern: /dealerex/i },
  { label: 'RRPEx', pattern: /rrpex/i },
  { label: 'authorised reseller', pattern: /authorised reseller/i },
  { label: 'authorized reseller', pattern: /authorized reseller/i },
  { label: 'certified partner', pattern: /certified partner/i },
  { label: 'per hour', pattern: /per hour/i },
  { label: 'hourly', pattern: /hourly/i },
  { label: 'surcharge', pattern: /surcharge/i },
  { label: 'dollar amount', pattern: /\$\d/ },
  { label: 'buy', pattern: /\bbuy\b(?!\s+now\b)/i },
];

export function checkPrices(
  table: Record<string, PriceEntry>,
  pricesApproved: boolean,
): ShopIssue[] {
  const issues: ShopIssue[] = [];
  for (const [id, entry] of Object.entries(table)) {
    if (entry.priceIncGstCents !== null && !pricesApproved) {
      issues.push({
        code: 'PRICE_NOT_APPROVED',
        message: `${id} has a price while PRICES_APPROVED is false`,
      });
    }
    if (entry.priceIncGstCents !== null && !entry.approvedOn) {
      issues.push({
        code: 'PRICE_MISSING_APPROVAL_DATE',
        message: `${id} has a price and no approvedOn date`,
      });
    }
  }
  return issues;
}

export function checkBundleReferences(
  bundleRows: Bundle[],
  productRows: Product[],
  serviceRows: ServiceAddOn[],
): ShopIssue[] {
  const productIds = new Set(productRows.map((product) => product.id));
  const serviceIds = new Set(serviceRows.map((service) => service.id));
  const issues: ShopIssue[] = [];
  for (const bundle of bundleRows) {
    for (const item of bundle.includes) {
      if (!productIds.has(item.productId)) {
        issues.push({
          code: 'UNKNOWN_PRODUCT',
          message: `${bundle.id} includes unknown product ${item.productId}`,
        });
      }
    }
    for (const item of bundle.services) {
      if (!serviceIds.has(item.serviceId)) {
        issues.push({
          code: 'UNKNOWN_SERVICE',
          message: `${bundle.id} includes unknown service ${item.serviceId}`,
        });
      }
    }
  }
  return issues;
}

export function isLiveShopPage(source: string): boolean {
  return /export\s+const\s+live\s*=\s*true\b/.test(source);
}

export function checkLivePlaceholderRefs(
  pages: { path: string; source: string }[],
  productRows: Product[],
  bundleRows: Bundle[],
): ShopIssue[] {
  const placeholders = [...productRows, ...bundleRows].filter((item) => item.placeholder);
  const issues: ShopIssue[] = [];
  for (const page of pages) {
    if (!isLiveShopPage(page.source)) continue;
    for (const item of placeholders) {
      if (page.source.includes(item.id) || page.source.includes(item.slug)) {
        issues.push({
          code: 'LIVE_PLACEHOLDER',
          message: `${page.path} is live and references placeholder ${item.id}`,
        });
      }
    }
  }
  return issues;
}

const RESERVED_SLUGS = new Set([
  'quote',
  'category',
  'catalogue',
  'search',
  'bundles',
  'policies',
  'terms',
  'checkout',
  'order',
  'buy',
  'basket',
]);

export function checkDuplicateSlugs(productRows: Product[], bundleRows: Bundle[]): ShopIssue[] {
  const seen = new Map<string, string>();
  const issues: ShopIssue[] = [];
  for (const item of [...productRows, ...bundleRows]) {
    const previous = seen.get(item.slug);
    if (previous) {
      issues.push({
        code: 'DUPLICATE_SLUG',
        message: `${item.id} reuses slug ${item.slug} from ${previous}`,
      });
    } else if (RESERVED_SLUGS.has(item.slug)) {
      issues.push({
        code: 'RESERVED_SLUG',
        message: `${item.id} uses reserved slug ${item.slug}`,
      });
    } else {
      seen.set(item.slug, item.id);
    }
  }
  return issues;
}

export function checkProductCategories(productRows: Product[], categorySlugs: string[]): ShopIssue[] {
  const known = new Set(categorySlugs);
  return productRows
    .filter((product) => !known.has(product.category))
    .map((product) => ({
      code: 'UNKNOWN_CATEGORY',
      message: `${product.id} uses unknown category ${product.category}`,
    }));
}

export function checkLivePolicyBlocks(blocks: PolicyBlock[], shopLive: boolean): ShopIssue[] {
  if (!shopLive) return [];
  return blocks
    .filter((block) => block.tbd)
    .map((block) => ({
      code: 'TBD_WHILE_LIVE',
      message: `${block.id} is still marked tbd while PUBLIC_SHOP_LIVE is set`,
    }));
}

export function checkForbiddenCopy(files: { path: string; source: string }[]): ShopIssue[] {
  const issues: ShopIssue[] = [];
  for (const file of files) {
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.pattern.test(file.source)) {
        issues.push({
          code: 'FORBIDDEN_COPY',
          message: `${file.path} matches ${rule.label}`,
        });
      }
    }
  }
  return issues;
}

function walkFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      found.push(...walkFiles(full));
    } else {
      found.push(full);
    }
  }
  return found;
}

function readShopSources(dir: string): { path: string; source: string }[] {
  return walkFiles(dir).map((full) => ({
    path: relative(projectRoot, full).replace(/\\/g, '/'),
    source: readFileSync(full, 'utf8'),
  }));
}

function readShopFile(full: string): { path: string; source: string }[] {
  if (!existsSync(full)) return [];
  return [
    {
      path: relative(projectRoot, full).replace(/\\/g, '/'),
      source: readFileSync(full, 'utf8'),
    },
  ];
}

export function collectShopIssues(): ShopIssue[] {
  const shopDataDir = join(projectRoot, 'src', 'data', 'shop');
  const shopPagesDir = join(projectRoot, 'src', 'pages', 'shop');
  const dataFiles = readShopSources(shopDataDir);
  const pageFiles = readShopSources(shopPagesDir);
  const copyFiles = [
    ...dataFiles,
    ...pageFiles,
    ...readShopSources(join(projectRoot, 'src', 'components', 'shop')),
    ...readShopSources(join(projectRoot, 'src', 'lib', 'shop')),
    ...readShopSources(join(projectRoot, 'src', 'pages', '_api', 'shop')),
    ...readShopFile(join(projectRoot, 'src', 'scripts', 'shop-basket.ts')),
    ...readShopFile(join(projectRoot, 'src', 'scripts', 'shop-basket-page.ts')),
  ];
  const shopLive = process.env.PUBLIC_SHOP_LIVE === '1';
  return [
    ...checkPrices(prices, PRICES_APPROVED),
    ...checkBundleReferences(bundles, products, services),
    ...checkDuplicateSlugs(products, bundles),
    ...checkProductCategories(
      products,
      categories.map((category) => category.slug),
    ),
    ...checkLivePolicyBlocks(policyBlocks, shopLive),
    ...checkLivePlaceholderRefs(pageFiles, products, bundles),
    ...checkForbiddenCopy(copyFiles),
  ];
}

export function checkShopData(): ShopCheckResult {
  const issues = collectShopIssues();
  if (issues.length === 0) {
    return {
      name: 'Shop catalogue',
      passed: true,
      message: 'Shop data passed placeholder, price, reference, and copy checks',
    };
  }
  return {
    name: 'Shop catalogue',
    passed: false,
    message: issues.map((issue) => `${issue.code}: ${issue.message}`).join('; '),
  };
}

const invokedDirectly = process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/check-shop-data.ts');
if (invokedDirectly) {
  const result = checkShopData();
  console.log(result.passed ? result.message : result.message);
  process.exit(result.passed ? 0 : 1);
}
