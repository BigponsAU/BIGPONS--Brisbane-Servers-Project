import { describe, expect, it } from 'vitest';
import { patchPricesSource, assertOutsideRepo } from './approve';
import { proposeBundleDiscount, reachableSelections, suggestBundles, type PairingRule } from './bundles';
import { parseCsv, parseCsvObjects, toCsv } from './csv';
import { buildDraft, discoverNewSkus, readReviewed, toReviewCsv, type CuratedRange } from './draft';
import { normaliseSku, parseDickerFeed } from './feed';
import { marginAt, maxSafeDiscountPercent, priceForMargin, priceLine, rrpCeilingIncCents } from './pricing';
import { autoApprovals, bulkApprove, classify, summarise, validateApproval } from './review';
import { DEFAULT_SETTINGS, type PreviousApproved, type WatchEntry } from './types';
import type { BundleTemplate } from '../../src/lib/shop/bundle-pricing';

const HEADER = 'StockCode,Vendor,VendorStockCode,StockDescription,PrimaryCategory,SecondaryCategory,TertiaryCategory,RRPEx,DealerEx,StockAvailable,ETA,Status,Type\n';
const feedLine = (sku: string, vendor: string, desc: string, cat: string, rrp: string, cost: string, stock: string, status = 'A') =>
  `${sku},${vendor},${sku},"${desc}",${cat},SUB,,${rrp},${cost},${stock},,${status},StockedItem\n`;

const FEED = HEADER +
  feedLine('900-5G172-2560-000', 'NVIDIA', 'RTX A400, 4GB', 'COMPONENTS', '450.00', '299.00', '159') +
  feedLine('ST20000NM002H', 'SEAGATE', 'EXOS 20TB', 'STORAGE', '1900.00', '1355.00', '136') +
  feedLine('SW1', 'TPLINK', 'SWITCH, 8 PORT', 'NETWORKING', '300.00', '180.00', '40') +
  feedLine('RT1', 'TPLINK', 'ROUTER', 'NETWORKING', '400.00', '250.00', '40') +
  feedLine('OOS1', 'TPLINK', 'OUT OF STOCK ITEM', 'NETWORKING', '400.00', '250.00', '0') +
  feedLine('OLD1', 'TPLINK', 'OLD ITEM', 'NETWORKING', '400.00', '250.00', '10', 'D') +
  feedLine('NOCOST', 'TPLINK', 'NO COST', 'NETWORKING', '400.00', '', '10') +
  feedLine('SVC1', 'LUMIFY', 'COURSE', 'SOFTWARE', '1000.00', '900.00', '999999999');

describe('csv', () => {
  it('parses quotes, commas and CRLF', () => {
    expect(parseCsv('a,b\r\n"x,1","y ""q"""\r\n')).toEqual([['a', 'b'], ['x,1', 'y "q"']]);
  });
  it('round trips through toCsv', () => {
    const text = toCsv(['a', 'b'], [['x,1', 'y "q"']]);
    expect(parseCsvObjects(text)).toEqual([{ a: 'x,1', b: 'y "q"' }]);
  });
});

describe('feed', () => {
  const rows = parseDickerFeed(FEED);
  it('normalises SKUs and cents', () => {
    expect(normaliseSku(' st 2000 ')).toBe('ST2000');
    const a400 = rows.find((r) => r.sku === '900-5G172-2560-000')!;
    expect(a400.dealerExCents).toBe(29900);
    expect(a400.rrpExCents).toBe(45000);
    expect(a400.stock).toBe(159);
  });
  it('treats 999999999 as unlimited and flags missing cost', () => {
    expect(rows.find((r) => r.sku === 'SVC1')!.stockUnlimited).toBe(true);
    expect(rows.find((r) => r.sku === 'NOCOST')!.issues).toContain('missing cost');
  });
});

describe('pricing', () => {
  it('still computes the old 15% sheet figure as a reference only', () => {
    expect(priceForMargin(29900, 0.15)).toBe(40600);
  });
  it('prices the RTX A400 at the top of the market when that holds the 10% floor', () => {
    const r = priceLine({ costExCents: 29900, rrpExCents: 45000, marketHighIncCents: 38435 });
    expect(r.floorIncCents).toBe(38300);
    expect(r.ceilingIncCents).toBe(49500);
    expect(r.suggestedIncCents).toBe(38400);
    expect(r.proposedIncCents).toBe(38400);
    expect(r.marginAtProposed!).toBeGreaterThanOrEqual(0.1);
    expect(r.marginAtProposed!).toBeLessThan(0.15);
    // One unit earns less than the A$75 per-order gross profit floor, so the order needs 3 units.
    expect(r.gpAtProposedCents!).toBeLessThan(7500);
    expect(r.minQtyForGpFloor).toBe(3);
    expect(r.gate).toBe('OK');
  });
  it('is quote-only when the market high is below the 10% floor', () => {
    const r = priceLine({ costExCents: 29900, rrpExCents: 45000, marketHighIncCents: 34900 });
    expect(r.gate).toBe('QUOTE_ONLY');
    expect(r.proposedIncCents).toBeNull();
  });
  it('does not propose a price without market data', () => {
    const r = priceLine({ costExCents: 29900, rrpExCents: 45000 });
    expect(r.gate).toBe('NO_MARKET');
    expect(r.proposedIncCents).toBeNull();
    expect(r.floorIncCents).toBe(38300);
  });
  it('never prices above RRP', () => {
    const r = priceLine({ costExCents: 100000, rrpExCents: 150000, marketHighIncCents: 200000 });
    expect(r.proposedIncCents).toBe(rrpCeilingIncCents(150000));
    expect(r.cappedByRrp).toBe(true);
    expect(r.gate).toBe('OK');
  });
  it('reports a healthy line as OK with a floor below the proposal', () => {
    const r = priceLine({ costExCents: 135500, rrpExCents: 190000, marketHighIncCents: 183500 });
    expect(r.gate).toBe('OK');
    expect(r.proposedIncCents).toBe(183500);
    expect(r.floorIncCents).toBeLessThan(r.proposedIncCents!);
    expect(marginAt(r.floorIncCents, 135500).margin).toBeGreaterThanOrEqual(0.1 - 1e-6);
  });
  it('returns NO_DATA without a cost', () => {
    expect(priceLine({ costExCents: null, rrpExCents: 1000 }).gate).toBe('NO_DATA');
  });
  it('finds a safe bundle discount and never breaches the floor', () => {
    const lines = [
      { sellIncCents: 100000, costExCents: 70000 },
      { sellIncCents: 50000, costExCents: 33000 },
    ];
    const pct = maxSafeDiscountPercent(lines);
    expect(pct).toBeGreaterThan(0);
    const after = lines.map((l) => ({ ...l, sellIncCents: Math.round(l.sellIncCents * (1 - pct / 100)) }));
    const sell = after.reduce((s, l) => s + l.sellIncCents, 0);
    const m = marginAt(sell, 103000);
    expect(m.margin).toBeGreaterThanOrEqual(DEFAULT_SETTINGS.floorMargin - 1e-6);
    expect(maxSafeDiscountPercent([{ sellIncCents: 100000, costExCents: 96000 }])).toBe(0);
  });
});

const watch = (id: string, sku: string, category: string, extra: Partial<WatchEntry> = {}): WatchEntry => ({
  id, sku, title: id, category, brand: 'TPLINK', featured: false, freightExCents: 0, ...extra,
});

const shopMarket = (
  sku: string,
  priceIncCents: number,
): { sku: string; retailer: string; url: string; priceIncCents: number; seenOn: string } => ({
  sku, retailer: 'x', url: 'u', priceIncCents, seenOn: '2026-12-07',
});

describe('draft and flags', () => {
  const feed = parseDickerFeed(FEED);
  const entries = [
    watch('sw1', 'SW1', 'networking'),
    watch('rt1', 'RT1', 'networking'),
    watch('oos1', 'OOS1', 'networking'),
    watch('old1', 'OLD1', 'networking'),
    watch('nocost', 'NOCOST', 'networking'),
    watch('gone', 'NOPE', 'networking'),
    watch('a400', '900-5G172-2560-000', 'graphics', { brand: 'NVIDIA' }),
  ];
  const market = [
    shopMarket('SW1', 25000),
    shopMarket('RT1', 35000),
    shopMarket('OOS1', 35000),
    shopMarket('OLD1', 35000),
    shopMarket('900-5G172-2560-000', 38400),
  ];
  const first = buildDraft(feed, entries, { market });
  const byId = (rows: typeof first, id: string) => rows.find((r) => r.id === id)!;

  it('sends first-time rows to review as NEW_SKU', () => {
    expect(byId(first, 'sw1').flags).toContain('NEW_SKU');
    expect(byId(first, 'sw1').disposition).toBe('REVIEW');
  });
  it('holds out of stock, discontinued and missing rows', () => {
    expect(byId(first, 'oos1').disposition).toBe('HOLD');
    expect(byId(first, 'old1').disposition).toBe('HOLD');
    expect(byId(first, 'gone').flags).toContain('NOT_IN_FEED');
  });
  it('flags missing data and below-floor rows', () => {
    expect(byId(first, 'nocost').flags).toContain('MISSING_DATA');
    expect(byId(first, 'a400').flags).toContain('MIN_QTY_FOR_GP');
    expect(byId(first, 'a400').flags).not.toContain('BELOW_FLOOR');
  });

  const previous: PreviousApproved[] = [
    { id: 'sw1', priceIncCents: byId(first, 'sw1').price!.proposedIncCents!, costExCents: 18000, approvedOn: '2026-12-01' },
    { id: 'rt1', priceIncCents: 20000, costExCents: 25000, approvedOn: '2026-12-01' },
  ];
  const second = buildDraft(feed, entries, { previous, market });
  it('auto-qualifies an unchanged, healthy, previously approved row', () => {
    expect(byId(second, 'sw1').disposition).toBe('AUTO');
  });
  it('flags a big price move', () => {
    const rt = byId(second, 'rt1');
    expect(rt.flags).toContain('PRICE_CHANGE_OVER_X');
    expect(rt.disposition).toBe('REVIEW');
  });
  it('flags a cost jump', () => {
    const moved = buildDraft(feed, entries, {
      previous: [{ id: 'sw1', priceIncCents: 99999, costExCents: 15000, approvedOn: '2026-12-01' }],
      market,
    });
    expect(byId(moved, 'sw1').flags).toContain('COST_JUMP');
  });
  it('flags quote-only when the market high is below the 10% floor', () => {
    const rows = buildDraft(feed, entries, {
      previous,
      market: [shopMarket('SW1', 20000), shopMarket('RT1', 35000), shopMarket('900-5G172-2560-000', 38400)],
    });
    expect(byId(rows, 'sw1').flags).toContain('QUOTE_ONLY');
    expect(byId(rows, 'sw1').disposition).toBe('REVIEW');
    expect(byId(rows, 'sw1').price!.proposedIncCents).toBeNull();
  });
  it('flags a watched row with no market data', () => {
    const rows = buildDraft(feed, [watch('sw1', 'SW1', 'networking')], { previous });
    expect(byId(rows, 'sw1').flags).toContain('NO_MARKET');
    expect(byId(rows, 'sw1').disposition).toBe('REVIEW');
  });
  it('summarises and exports the review sheet without AUTO rows', () => {
    const s = summarise(second);
    expect(s.auto).toBe(1);
    const csv = toReviewCsv(second);
    expect(csv).not.toContain(',AUTO,');
    expect(csv.split('\n')[0]).toContain('cost_ex_PRIVATE');
  });
  it('classifies by flag', () => {
    expect(classify([])).toBe('AUTO');
    expect(classify(['LOW_STOCK'])).toBe('AUTO');
    expect(classify(['MIN_QTY_FOR_GP'])).toBe('AUTO');
    expect(classify(['NEW_SKU'])).toBe('REVIEW');
    expect(classify(['OUT_OF_STOCK', 'NEW_SKU'])).toBe('HOLD');
  });

  describe('approval', () => {
    it('auto approvals only cover AUTO rows', () => {
      const approvals = autoApprovals(second, '2026-12-07');
      expect(approvals.map((a) => a.id)).toEqual(['sw1']);
      expect(approvals[0].basis).toBe('AUTO_RULE');
    });
    it('bulk approves a category but never hard-flagged rows', () => {
      const { approvals, skipped } = bulkApprove(first, { category: 'networking' }, '2026-12-07', 'MO');
      const ids = approvals.map((a) => a.id);
      expect(ids).toContain('sw1');
      expect(ids).toContain('rt1');
      expect(ids).not.toContain('nocost');
      expect(skipped.some((s) => s.id === 'nocost')).toBe(true);
      expect(ids).not.toContain('oos1');
    });
    it('bulk approval can be limited to named flags', () => {
      const { approvals } = bulkApprove(second, { category: 'networking', onlyFlags: ['PRICE_CHANGE_OVER_X'] }, '2026-12-07', 'MO');
      expect(approvals.map((a) => a.id)).toEqual(['rt1']);
    });
    it('rejects a manual price above RRP or below the floor', () => {
      const sw = byId(first, 'sw1');
      expect(validateApproval(sw, sw.price!.ceilingIncCents! + 100)).toContain('price is above RRP');
      expect(validateApproval(sw, sw.price!.floorIncCents - 100)).toContain('price is below the margin floor');
      expect(validateApproval(sw, sw.price!.proposedIncCents!)).toEqual([]);
    });
    it('reads a reviewed sheet', () => {
      const csv = toReviewCsv(first).split('\n');
      const header = csv[0].split(',');
      const rows = csv.slice(1).filter(Boolean).map((line) => {
        const cells = line.split(',');
        if (cells[0] === 'sw1') {
          cells[header.indexOf('approve_YN')] = 'Y';
          cells[header.indexOf('initials')] = 'MO';
        }
        if (cells[0] === 'rt1') cells[header.indexOf('approve_YN')] = 'Y'; // no initials
        return cells.join(',');
      });
      const out = readReviewed([csv[0], ...rows].join('\n'), first, '2026-12-07');
      expect(out.approvals.map((a) => a.id)).toEqual(['sw1']);
      expect(out.errors.join(' ')).toContain('initials missing');
    });
  });
});

describe('discovery in the curated range', () => {
  const feed = parseDickerFeed(FEED);
  const range: CuratedRange = {
    discoverCategories: ['NETWORKING'],
    categoryMap: { NETWORKING: 'networking' },
    discoverVendors: [],
    minStock: 5,
    maxNewPerRun: 5,
    maxRrpExCents: 100000,
  };
  it('finds in-stock healthy SKUs in curated categories only and routes them to review', () => {
    const found = discoverNewSkus(feed, new Set(['SW1']), range, DEFAULT_SETTINGS);
    expect(found.map((f) => f.sku)).toEqual(['RT1']);
    const rows = buildDraft(feed, [watch('sw1', 'SW1', 'networking')], { range });
    const added = rows.find((r) => r.sku === 'RT1')!;
    expect(added.disposition).toBe('REVIEW');
    expect(rows.some((r) => r.sku === 'SVC1')).toBe(false);
  });
});

describe('prices.ts patching', () => {
  const source = "export const prices = {\n  'a': { priceIncGstCents: null, approvedOn: null, validDays: 7 },\n  'b': { priceIncGstCents: null, approvedOn: null, validDays: 7 },\n};\n";
  it('updates only the named entry', () => {
    const out = patchPricesSource(source, [{ id: 'a', priceIncCents: 12300, approvedOn: '2026-12-07', basis: 'MANUAL', by: 'MO' }]);
    expect(out).toContain("'a': { priceIncGstCents: 12300, approvedOn: '2026-12-07', validDays: 7 }");
    expect(out).toContain("'b': { priceIncGstCents: null");
  });
  it('rejects unknown ids and bad dates', () => {
    expect(() => patchPricesSource(source, [{ id: 'zz', priceIncCents: 100, approvedOn: '2026-12-07', basis: 'AUTO_RULE', by: 'x' }])).toThrow();
    expect(() => patchPricesSource(source, [{ id: 'a', priceIncCents: 100, approvedOn: 'tomorrow', basis: 'AUTO_RULE', by: 'x' }])).toThrow();
  });
  it('refuses private paths inside the repo', () => {
    expect(() => assertOutsideRepo('/repo/website/private', '/repo')).toThrow();
    expect(() => assertOutsideRepo('/home/me/bigpons-private', '/repo')).not.toThrow();
  });
});

describe('bundle suggestions from pairing rules', () => {
  const feed = parseDickerFeed(FEED);
  const prev: PreviousApproved[] = [
    { id: 'sw1', priceIncCents: 25000, costExCents: 18000, approvedOn: '2026-12-01' },
    { id: 'rt1', priceIncCents: 35000, costExCents: 25000, approvedOn: '2026-12-01' },
  ];
  const market = [shopMarket('SW1', 25000), shopMarket('RT1', 35000)];
  const rows = buildDraft(feed, [watch('sw1', 'SW1', 'networking'), watch('rt1', 'RT1', 'routers')], { previous: prev, market });
  const rules: PairingRule[] = [
    {
      id: 'network-starter', name: 'Network Starter', tagline: 't', audience: 'a',
      slots: [
        { role: 'Router', required: true, qty: 1, categories: ['routers'] },
        { role: 'Switch', required: true, qty: 1, categories: ['networking'] },
        { role: 'UPS', required: false, qty: 1, categories: ['ups'] },
      ],
    },
    { id: 'needs-ups', name: 'X', tagline: 't', audience: 'a', slots: [{ role: 'UPS', required: true, qty: 1, categories: ['ups'] }] },
  ];
  const out = suggestBundles(rows, rules);
  it('builds a template from AUTO rows and skips rules with a missing required slot', () => {
    expect(rows.every((r) => r.disposition === 'AUTO')).toBe(true);
    expect(out).toHaveLength(1);
    const t = out[0].template;
    expect(t.slots.map((s) => s.role)).toEqual(['Router', 'Switch']);
    expect(t.discountPercent).toBeGreaterThanOrEqual(0);
    expect(t.discountPercent).toBeLessThanOrEqual(10);
  });
  it('keeps every reachable composition above the floor at the proposed discount', () => {
    const t: BundleTemplate = out[0].template;
    const parts = (id: string) => {
      const r = rows.find((x) => x.id === id);
      return r ? { sellIncCents: r.price!.proposedIncCents!, costExCents: r.costExCents! } : null;
    };
    expect(reachableSelections(t).length).toBeGreaterThan(1);
    const proposal = proposeBundleDiscount(t, parts)!;
    expect(proposal.percent).toBe(t.discountPercent);
  });
});
