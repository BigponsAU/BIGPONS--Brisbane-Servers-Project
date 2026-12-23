import type { FeatureGlyphName } from '../marketing/feature-glyphs';
import type { PublicShopItem } from '../../data/shop/catalogue';

export function bundleGlyph(bundleId: string): FeatureGlyphName {
  if (bundleId.includes('laptop')) return 'commerce';
  if (bundleId.includes('nas')) return 'server';
  return 'network';
}

export function bundleCardIncludes(item: PublicShopItem): string[] {
  const hardware = item.included.map((line) => line.replace(/\.$/, ''));
  const services = item.addOns
    .filter((addOn) => !addOn.optional)
    .map((addOn) => addOn.name);
  return [...hardware, ...services];
}
