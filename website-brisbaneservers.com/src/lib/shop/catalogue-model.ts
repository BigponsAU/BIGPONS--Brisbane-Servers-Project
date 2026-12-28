import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getPublicItemBySlug, productsInCategory } from '../../data/shop/catalogue';
import { categories } from '../../data/shop/categories';
import { bundles } from '../../data/shop/bundles';
import { products } from '../../data/shop/products';
import { algorithmListingCards, categoryListingItem, remainingCatalogueCards } from './category-listings';
import { isShopBuyPreview } from './flags';
import { shopProductPath, wasabiInternalSlug } from '../../data/shop/wasabi-capacity';
import imageManifest from '../../data/shop/images-manifest-full.json';

interface ManifestProduct {
  productId: string;
  title: string;
  primaryImage: string;
  images: string[];
}

interface ManifestImage {
  productId: string;
  filename: string;
  rightsCleared: boolean;
  primary: boolean;
}

const manifestProducts = imageManifest.products as ManifestProduct[];
const manifestImages = imageManifest.images as ManifestImage[];

export interface CatalogueSpec {
  label: string;
  value: string;
}

export interface CatalogueProduct {
  id: string;
  slug: string;
  href: string;
  title: string;
  summary: string;
  brand: string;
  partNumber: string;
  categorySlug: string;
  categoryName: string;
  subcategory: string;
  availability: 'quote';
  availabilityLabel: string;
  specs: CatalogueSpec[];
  facets: string[];
  concepts: string[];
  searchText: string;
  featuredOrder: number;
  curated: boolean;
  imageSrc: string;
  imageAlt: string;
}

const SUBCATEGORY_LABEL: Record<string, string> = {
  switches: 'Switches',
  'access-points': 'Access points',
  gateways: 'Gateways',
  'power-protection': 'Power protection',
  nas: 'NAS',
  drives: 'Drives',
  'nas-and-internal-drives': 'NAS drives',
  'portable-storage': 'Portable storage',
  '14-inch': '14-inch',
  '15-to-16-inch': '15 to 16-inch',
  '16-inch': '16-inch',
  '13-inch': '13-inch',
  '2-in-1-and-detachable': '2-in-1',
  'productivity-and-os': 'Productivity and OS',
  'endpoint-and-network-security': 'Endpoint security',
  'network-security': 'Network security',
  'creative-and-document': 'Creative documents',
  'document-workflow': 'Document workflow',
  'backup-and-cloud': 'Backup and cloud',
  'backup-software': 'Backup',
  'cloud-storage': 'Cloud storage',
};

function categoryName(slug: string): string {
  return categories.find((category) => category.slug === slug)?.name ?? slug;
}

function partFromTitle(title: string): string {
  const bracket = title.match(/\(([A-Z0-9][A-Z0-9._-]{2,})\)/i);
  if (bracket?.[1] && /\d/.test(bracket[1])) return bracket[1];
  const ignored = new Set(['PORT', 'PORTS', 'WIFI', 'POE', 'SFP', 'USB', 'SSD', 'HDD', 'NAS', 'LAN', 'WAN']);
  const models = [...title.matchAll(/\b([A-Z]{1,8}-?[A-Z0-9]{2,}[A-Z0-9-]*)\b/g)].map((match) => match[1]!);
  return models.find((model) => /\d/.test(model) && !ignored.has(model.toUpperCase())) ?? '';
}

function pushSpec(specs: CatalogueSpec[], label: string, value: string | undefined): void {
  if (!value) return;
  if (specs.some((spec) => spec.label === label && spec.value === value)) return;
  specs.push({ label, value });
}

export function parseCatalogueSpecs(title: string, extra: string[] = []): CatalogueSpec[] {
  const text = `${title} ${extra.join(' ')}`;
  const specs: CatalogueSpec[] = [];
  const ports = text.match(/(\d+)\s*-?\s*port/i) || text.match(/(\d+)\s*-?\s*PORT/);
  if (ports) pushSpec(specs, 'Ports', ports[1]!);
  if (/\bpoe\+\+|\bpoe\+|\bpoe\b/i.test(text)) pushSpec(specs, 'Power', 'PoE');
  if (/wi-?fi\s*7|wifi\s*7|be\d{3,}/i.test(text)) pushSpec(specs, 'Wireless', 'Wi-Fi 7');
  else if (/wi-?fi\s*6|wifi\s*6|ax\d{3,}/i.test(text)) pushSpec(specs, 'Wireless', 'Wi-Fi 6');
  const capacity = text.match(/(\d+(?:\.\d+)?)\s*TB/i);
  if (capacity) pushSpec(specs, 'Capacity', `${capacity[1]}TB`);
  const memory = text.match(/(\d+)\s*GB/i);
  if (memory && /notebook|laptop|ram|think|elitebook|probook|latitude|surface/i.test(text)) {
    pushSpec(specs, 'Memory', `${memory[1]}GB`);
  }
  if (/\bunmanaged\b/i.test(text)) pushSpec(specs, 'Management', 'Unmanaged');
  else if (/\bmanaged\b|\bsmart switch\b|\bweb managed\b/i.test(text)) pushSpec(specs, 'Management', 'Managed');
  if (/\bdesktop\b/i.test(text)) pushSpec(specs, 'Form', 'Desktop');
  if (/\bceiling\b/i.test(text)) pushSpec(specs, 'Mount', 'Ceiling');
  if (/\boutdoor\b|\bip5\d|\bip6\d/i.test(text)) pushSpec(specs, 'Environment', 'Outdoor');
  if (/\bfanless\b|\bquiet\b/i.test(text)) pushSpec(specs, 'Noise', 'Quiet');
  if (/\b2-bay\b|\b2-BAY\b/i.test(text)) pushSpec(specs, 'Bays', '2');
  if (/\b4-bay\b|\b4-BAY\b/i.test(text)) pushSpec(specs, 'Bays', '4');
  if (/\bups\b/i.test(text)) pushSpec(specs, 'Type', 'UPS');
  return specs;
}

function conceptsFor(product: {
  title: string;
  summary: string;
  brand: string;
  categorySlug: string;
  subcategory: string;
  specs: CatalogueSpec[];
}): string[] {
  const text = `${product.title} ${product.summary} ${product.brand} ${product.subcategory} ${product.specs.map((spec) => spec.value).join(' ')}`.toLowerCase();
  const concepts = new Set<string>([product.categorySlug, product.subcategory, product.brand.toLowerCase()]);
  const add = (concept: string, pattern: RegExp) => {
    if (pattern.test(text)) concepts.add(concept);
  };
  add('switch', /switch/);
  add('access-point', /access point|\bap\b|wi-?fi/);
  add('wifi6', /wi-?fi\s*6|wifi-6|ax\d/);
  add('wifi7', /wi-?fi\s*7|wifi-7|be\d/);
  add('poe', /poe/);
  add('gateway', /gateway|dream machine|router/);
  add('ups', /\bups\b/);
  add('nas-appliance', /\bnas\b.*bay|bay nas|qnap|asustor|ts-\d/);
  add('nas-drive', /ironwolf|nas hard|nas drive/);
  add('portable-storage', /portable|usb-c ssd|t9|t7/);
  add('notebook', /notebook|laptop|thinkpad|elitebook|probook|latitude|surface/);
  add('high-memory', /32gb|64gb/);
  add('backup', /backup|veeam|wasabi|vault/);
  add('offsite', /offsite|wasabi|vault|cloud/);
  add('security', /security|sonicwall|trend|cybersecure|firewall/);
  add('office', /office|desktop|business|managed/);
  add('small-office', /8-port|5-port|desktop|16-port/);
  add('warehouse', /outdoor|long-range|ceiling|ip5|warehouse|high-density|client/);
  add('quiet', /desktop|unmanaged|fanless|quiet|8-port|5-port/);
  if (product.categorySlug === 'networking' && /switch/.test(text) && /desktop|unmanaged|8-port|5-port/.test(text)) {
    concepts.add('quiet');
    concepts.add('small-office');
  }
  if (product.subcategory === 'power-protection' || /\bups\b/.test(text)) {
    concepts.add('redundant-power');
    concepts.add('ups');
  }
  if (product.subcategory === 'nas' || concepts.has('nas-appliance')) concepts.add('nas');
  if (product.categorySlug === 'business-notebooks') concepts.add('notebook');
  return [...concepts];
}

function facetsFor(product: CatalogueProduct): string[] {
  const facets = [
    `category:${product.categorySlug}`,
    `brand:${product.brand}`,
    `availability:${product.availability}`,
    `subcategory:${product.subcategory}`,
  ];
  for (const spec of product.specs) {
    if (['Power', 'Wireless', 'Management', 'Form', 'Environment', 'Type', 'Bays'].includes(spec.label)) {
      facets.push(`spec:${spec.label.toLowerCase()}:${spec.value.toLowerCase()}`);
    }
  }
  return facets;
}

function imageAllowed(image: { rightsConfirmed: boolean; previewImage?: boolean }): boolean {
  if (image.rightsConfirmed) return true;
  return Boolean(image.previewImage) && isShopBuyPreview();
}

function imageFileExists(src: string): boolean {
  return existsSync(join(process.cwd(), 'public', src.replace(/^\//, '')));
}

export function verifiedImages(slug: string): Array<{ src: string; alt: string }> {
  const product = manifestProducts.find((row) => row.productId === slug);
  const title = products.find((row) => row.slug === slug)?.name ?? product?.title ?? slug;
  const rows = manifestImages.filter((image) => image.productId === slug);
  const ordered = [
    ...rows.filter((image) => image.primary || image.filename === product?.primaryImage),
    ...rows.filter((image) => !image.primary && image.filename !== product?.primaryImage),
  ];
  const seen = new Set<string>();
  const images = ordered.flatMap((image, index) => {
    if (seen.has(image.filename)) return [];
    seen.add(image.filename);
    return [{
      src: `/images/shop/${image.filename}`,
      alt: `${title} — view ${index + 1}`,
      rightsConfirmed: image.rightsCleared,
      previewImage: !image.rightsCleared,
    }];
  });
  const allowed = images.filter((image) => imageAllowed(image) && imageFileExists(image.src));
  if (slug === 'wasabi-cloud-vault-1tb') {
    allowed.sort((a, b) => Number(b.src.includes('stacked')) - Number(a.src.includes('stacked')));
  }
  return allowed.map((image) => ({ src: image.src, alt: image.alt }));
}

function verifiedImage(slug: string): { src: string; alt: string } {
  return verifiedImages(slug)[0] ?? { src: '', alt: '' };
}

export function bundleShowcaseItems(bundleId: string): Array<{
  id: string;
  title: string;
  brand: string;
  qty: number;
  href: string;
  imageSrc: string;
  imageAlt: string;
  categorySlug: string;
  subcategory: string;
}> {
  const bundle = bundles.find((row) => row.id === bundleId || row.slug === bundleId);
  if (!bundle) return [];
  return bundle.includes.map((line) => {
    const product = products.find((row) => row.id === line.productId);
    const image = product ? verifiedImage(product.slug) : { src: '', alt: '' };
    return {
      id: line.productId,
      title: product?.name ?? line.productId,
      brand: product?.brand ?? 'BIGPONS',
      qty: line.qty,
      href: product ? shopProductPath(product.slug) : '/shop/catalogue',
      imageSrc: image.src,
      imageAlt: image.alt || product?.name || line.productId,
      categorySlug: product?.category ?? 'bundles',
      subcategory: product?.subcategory ?? '',
    };
  });
}

function finish(partial: Omit<CatalogueProduct, 'facets' | 'concepts' | 'searchText' | 'availability' | 'availabilityLabel' | 'imageSrc' | 'imageAlt'>): CatalogueProduct {
  const image = verifiedImage(partial.slug);
  const product: CatalogueProduct = {
    ...partial,
    availability: 'quote',
    availabilityLabel: 'Quote on request',
    facets: [],
    concepts: [],
    searchText: '',
    imageSrc: image.src,
    imageAlt: image.alt,
  };
  product.concepts = conceptsFor(product);
  product.facets = facetsFor(product);
  product.searchText = [
    product.title,
    product.summary,
    product.brand,
    product.partNumber,
    product.categoryName,
    product.subcategory,
    product.specs.map((spec) => `${spec.label} ${spec.value}`).join(' '),
    product.concepts.join(' '),
    product.slug === 'wasabi-cloud-vault-1tb' ? 'Cloud Backup (Wasabi) Wasabi cloud backup Brisbane Servers Cloud Vault Managed Wasabi Cloud Backup Australia ransomware backup immutable Sydney vault' : '',
  ].join(' ');
  return product;
}

function curatedRecord(slug: string, featuredOrder: number): CatalogueProduct | null {
  const item = getPublicItemBySlug(slug);
  const product = products.find((row) => row.slug === slug);
  if (!item || !product) return null;
  return finish({
    id: product.id,
    slug: product.slug,
    href: shopProductPath(product.slug),
    title: product.name,
    summary: item.summary,
    brand: product.brand,
    partNumber: product.mpn,
    categorySlug: product.category,
    categoryName: categoryName(product.category),
    subcategory: product.subcategory ?? '',
    specs: parseCatalogueSpecs(product.name, product.specSummary),
    featuredOrder,
    curated: true,
  });
}

function listingRecord(slug: string, featuredOrder: number): CatalogueProduct | null {
  const listing = categoryListingItem(slug);
  if (!listing) return null;
  const specs = parseCatalogueSpecs(listing.title);
  return finish({
    id: listing.slug,
    slug: listing.slug,
    href: shopProductPath(listing.slug),
    title: listing.title,
    summary: listing.summary,
    brand: listing.brand,
    partNumber: partFromTitle(listing.title),
    categorySlug: listing.categorySlug,
    categoryName: listing.categoryName,
    subcategory: '',
    specs,
    featuredOrder,
    curated: false,
  });
}

function subcategoryFromListing(title: string, categorySlug: string): string {
  const text = title.toLowerCase();
  if (categorySlug === 'networking') {
    if (/access point|\bap\b|wi-?fi/.test(text) && !/switch/.test(text)) return 'access-points';
    if (/switch/.test(text)) return 'switches';
    if (/gateway|router/.test(text)) return 'gateways';
  }
  if (categorySlug === 'storage') {
    if (/bay nas|qnap|asustor/.test(text)) return 'nas';
    if (/portable|usb/.test(text)) return 'portable-storage';
    return 'nas-and-internal-drives';
  }
  if (categorySlug === 'business-notebooks') {
    if (/16"|15/.test(text)) return '15-to-16-inch';
    if (/2in1|2-in-1/.test(text)) return '2-in-1-and-detachable';
    return '14-inch';
  }
  if (/backup|veeam|vault/.test(text)) return 'backup-and-cloud';
  if (/sonicwall|trend|security|firewall/.test(text)) return 'endpoint-and-network-security';
  if (/adobe|acrobat/.test(text)) return 'creative-and-document';
  return 'productivity-and-os';
}

let cached: CatalogueProduct[] | null = null;

export function listCatalogueProducts(): CatalogueProduct[] {
  if (cached) return cached;
  const items: CatalogueProduct[] = [];
  let order = 0;
  for (const category of categories) {
    for (const card of algorithmListingCards(category.slug)) {
      const curated = curatedRecord(card.slug, order);
      const listing = curated ?? listingRecord(card.slug, order);
      if (!listing) continue;
      if (!listing.subcategory) listing.subcategory = subcategoryFromListing(listing.title, listing.categorySlug);
      listing.concepts = conceptsFor(listing);
      listing.facets = facetsFor(listing);
      listing.searchText = `${listing.searchText} ${listing.subcategory}`;
      items.push(listing);
      order += 1;
    }
    for (const card of remainingCatalogueCards(category.slug)) {
      const curated = curatedRecord(card.slug, order);
      if (!curated) continue;
      items.push(curated);
      order += 1;
    }
  }
  cached = items;
  return items;
}

export function catalogueProductBySlug(slug: string): CatalogueProduct | undefined {
  const internal = wasabiInternalSlug(slug.replace(/\/$/, ''));
  return listCatalogueProducts().find((product) => product.slug === internal);
}

export function catalogueFacets(products = listCatalogueProducts()) {
  const brands = [...new Set(products.map((product) => product.brand))].sort((a, b) => a.localeCompare(b));
  const subcategories = [...new Set(products.map((product) => product.subcategory).filter(Boolean))].sort();
  const specs = [...new Set(products.flatMap((product) => product.facets.filter((facet) => facet.startsWith('spec:'))))].sort();
  return {
    categories: categories.map((category) => ({ slug: category.slug, name: category.name })),
    brands,
    subcategories: subcategories.map((slug) => ({ slug, name: SUBCATEGORY_LABEL[slug] ?? slug })),
    specs,
    availability: [{ slug: 'quote', name: 'Quote on request' }],
  };
}

export function subcategoryLabel(slug: string): string {
  return SUBCATEGORY_LABEL[slug] ?? slug;
}

export function curatedProductsInCategory(slug: string) {
  return productsInCategory(slug);
}

export function publicCatalogueProduct(product: CatalogueProduct) {
  return {
    slug: product.slug,
    href: product.href,
    title: product.title,
    summary: product.summary,
    brand: product.brand,
    partNumber: product.partNumber,
    categorySlug: product.categorySlug,
    categoryName: product.categoryName,
    subcategory: product.subcategory,
    availability: product.availability,
    availabilityLabel: product.availabilityLabel,
    specs: product.specs,
    facets: product.facets,
    concepts: product.concepts,
    searchText: product.searchText,
    imageSrc: product.imageSrc,
    imageAlt: product.imageAlt,
  };
}
