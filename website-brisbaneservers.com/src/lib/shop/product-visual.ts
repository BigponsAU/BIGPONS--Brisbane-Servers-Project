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
  const accent = '#7c3aed';
  const fill = '#eef2ff';
  if (kind === 'switch') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><rect x="12" y="28" width="136" height="40" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2"/><rect x="24" y="40" width="10" height="16" rx="2" fill="${accent}"/><rect x="40" y="40" width="10" height="16" rx="2" fill="${accent}"/><rect x="56" y="40" width="10" height="16" rx="2" fill="${accent}"/><rect x="72" y="40" width="10" height="16" rx="2" fill="${accent}"/><rect x="88" y="40" width="10" height="16" rx="2" fill="${stroke}"/><rect x="104" y="40" width="10" height="16" rx="2" fill="${stroke}"/><circle cx="132" cy="48" r="4" fill="#db2777"/></svg>`;
  }
  if (kind === 'access-point') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><circle cx="80" cy="50" r="22" fill="${fill}" stroke="${stroke}" stroke-width="2"/><circle cx="80" cy="50" r="8" fill="${accent}"/><path d="M52 34c16-16 40-16 56 0" fill="none" stroke="${accent}" stroke-width="2"/><path d="M44 26c20-20 52-20 72 0" fill="none" stroke="${stroke}" stroke-width="2"/></svg>`;
  }
  if (kind === 'gateway') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><rect x="28" y="30" width="104" height="36" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2"/><rect x="40" y="42" width="18" height="12" rx="2" fill="${accent}"/><rect x="64" y="42" width="18" height="12" rx="2" fill="${accent}"/><circle cx="112" cy="48" r="5" fill="#db2777"/></svg>`;
  }
  if (kind === 'ups') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><rect x="52" y="18" width="56" height="62" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2"/><rect x="64" y="30" width="32" height="18" rx="3" fill="${accent}"/><path d="M78 54l-6 12h10l-4 10 14-16h-10l4-6z" fill="#db2777"/></svg>`;
  }
  if (kind === 'nas') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><rect x="46" y="16" width="68" height="66" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2"/><rect x="56" y="28" width="48" height="10" rx="2" fill="${accent}"/><rect x="56" y="44" width="48" height="10" rx="2" fill="${accent}"/><rect x="56" y="60" width="48" height="10" rx="2" fill="${stroke}"/></svg>`;
  }
  if (kind === 'drive') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><rect x="40" y="24" width="80" height="50" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="2"/><circle cx="80" cy="49" r="14" fill="none" stroke="${accent}" stroke-width="3"/><circle cx="80" cy="49" r="4" fill="${stroke}"/></svg>`;
  }
  if (kind === 'notebook') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><rect x="36" y="18" width="88" height="52" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="2"/><rect x="44" y="26" width="72" height="36" rx="3" fill="#fff"/><rect x="28" y="70" width="104" height="8" rx="3" fill="${accent}"/></svg>`;
  }
  if (kind === 'cloud') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><path d="M50 62h58a18 18 0 0 0 2-36 24 24 0 0 0-46-6 16 16 0 0 0-14 42z" fill="${fill}" stroke="${stroke}" stroke-width="2"/><path d="M80 40v22M70 52l10 10 10-10" fill="none" stroke="${accent}" stroke-width="2.5"/></svg>`;
  }
  if (kind === 'bundle') {
    return `<svg viewBox="0 0 160 96" aria-hidden="true"><rect x="28" y="34" width="46" height="28" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="2"/><rect x="86" y="22" width="46" height="28" rx="6" fill="${fill}" stroke="${accent}" stroke-width="2"/><rect x="58" y="50" width="46" height="28" rx="6" fill="#fff" stroke="${stroke}" stroke-width="2"/></svg>`;
  }
  return `<svg viewBox="0 0 160 96" aria-hidden="true"><rect x="48" y="18" width="64" height="60" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2"/><rect x="60" y="32" width="40" height="6" rx="2" fill="${accent}"/><rect x="60" y="46" width="32" height="6" rx="2" fill="${stroke}"/><rect x="60" y="60" width="24" height="6" rx="2" fill="#db2777"/></svg>`;
}

export function productVisualMarkup(input: ProductVisualInput): string {
  const kind = productVisualKind(input);
  const callouts = productCallouts(input)
    .map((callout) => `<span class="shop-visual__pill">${escapeHtml(callout)}</span>`)
    .join('');
  const media = input.imageSrc
    ? `<img src="${escapeHtml(input.imageSrc)}" alt="${escapeHtml(input.imageAlt || input.title)}" />`
    : svgFor(kind);
  return `<div class="shop-visual shop-visual--${kind}"><div class="shop-visual__media">${media}</div><div class="shop-visual__meta"><span class="shop-visual__brand">${escapeHtml(input.brand)}</span><span class="shop-visual__pills">${callouts}</span></div></div>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}
