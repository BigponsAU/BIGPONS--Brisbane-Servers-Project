import {
  defaultSelection,
  normaliseSelection,
  type BundleSelection,
  type BundleSlot,
  type BundleTemplate,
} from '../../src/lib/shop/bundle-pricing';
import { maxSafeDiscountPercent, type CostedLine } from './pricing';
import { DEFAULT_SETTINGS, type DraftRow, type PricingSettings } from './types';

export interface PartEconomics {
  sellIncCents: number;
  costExCents: number; // includes freight. PRIVATE.
}

function linesFor(
  template: BundleTemplate,
  selection: BundleSelection,
  parts: (partId: string) => PartEconomics | null,
): CostedLine[] | null {
  const lines: CostedLine[] = [];
  for (const slot of template.slots) {
    if (!selection.included[slot.id]) continue;
    const part = parts(selection.chosen[slot.id]);
    if (!part) return null;
    const qty = selection.qty[slot.id];
    lines.push({ sellIncCents: part.sellIncCents * qty, costExCents: part.costExCents * qty });
  }
  return lines;
}

/**
 * Compositions a customer can reach: the default, required slots only, and each
 * single swap. The safe discount is the lowest across all of them, so no
 * reachable package falls below the margin floor.
 */
export function reachableSelections(template: BundleTemplate): BundleSelection[] {
  const base = defaultSelection(template);
  const out: BundleSelection[] = [base];
  const requiredOnly = normaliseSelection(template, {
    included: Object.fromEntries(template.slots.map((slot) => [slot.id, slot.required])),
  });
  out.push(requiredOnly);
  for (const slot of template.slots) {
    for (const option of slot.options.slice(1)) {
      out.push(normaliseSelection(template, { chosen: { [slot.id]: option.partId } }));
    }
    if (slot.maxQty > slot.qty) {
      out.push(normaliseSelection(template, { qty: { [slot.id]: slot.maxQty } }));
    }
  }
  return out;
}

export function proposeBundleDiscount(
  template: BundleTemplate,
  parts: (partId: string) => PartEconomics | null,
  s: PricingSettings = DEFAULT_SETTINGS,
  maxPercent = 10,
): { percent: number; checked: number } | null {
  let percent = maxPercent;
  let checked = 0;
  for (const selection of reachableSelections(template)) {
    const lines = linesFor(template, selection, parts);
    if (!lines) return null;
    percent = Math.min(percent, maxSafeDiscountPercent(lines, s, maxPercent));
    checked += 1;
  }
  return { percent, checked };
}

export interface PairingSlotRule {
  role: string;
  required: boolean;
  qty: number;
  categories: string[]; // shop category slugs
  brands?: string[]; // optional filter, case-insensitive
  maxOptions?: number; // default 3 (one default + two swaps)
}

export interface PairingRule {
  id: string;
  name: string;
  tagline: string;
  audience: string;
  slots: PairingSlotRule[];
}

function rank(a: DraftRow, b: DraftRow): number {
  const ma = a.price?.marginAtProposed ?? -1;
  const mb = b.price?.marginAtProposed ?? -1;
  if (mb !== ma) return mb - ma;
  if (a.featured !== b.featured) return a.featured ? -1 : 1;
  return a.id.localeCompare(b.id);
}

/**
 * Suggest bundle templates from category pairing rules. Only rows that auto-qualified
 * are candidates. The result is a proposal: Matthew approves the template once.
 */
export function suggestBundles(
  rows: DraftRow[],
  rules: PairingRule[],
  s: PricingSettings = DEFAULT_SETTINGS,
): { template: BundleTemplate; discountChecked: number }[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const parts = (partId: string): PartEconomics | null => {
    const row = byId.get(partId);
    if (!row?.price?.proposedIncCents || row.costExCents === null) return null;
    return { sellIncCents: row.price.proposedIncCents, costExCents: row.costExCents + row.freightExCents };
  };
  const out: { template: BundleTemplate; discountChecked: number }[] = [];
  for (const rule of rules) {
    const slots: BundleSlot[] = [];
    let ok = true;
    for (const slotRule of rule.slots) {
      const brands = slotRule.brands?.map((brand) => brand.toLowerCase());
      const candidates = rows
        .filter((row) => row.disposition === 'AUTO' && row.price?.proposedIncCents)
        .filter((row) => slotRule.categories.includes(row.category))
        .filter((row) => !brands || brands.includes(row.brand.toLowerCase()))
        .sort(rank)
        .slice(0, slotRule.maxOptions ?? 3);
      if (candidates.length === 0) {
        if (slotRule.required) ok = false;
        continue;
      }
      slots.push({
        id: slotRule.role.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        role: slotRule.role,
        required: slotRule.required,
        qty: slotRule.qty,
        minQty: 1,
        maxQty: Math.max(slotRule.qty, slotRule.qty * 4),
        options: candidates.map((row) => ({ partId: row.id, name: row.title, brand: row.brand, mpn: row.mpn })),
      });
    }
    if (!ok || slots.length === 0) continue;
    const template: BundleTemplate = {
      id: `bundle-${rule.id}`,
      slug: rule.id,
      name: rule.name,
      tagline: rule.tagline,
      audience: rule.audience,
      placeholder: false,
      discountPercent: 0,
      slots,
    };
    const proposal = proposeBundleDiscount(template, parts, s);
    template.discountPercent = proposal?.percent ?? 0;
    out.push({ template, discountChecked: proposal?.checked ?? 0 });
  }
  return out;
}
