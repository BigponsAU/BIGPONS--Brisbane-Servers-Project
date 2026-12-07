import type { BundleTemplate } from '../../lib/shop/bundle-pricing';

/**
 * Bundle builder templates. The builder page stays closed while this is false.
 * Matthew sets it to true once the template parts and prices are approved.
 */
export const BUNDLE_BUILDER_APPROVED = false;

/**
 * Clearly fake example. Real templates come from the pipeline's category
 * pairing suggestions and are approved once as templates.
 */
export const bundleTemplates: BundleTemplate[] = [
  {
    id: 'example-network-starter',
    slug: 'example-network-starter',
    name: 'Example Network Starter',
    tagline: 'One example package: router, switch, cabling, optional access points, UPS and backup.',
    audience: 'Example only. A single site that needs a tidy, managed network.',
    placeholder: true,
    discountPercent: 0,
    slots: [
      {
        id: 'router',
        role: 'Router or firewall',
        required: true,
        qty: 1,
        minQty: 1,
        maxQty: 1,
        options: [
          { partId: 'example-net-router-a', name: 'Example Router A', brand: 'Example Brand', mpn: 'EXAMPLE-RTR-A' },
          { partId: 'example-net-router-b', name: 'Example Router B', brand: 'Example Brand', mpn: 'EXAMPLE-RTR-B' },
        ],
      },
      {
        id: 'switch',
        role: 'Switch',
        required: true,
        qty: 1,
        minQty: 1,
        maxQty: 4,
        options: [
          { partId: 'example-net-switch-a', name: 'Example Switch A', brand: 'Example Brand', mpn: 'EXAMPLE-SW-A' },
          { partId: 'example-net-switch-b', name: 'Example Switch B', brand: 'Example Brand', mpn: 'EXAMPLE-SW-B' },
        ],
      },
      {
        id: 'access-points',
        role: 'Access points',
        required: false,
        qty: 2,
        minQty: 1,
        maxQty: 8,
        options: [
          { partId: 'example-net-ap-a', name: 'Example Access Point A', brand: 'Example Brand', mpn: 'EXAMPLE-AP-A' },
          { partId: 'example-net-ap-b', name: 'Example Access Point B', brand: 'Example Brand', mpn: 'EXAMPLE-AP-B' },
        ],
      },
      {
        id: 'cabling',
        role: 'Patch cables',
        required: true,
        qty: 4,
        minQty: 1,
        maxQty: 24,
        options: [{ partId: 'example-net-cable', name: 'Example Patch Cable', brand: 'Example Brand', mpn: 'EXAMPLE-CAB' }],
      },
      {
        id: 'ups',
        role: 'UPS',
        required: false,
        qty: 1,
        minQty: 1,
        maxQty: 2,
        options: [{ partId: 'example-net-ups-a', name: 'Example UPS', brand: 'Example Brand', mpn: 'EXAMPLE-UPS' }],
      },
      {
        id: 'backup',
        role: 'Cloud backup (optional)',
        required: false,
        qty: 1,
        minQty: 1,
        maxQty: 4,
        options: [{ partId: 'example-backup-1tb', name: 'Example Cloud Backup, 1 TB for 12 months', brand: 'Example Brand', mpn: 'EXAMPLE-BKP' }],
      },
    ],
  },
];

export function allBundlePartIds(): Set<string> {
  return new Set(bundleTemplates.flatMap((template) => template.slots.flatMap((slot) => slot.options.map((option) => option.partId))));
}
