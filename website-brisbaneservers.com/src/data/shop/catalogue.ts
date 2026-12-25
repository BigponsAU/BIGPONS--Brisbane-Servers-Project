/**
 * Public catalogue view. Supplier fields stay in the source rows and are not copied here.
 */
import { bundles } from './bundles';
import { categories } from './categories';
import { preOrderItemBanner } from './policies';
import { products } from './products';
import { services } from './services';
import type { Bundle, DeliveryMode, Product, ServiceAddOn } from './types';
import { isHiddenFromShop } from '../../lib/shop/preview-prices';

export type ShopItemKind = 'product' | 'bundle';

export interface PublicAddOn {
  id: string;
  name: string;
  optional: boolean;
  scope: string[];
}

export interface PublicBrandLine {
  name: string;
  brand: string;
  mpn: string;
}

export interface PublicShopItem {
  id: string;
  slug: string;
  kind: ShopItemKind;
  placeholder: boolean;
  name: string;
  summary: string;
  audience: string;
  included: string[];
  notIncluded: string[];
  brandLines: PublicBrandLine[];
  deliveryText: string;
  warrantyText: string;
  addOns: PublicAddOn[];
  categorySlug: string | null;
  categoryName: string | null;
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
  'basket',
]);

function categoryName(slug: string): string | null {
  return categories.find((category) => category.slug === slug)?.name ?? null;
}

function categorySentence(slug: string): string {
  return categories.find((category) => category.slug === slug)?.sentence ?? 'Quoted for the site and the people who will use it.';
}

function deliveryCopy(mode: DeliveryMode, freight: Product['freight'] | null, extra?: string): string {
  const parts = [
    mode === 'pre_order' ? preOrderItemBanner('') : 'Delivered direct from our supplier on a BIGPONS delivery docket.',
    freight === 'included_metro'
      ? 'Metro delivery is included and confirmed on the quote.'
      : 'Delivery is confirmed on the quote.',
    extra?.trim() ?? '',
    'Availability is confirmed on your quote.',
  ].filter(Boolean);
  return parts.join(' ');
}

function addOnView(service: ServiceAddOn, optional: boolean): PublicAddOn {
  return {
    id: service.id,
    name: service.name,
    optional,
    scope: service.scope,
  };
}

function productView(product: Product): PublicShopItem {
  return {
    id: product.id,
    slug: product.slug,
    kind: 'product',
    placeholder: product.placeholder,
    name: product.name,
    summary: product.specSummary[0] ?? product.name,
    audience: categorySentence(product.category),
    included: [...product.specSummary],
    notIncluded: [],
    brandLines: [{ name: product.name, brand: product.brand, mpn: product.mpn }],
    deliveryText: deliveryCopy(product.deliveryMode, product.freight),
    warrantyText: product.warrantyText,
    addOns: [],
    categorySlug: product.category,
    categoryName: categoryName(product.category),
  };
}

function bundleView(bundle: Bundle): PublicShopItem {
  const included = bundle.includes.map((line) => {
    const product = products.find((item) => item.id === line.productId);
    const name = product?.name ?? line.productId;
    const note = line.note ? ` ${line.note}` : '';
    return `${name}, quantity ${line.qty}.${note}`.trim();
  });
  const brandLines = bundle.includes.flatMap((line) => {
    const product = products.find((item) => item.id === line.productId);
    if (!product) return [];
    return [{ name: product.name, brand: product.brand, mpn: product.mpn }];
  });
  const addOns = bundle.services.flatMap((line) => {
    const service = services.find((item) => item.id === line.serviceId);
    if (!service) return [];
    return [addOnView(service, line.optional)];
  });
  return {
    id: bundle.id,
    slug: bundle.slug,
    kind: 'bundle',
    placeholder: bundle.placeholder,
    name: bundle.name,
    summary: bundle.tagline,
    audience: bundle.audience,
    included,
    notIncluded: [...bundle.notIncluded],
    brandLines,
    deliveryText: deliveryCopy(bundle.deliveryMode, null, bundle.deliveryText),
    warrantyText: bundle.warrantyText,
    addOns,
    categorySlug: null,
    categoryName: null,
  };
}

export function listPublicItems(): PublicShopItem[] {
  return [...products.map(productView), ...bundles.map(bundleView)].filter((item) => !isHiddenFromShop(item.id));
}

export function getPublicItemBySlug(slug: string): PublicShopItem | undefined {
  return listPublicItems().find((item) => item.slug === slug);
}

export function getPublicItemById(id: string): PublicShopItem | undefined {
  return listPublicItems().find((item) => item.id === id);
}

export function listPublicAddOns(): PublicAddOn[] {
  return services.map((service) => addOnView(service, true));
}

export function productsInCategory(slug: string): PublicShopItem[] {
  return products
    .filter((product) => product.category === slug && !isHiddenFromShop(product.id))
    .map(productView);
}

/** Sitemap entries: the shop home and category pages only. */
export function getShopIndexablePaths(): string[] {
  return ['/shop', ...categories.map((category) => `/shop/category/${category.slug}`)];
}

export function reservedShopSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}
