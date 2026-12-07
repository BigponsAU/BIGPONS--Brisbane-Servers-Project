/**
 * Bundle model and pricing. Pure functions, integer cents, no costs.
 * Used by the shop bundle builder page and by the catalogue pipeline.
 *
 * A bundle is a list of slots (router, switch, access points, cabling, UPS,
 * optional backup). Each slot has one or more options. The first option is
 * the default. A slot with more than one option is a swap group.
 * Prices come from the approved price table, so nothing shows until approved.
 */
export interface BundleOption {
  partId: string;
  name: string;
  brand: string;
  mpn: string;
}

export interface BundleSlot {
  id: string;
  role: string;
  required: boolean;
  qty: number;
  minQty: number;
  maxQty: number;
  options: BundleOption[];
}

export interface BundleTemplate {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  audience: string;
  placeholder: boolean;
  /** Whole percent off the parts total. Set by the pipeline within margin floors. 0 to 10. */
  discountPercent: number;
  slots: BundleSlot[];
}

export interface BundleSelection {
  included: Record<string, boolean>;
  chosen: Record<string, string>;
  qty: Record<string, number>;
}

export interface BundleLine {
  slotId: string;
  role: string;
  partId: string;
  name: string;
  qty: number;
  unitIncCents: number | null;
  lineIncCents: number | null;
}

export interface BundlePrice {
  lines: BundleLine[];
  complete: boolean;
  missingPartIds: string[];
  /** Total if every part is bought on its own. */
  separateIncCents: number | null;
  discountPercent: number;
  discountIncCents: number | null;
  /** Price of the package as selected. */
  bundleIncCents: number | null;
}

export function defaultSelection(template: BundleTemplate): BundleSelection {
  const included: Record<string, boolean> = {};
  const chosen: Record<string, string> = {};
  const qty: Record<string, number> = {};
  for (const slot of template.slots) {
    included[slot.id] = true;
    chosen[slot.id] = slot.options[0].partId;
    qty[slot.id] = slot.qty;
  }
  return { included, chosen, qty };
}

/** Keep a selection valid: required slots stay in, options exist, quantities in range. */
export function normaliseSelection(template: BundleTemplate, input: Partial<BundleSelection>): BundleSelection {
  const base = defaultSelection(template);
  for (const slot of template.slots) {
    const wantIncluded = input.included?.[slot.id];
    base.included[slot.id] = slot.required ? true : wantIncluded ?? true;
    const wantPart = input.chosen?.[slot.id];
    if (wantPart && slot.options.some((option) => option.partId === wantPart)) base.chosen[slot.id] = wantPart;
    const wantQty = input.qty?.[slot.id];
    if (typeof wantQty === 'number' && Number.isFinite(wantQty)) {
      base.qty[slot.id] = Math.min(slot.maxQty, Math.max(slot.minQty, Math.trunc(wantQty)));
    }
  }
  return base;
}

export function priceBundle(
  template: BundleTemplate,
  unitPriceIncCents: (partId: string) => number | null,
  selection: Partial<BundleSelection> = {},
): BundlePrice {
  const sel = normaliseSelection(template, selection);
  const lines: BundleLine[] = [];
  const missing: string[] = [];
  for (const slot of template.slots) {
    if (!sel.included[slot.id]) continue;
    const partId = sel.chosen[slot.id];
    const option = slot.options.find((candidate) => candidate.partId === partId) ?? slot.options[0];
    const unit = unitPriceIncCents(option.partId);
    const quantity = sel.qty[slot.id];
    if (unit === null) missing.push(option.partId);
    lines.push({
      slotId: slot.id,
      role: slot.role,
      partId: option.partId,
      name: option.name,
      qty: quantity,
      unitIncCents: unit,
      lineIncCents: unit === null ? null : unit * quantity,
    });
  }
  const complete = missing.length === 0;
  const separate = complete ? lines.reduce((sum, line) => sum + (line.lineIncCents ?? 0), 0) : null;
  const pct = Math.min(10, Math.max(0, template.discountPercent));
  const discount = separate === null ? null : Math.round((separate * pct) / 100);
  return {
    lines,
    complete,
    missingPartIds: missing,
    separateIncCents: separate,
    discountPercent: pct,
    discountIncCents: discount,
    bundleIncCents: separate === null || discount === null ? null : separate - discount,
  };
}

export function validateBundleTemplate(template: BundleTemplate, knownPartIds: Set<string>): string[] {
  const problems: string[] = [];
  const slotIds = new Set<string>();
  if (!template.slots.some((slot) => slot.required)) problems.push(`${template.id}: needs at least one required slot`);
  if (template.discountPercent < 0 || template.discountPercent > 10) {
    problems.push(`${template.id}: discountPercent must be 0 to 10`);
  }
  for (const slot of template.slots) {
    if (slotIds.has(slot.id)) problems.push(`${template.id}: duplicate slot ${slot.id}`);
    slotIds.add(slot.id);
    if (slot.options.length === 0) problems.push(`${template.id}/${slot.id}: no options`);
    if (slot.minQty < 1 || slot.maxQty < slot.minQty || slot.qty < slot.minQty || slot.qty > slot.maxQty) {
      problems.push(`${template.id}/${slot.id}: bad quantity range`);
    }
    for (const option of slot.options) {
      if (!knownPartIds.has(option.partId)) problems.push(`${template.id}/${slot.id}: unknown part ${option.partId}`);
    }
  }
  return problems;
}
