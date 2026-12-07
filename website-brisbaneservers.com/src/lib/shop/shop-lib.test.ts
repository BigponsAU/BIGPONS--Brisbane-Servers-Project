import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { allBundlePartIds, bundleTemplates } from '../../data/shop/bundle-templates';
import { featuredPool, FEATURED_APPROVED } from '../../data/shop/featured';
import { prices, PRICES_APPROVED } from '../../data/shop/prices';
import {
  defaultSelection,
  normaliseSelection,
  priceBundle,
  validateBundleTemplate,
  type BundleTemplate,
} from './bundle-pricing';
import { checkFeaturedPool, isFeaturedEligible, rotationIndex, selectRotation } from './featured';

const tpl: BundleTemplate = {
  id: 't', slug: 't', name: 'T', tagline: '', audience: '', placeholder: false, discountPercent: 5,
  slots: [
    { id: 'r', role: 'Router', required: true, qty: 1, minQty: 1, maxQty: 1, options: [
      { partId: 'r1', name: 'R1', brand: 'b', mpn: 'm' }, { partId: 'r2', name: 'R2', brand: 'b', mpn: 'm' } ] },
    { id: 's', role: 'Switch', required: true, qty: 1, minQty: 1, maxQty: 3, options: [{ partId: 's1', name: 'S1', brand: 'b', mpn: 'm' }] },
    { id: 'ap', role: 'AP', required: false, qty: 2, minQty: 1, maxQty: 6, options: [{ partId: 'a1', name: 'A1', brand: 'b', mpn: 'm' }] },
  ],
};
const price = (id: string) => ({ r1: 40000, r2: 60000, s1: 30000, a1: 20000 } as Record<string, number>)[id] ?? null;

describe('bundle pricing', () => {
  it('prices the default package with the discount', () => {
    const p = priceBundle(tpl, price);
    expect(p.separateIncCents).toBe(40000 + 30000 + 2 * 20000);
    expect(p.discountIncCents).toBe(5500);
    expect(p.bundleIncCents).toBe(110000 - 5500);
  });
  it('recalculates when an optional part is removed', () => {
    const p = priceBundle(tpl, price, { included: { ap: false } });
    expect(p.separateIncCents).toBe(70000);
    expect(p.bundleIncCents).toBe(70000 - 3500);
  });
  it('recalculates on swap and quantity, clamped to the range', () => {
    const p = priceBundle(tpl, price, { chosen: { r: 'r2' }, qty: { s: 99 } });
    expect(p.lines.find((l) => l.slotId === 's')!.qty).toBe(3);
    expect(p.lines.find((l) => l.slotId === 'r')!.partId).toBe('r2');
  });
  it('never lets a required slot be removed or an unknown part be chosen', () => {
    const sel = normaliseSelection(tpl, { included: { r: false }, chosen: { r: 'nope' } });
    expect(sel.included.r).toBe(true);
    expect(sel.chosen.r).toBe('r1');
  });
  it('returns no totals while any price is unapproved', () => {
    const p = priceBundle(tpl, (id) => (id === 'r1' ? null : price(id)));
    expect(p.complete).toBe(false);
    expect(p.bundleIncCents).toBeNull();
    expect(p.missingPartIds).toEqual(['r1']);
  });
  it('validates a template', () => {
    expect(validateBundleTemplate(tpl, new Set(['r1', 'r2', 's1', 'a1']))).toEqual([]);
    expect(validateBundleTemplate({ ...tpl, discountPercent: 20 }, new Set(['r1', 'r2', 's1', 'a1'])).length).toBeGreaterThan(0);
    expect(validateBundleTemplate(tpl, new Set(['r1'])).length).toBeGreaterThan(0);
    expect(defaultSelection(tpl).qty.ap).toBe(2);
  });
  it('shipped bundle templates are valid and every part has a null price entry', () => {
    for (const t of bundleTemplates) expect(validateBundleTemplate(t, allBundlePartIds())).toEqual([]);
    for (const id of allBundlePartIds()) expect(prices[id]).toBeDefined();
  });
});

describe('featured rotation', () => {
  const pool = ['a', 'b', 'c', 'd', 'e'];
  it('is stable inside a period and wraps through the pool', () => {
    const mon = new Date('2026-12-07T00:00:00+10:00');
    const sat = new Date('2026-12-12T20:00:00+10:00');
    expect(selectRotation(pool, mon, 2, 7)).toEqual(selectRotation(pool, sat, 2, 7));
    const seen = new Set<string>();
    for (let week = 0; week < 6; week += 1) {
      for (const x of selectRotation(pool, new Date(mon.getTime() + week * 7 * 86_400_000), 2, 7)) seen.add(x);
    }
    expect(seen.size).toBe(5);
  });
  it('advances by one period each period and uses Brisbane time', () => {
    const a = rotationIndex(new Date('2026-12-06T13:59:00Z'), 1); // 11:59pm Brisbane
    const b = rotationIndex(new Date('2026-12-06T14:01:00Z'), 1); // 12:01am next day Brisbane
    expect(b).toBe(a + 1);
  });
  it('handles small pools', () => {
    expect(selectRotation([], new Date(), 4, 7)).toEqual([]);
    expect(selectRotation(['x'], new Date(), 4, 7)).toEqual(['x']);
  });
});

describe('featured pool safety', () => {
  const ids = new Set(Object.keys(prices));
  it('ships hidden: nothing approved, flags off', () => {
    expect(FEATURED_APPROVED).toBe(false);
    expect(PRICES_APPROVED).toBe(false);
    expect(featuredPool.every((item) => item.approvedOn === null)).toBe(true);
    expect(checkFeaturedPool(featuredPool, ids, FEATURED_APPROVED, PRICES_APPROVED)).toEqual([]);
    expect(featuredPool.some((item) => isFeaturedEligible(item))).toBe(false);
  });
  it('rejects an approved item while the flags are off', () => {
    const bad = [{ ...featuredPool[1], approvedOn: '2026-12-08' }];
    expect(checkFeaturedPool(bad, ids, false, false).length).toBeGreaterThan(0);
  });
  it('shows a priced item only with an approved price', () => {
    const item = { ...featuredPool[1], approvedOn: '2026-12-08' };
    expect(isFeaturedEligible(item, () => 'Quote on request')).toBe(false);
    expect(isFeaturedEligible(item, () => 'x inc GST')).toBe(true);
    expect(isFeaturedEligible({ ...featuredPool[0], approvedOn: '2026-12-08' }, () => 'Quote on request')).toBe(true);
  });
  it('shop sources carry no costs, stock levels or forbidden copy', () => {
    const root = join(__dirname, '..', '..');
    const forbidden = [/dealerex/i, /rrpex/i, /authorised reseller/i, /authorized reseller/i, /certified partner/i, /per hour/i, /hourly/i, /surcharge/i, /\$\d/, /\bbuy\b/i];
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        return statSync(full).isDirectory() ? walk(full) : [full];
      });
    const files = [
      ...walk(join(root, 'data', 'shop')),
      ...walk(join(root, 'components', 'shop')),
      ...walk(join(root, 'lib', 'shop')),
      ...walk(join(root, 'pages', 'shop')),
    ].filter((f) => !f.endsWith('.test.ts'));
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const pattern of forbidden) expect(pattern.test(text), `${file} matches ${pattern}`).toBe(false);
    }
  });
});
