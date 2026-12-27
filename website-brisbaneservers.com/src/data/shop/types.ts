export type DeliveryMode = 'drop_ship' | 'pre_order';

export type SupplierId = 'dicker' | 'mmt' | 'wasabi' | 'microsoft_direct';

export interface ProductImage {
  src: string;
  alt: string;
  rightsConfirmed: boolean;
  /** Owner-approved for the unpublished preview while vendor clearance is pending. */
  previewImage?: boolean;
  vendorClearancePending?: boolean;
}

/** Supplier fields are catalogue metadata. Do not render them on pages. */
export interface ProductSupplier {
  id: SupplierId;
  stockCode?: string;
  status?: string;
  type?: string;
}

export interface Product {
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
  /** Optional. Customer-facing catalogue rows omit supplier stock codes. */
  supplier?: ProductSupplier;
  freight: 'included_metro' | 'quoted';
  images?: ProductImage[];
}

export interface BundleInclude {
  productId: string;
  qty: number;
  note?: string;
}

export interface BundleService {
  serviceId: string;
  optional: boolean;
}

export interface Bundle {
  id: string;
  slug: string;
  placeholder: boolean;
  name: string;
  tagline: string;
  audience: string;
  includes: BundleInclude[];
  services: BundleService[];
  notIncluded: string[];
  deliveryMode: DeliveryMode;
  deliveryText: string;
  warrantyText: string;
  /** Pre-order bundles only. Must be 20 to 30 before checkout can price a deposit. */
  depositPercent?: number;
}

export interface ServiceAddOn {
  id: string;
  name: string;
  scope: string[];
  exclusions: string[];
  assumptions: string[];
}

export interface Category {
  slug: string;
  name: string;
  sentence: string;
}
