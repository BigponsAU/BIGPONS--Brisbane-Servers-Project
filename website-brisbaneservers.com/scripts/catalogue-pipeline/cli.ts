/**
 * Catalogue pipeline CLI. Run from website-brisbaneservers.com:
 *
 *   npx tsx scripts/catalogue-pipeline/cli.ts draft   --private ~/bigpons-private --feed feeds/2026-12-07/datafeed.zip
 *   npx tsx scripts/catalogue-pipeline/cli.ts approve --private ~/bigpons-private --date 2026-12-07 --auto --by MO
 *   npx tsx scripts/catalogue-pipeline/cli.ts approve --private ~/bigpons-private --date 2026-12-07 --bulk-category networking --by MO
 *   npx tsx scripts/catalogue-pipeline/cli.ts approve --private ~/bigpons-private --date 2026-12-07 --reviewed review.csv
 *   npx tsx scripts/catalogue-pipeline/cli.ts apply   --private ~/bigpons-private --date 2026-12-07
 *
 * Inputs and outputs live in the private folder, never in the repo.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { unzipSync, strFromU8 } from 'fflate';
import { parseCsvObjects } from './csv';
import { assertOutsideRepo, patchPricesSource } from './approve';
import { suggestBundles, type PairingRule } from './bundles';
import { buildDraft, readReviewed, toReviewCsv, type CuratedRange } from './draft';
import { parseDickerFeed } from './feed';
import { autoApprovals, bulkApprove, summarise, DEFAULT_POLICY, type ReviewPolicy } from './review';
import { DEFAULT_SETTINGS, type Approval, type DraftRow, type MarketPrice, type PreviousApproved, type PricingSettings, type WatchEntry } from './types';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..', '..');
const pricesPath = join(repoRoot, 'website-brisbaneservers.com', 'src', 'data', 'shop', 'prices.ts');

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);
const readJson = <T>(path: string, fallback: T): T => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback);

function readFeedText(path: string): string {
  const buf = readFileSync(path);
  if (path.toLowerCase().endsWith('.zip')) {
    const files = unzipSync(new Uint8Array(buf));
    const name = Object.keys(files).find((n) => n.toLowerCase().endsWith('.csv'));
    if (!name) throw new Error('No CSV inside the zip');
    return strFromU8(files[name]);
  }
  return buf.toString('utf8');
}

function readWatchlist(path: string): WatchEntry[] {
  return parseCsvObjects(readFileSync(path, 'utf8')).map((r) => ({
    id: r.id, sku: r.sku, title: r.title, mpn: r.mpn || undefined, category: r.category, brand: r.brand,
    featured: /^y/i.test(r.featured ?? ''), freightExCents: Math.round(Number(r.freight_ex || 0) * 100),
    minStock: r.min_stock ? Number(r.min_stock) : undefined,
  }));
}

function readMarket(path: string): MarketPrice[] {
  if (!existsSync(path)) return [];
  return parseCsvObjects(readFileSync(path, 'utf8')).map((r) => ({
    sku: r.sku.toUpperCase(), retailer: r.retailer, url: r.url,
    priceIncCents: Math.round(Number(r.price_inc) * 100), seenOn: r.seen_on,
  }));
}

function main() {
  const command = process.argv[2];
  const priv = resolve(arg('private') ?? '');
  if (!arg('private')) throw new Error('--private <folder outside the repo> is required');
  assertOutsideRepo(priv, repoRoot);
  const config = readJson<{ settings?: PricingSettings; policy?: ReviewPolicy; range?: CuratedRange; pairingRules?: PairingRule[] }>(join(priv, 'config.json'), {});
  const settings = config.settings ?? DEFAULT_SETTINGS;
  const date = arg('date') ?? new Date().toISOString().slice(0, 10);
  const outDir = join(priv, 'out', date);
  mkdirSync(outDir, { recursive: true });

  if (command === 'draft') {
    const feedPath = resolve(priv, arg('feed') ?? '');
    const feed = parseDickerFeed(readFeedText(feedPath));
    const previous = readJson<PreviousApproved[]>(join(priv, 'approved.json'), []);
    const rows = buildDraft(feed, readWatchlist(join(priv, 'watchlist.csv')), {
      settings, policy: config.policy ?? DEFAULT_POLICY, previous, market: readMarket(join(priv, 'market.csv')), range: config.range,
    });
    writeFileSync(join(outDir, 'draft.json'), JSON.stringify(rows, null, 2));
    writeFileSync(join(outDir, 'review.csv'), toReviewCsv(rows));
    writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summarise(rows), null, 2));
    const suggestions = suggestBundles(rows, config.pairingRules ?? [], settings);
    writeFileSync(join(outDir, 'bundles.suggested.json'), JSON.stringify(suggestions, null, 2));
    console.log(JSON.stringify(summarise(rows), null, 2));
    return;
  }

  const rows = JSON.parse(readFileSync(join(outDir, 'draft.json'), 'utf8')) as DraftRow[];
  const approvalsPath = join(outDir, 'approvals.json');
  if (command === 'approve') {
    const by = arg('by') ?? 'rules';
    const list: Approval[] = readJson<Approval[]>(approvalsPath, []);
    if (flag('auto')) list.push(...autoApprovals(rows, date, 'rules'));
    const bulkCategory = arg('bulk-category');
    const bulkBrand = arg('bulk-brand');
    if (bulkCategory || bulkBrand) {
      const result = bulkApprove(rows, { category: bulkCategory, brand: bulkBrand }, date, by);
      list.push(...result.approvals);
      if (result.skipped.length) console.log('Skipped:', JSON.stringify(result.skipped, null, 2));
    }
    const reviewed = arg('reviewed');
    if (reviewed) {
      const result = readReviewed(readFileSync(resolve(priv, reviewed), 'utf8'), rows, date, settings);
      list.push(...result.approvals);
      if (result.errors.length) console.log('Not approved:', result.errors.join('\n'));
    }
    const unique = [...new Map(list.map((a) => [a.id, a])).values()];
    writeFileSync(approvalsPath, JSON.stringify(unique, null, 2));
    console.log(`${unique.length} approvals recorded in ${approvalsPath}`);
    return;
  }

  if (command === 'apply') {
    const approvals = JSON.parse(readFileSync(approvalsPath, 'utf8')) as Approval[];
    const known = approvals.filter((a) => readFileSync(pricesPath, 'utf8').includes(`'${a.id}'`));
    const missing = approvals.filter((a) => !known.includes(a));
    if (missing.length) console.log(`No prices.ts entry yet for: ${missing.map((m) => m.id).join(', ')} (add the product first)`);
    writeFileSync(pricesPath, patchPricesSource(readFileSync(pricesPath, 'utf8'), known));
    const approvedPath = join(priv, 'approved.json');
    const prev = new Map(readJson<PreviousApproved[]>(approvedPath, []).map((p) => [p.id, p]));
    for (const a of approvals) {
      const row = rows.find((r) => r.id === a.id);
      prev.set(a.id, { id: a.id, priceIncCents: a.priceIncCents, costExCents: row?.costExCents ?? null, approvedOn: a.approvedOn });
    }
    writeFileSync(approvedPath, JSON.stringify([...prev.values()], null, 2));
    console.log(`prices.ts updated for ${known.length} ids. Review the diff, then open a PR. PRICES_APPROVED is not changed by this tool.`);
    return;
  }
  throw new Error('Usage: cli.ts draft|approve|apply --private <folder>');
}

main();
