import bundlesFile from './bundles-customer-facing.json';
import type { Bundle, DeliveryMode } from './types';

interface BundlesFile {
  bundles: Array<{
    id: string;
    slug: string;
    placeholder: boolean;
    name: string;
    tagline: string;
    audience: string;
    includes: Array<{ productId: string; qty: number }>;
    services: Array<{ serviceId: string; name: string; optional: boolean }>;
    notIncluded: string[];
    deliveryMode: DeliveryMode;
    deliveryText: string;
    warrantyText: string;
  }>;
}

const source = bundlesFile as BundlesFile;

/** Customer-facing bundles. Proposed prices live separately and stay unapproved. */
export const bundles: Bundle[] = source.bundles.map((row) => ({
  id: row.id,
  slug: row.slug,
  placeholder: row.placeholder,
  name: row.name,
  tagline: row.tagline,
  audience: row.audience,
  includes: row.includes.map((line) => ({ productId: line.productId, qty: line.qty })),
  services: row.services.map((line) => ({ serviceId: line.serviceId, optional: line.optional })),
  notIncluded: row.notIncluded,
  deliveryMode: row.deliveryMode,
  deliveryText: row.deliveryText,
  warrantyText: row.warrantyText,
}));
