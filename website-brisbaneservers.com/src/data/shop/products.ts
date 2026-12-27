import catalogue from './catalogue-customer-facing.json';
import type { DeliveryMode, Product } from './types';

interface CatalogueFile {
  products: Array<{
    id: string;
    slug: string;
    placeholder: boolean;
    brand: string;
    mpn: string;
    name: string;
    category: string;
    subcategory?: string;
    specSummary: string[];
    warrantyText: string;
    deliveryMode: DeliveryMode;
    freight: 'included_metro' | 'quoted';
    images?: Array<{ src: string; alt: string; rightsConfirmed: boolean }>;
  }>;
}

const source = catalogue as CatalogueFile;

/** Customer-facing catalogue. No supplier stock codes or dealer costs. */
export const products: Product[] = source.products.map((row) => ({
  id: row.id,
  slug: row.slug,
  placeholder: row.placeholder,
  brand: row.brand,
  mpn: row.mpn,
  name: row.name,
  category: row.category,
  subcategory: row.subcategory,
  specSummary: row.specSummary,
  warrantyText: row.warrantyText,
  deliveryMode: row.deliveryMode,
  freight: row.freight,
  images: row.images?.map((image) => ({
    ...image,
    previewImage: !image.rightsConfirmed,
    vendorClearancePending: !image.rightsConfirmed,
  })),
}));
