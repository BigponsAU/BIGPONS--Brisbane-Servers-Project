export interface ProductVisualInput {
  title: string;
  brand: string;
  categorySlug: string;
  subcategory: string;
  specs: Array<{ label: string; value: string }>;
  imageSrc?: string;
  imageAlt?: string;
}

export type ProductVisualKind = 'switch' | 'access-point' | 'gateway' | 'ups' | 'nas' | 'drive' | 'notebook' | 'cloud' | 'software' | 'bundle';

export function productVisualKind(input: Pick<ProductVisualInput, 'categorySlug' | 'subcategory' | 'title'>): ProductVisualKind {
  const text = `${input.subcategory} ${input.title}`.toLowerCase();
  if (input.subcategory === 'switches' || /\bswitch\b/.test(text)) return 'switch';
  if (input.subcategory === 'access-points' || /access point|wi-?fi/.test(text)) return 'access-point';
  if (input.subcategory === 'gateways' || /gateway|router/.test(text)) return 'gateway';
  if (input.subcategory === 'power-protection' || /\bups\b/.test(text)) return 'ups';
  if (input.subcategory === 'nas' || /bay nas|\bnas\b/.test(text)) return 'nas';
  if (/wasabi|cloud|vault/.test(text) || input.subcategory === 'cloud-storage') return 'cloud';
  if (/drive|ironwolf|ssd|storage/.test(text) || input.categorySlug === 'storage') return 'drive';
  if (input.categorySlug === 'business-notebooks' || /notebook|laptop/.test(text)) return 'notebook';
  if (input.categorySlug === 'bundles') return 'bundle';
  return 'software';
}

export function productCallouts(input: ProductVisualInput): string[] {
  const callouts = input.specs
    .filter((spec) => spec.label !== 'Detail')
    .slice(0, 3)
    .map((spec) => {
      if (/^ports$/i.test(spec.label)) return `${spec.value} ports`;
      if (/^(power|management|form|capacity|memory|storage|bays)$/i.test(spec.label)) return spec.value;
      return `${spec.label}: ${spec.value}`;
    });
  if (callouts.length > 0) return callouts;
  const ports = input.title.match(/(\d+)\s*-?\s*port/i);
  if (ports) callouts.push(`${ports[1]} ports`);
  if (/poe/i.test(input.title)) callouts.push('PoE');
  if (/wi-?fi\s*6/i.test(input.title)) callouts.push('Wi-Fi 6');
  if (/wi-?fi\s*7/i.test(input.title)) callouts.push('Wi-Fi 7');
  const memory = input.title.match(/(\d+)\s*gb/i);
  if (memory && /notebook|laptop|think|elite|probook/i.test(input.title)) callouts.push(`${memory[1]}GB`);
  const capacity = input.title.match(/(\d+)\s*tb/i);
  if (capacity) callouts.push(`${capacity[1]}TB`);
  return callouts.slice(0, 3);
}

function svgFor(kind: ProductVisualKind): string {
  const stroke = '#1e3a5f';
  const accent = '#5b21b6';
  if (kind === 'switch') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="16" width="36" height="16" rx="4" fill="none" stroke="${stroke}" stroke-width="2"/><rect x="11" y="21" width="4" height="6" rx="1" fill="${accent}"/><rect x="18" y="21" width="4" height="6" rx="1" fill="${accent}"/><rect x="25" y="21" width="4" height="6" rx="1" fill="${stroke}"/><circle cx="36" cy="24" r="2" fill="#db2777"/></svg>`;
  }
  if (kind === 'access-point') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="8" fill="none" stroke="${stroke}" stroke-width="2"/><circle cx="24" cy="26" r="2.5" fill="${accent}"/><path d="M14 18c6-6 14-6 20 0" fill="none" stroke="${accent}" stroke-width="2"/><path d="M10 13c8-8 20-8 28 0" fill="none" stroke="${stroke}" stroke-width="2"/></svg>`;
  }
  if (kind === 'gateway') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="16" width="32" height="16" rx="4" fill="none" stroke="${stroke}" stroke-width="2"/><rect x="13" y="21" width="7" height="6" rx="1" fill="${accent}"/><rect x="23" y="21" width="7" height="6" rx="1" fill="${accent}"/><circle cx="35" cy="24" r="2" fill="#db2777"/></svg>`;
  }
  if (kind === 'ups') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="16" y="8" width="16" height="32" rx="3" fill="none" stroke="${stroke}" stroke-width="2"/><path d="M25 16l-5 9h6l-3 8 9-12h-6l3-5z" fill="${accent}"/></svg>`;
  }
  if (kind === 'nas') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="14" y="8" width="20" height="32" rx="3" fill="none" stroke="${stroke}" stroke-width="2"/><rect x="18" y="14" width="12" height="4" rx="1" fill="${accent}"/><rect x="18" y="22" width="12" height="4" rx="1" fill="${accent}"/><rect x="18" y="30" width="12" height="4" rx="1" fill="${stroke}"/></svg>`;
  }
  if (kind === 'drive') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="14" width="28" height="20" rx="3" fill="none" stroke="${stroke}" stroke-width="2"/><circle cx="24" cy="24" r="6" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="24" cy="24" r="1.8" fill="${stroke}"/></svg>`;
  }
  if (kind === 'notebook') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="10" width="28" height="18" rx="2" fill="none" stroke="${stroke}" stroke-width="2"/><rect x="7" y="30" width="34" height="4" rx="1.5" fill="${accent}"/></svg>`;
  }
  if (kind === 'cloud') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 32h16a6 6 0 0 0 1-12 8 8 0 0 0-15-2 5.5 5.5 0 0 0-2 14z" fill="none" stroke="${stroke}" stroke-width="2"/><path d="M24 22v8M20 27l4 4 4-4" fill="none" stroke="${accent}" stroke-width="2"/></svg>`;
  }
  if (kind === 'bundle') {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="18" width="14" height="10" rx="2" fill="none" stroke="${stroke}" stroke-width="2"/><rect x="26" y="12" width="14" height="10" rx="2" fill="none" stroke="${accent}" stroke-width="2"/><rect x="17" y="26" width="14" height="10" rx="2" fill="none" stroke="${stroke}" stroke-width="2"/></svg>`;
  }
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="14" y="8" width="20" height="32" rx="3" fill="none" stroke="${stroke}" stroke-width="2"/><path d="M19 18h10M19 24h8M19 30h6" stroke="${accent}" stroke-width="2"/></svg>`;
}

export function productVisualMarkup(input: ProductVisualInput): string {
  const kind = productVisualKind(input);
  const callouts = productCallouts(input)
    .map((callout) => `<span class="shop-visual__pill">${escapeHtml(callout)}</span>`)
    .join('');
  const photo = Boolean(input.imageSrc);
  const media = photo
    ? `<img src="${escapeHtml(input.imageSrc || '')}" alt="${escapeHtml(input.imageAlt || input.title)}" />`
    : svgFor(kind);
  return `<div class="shop-visual ${photo ? 'shop-visual--photo' : 'shop-visual--icon'} shop-visual--${kind}"><div class="shop-visual__media">${media}</div><div class="shop-visual__meta"><span class="shop-visual__brand">${escapeHtml(input.brand)}</span><span class="shop-visual__pills">${callouts}</span></div></div>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}
