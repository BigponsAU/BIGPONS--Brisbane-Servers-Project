import bundlesFile from './bundles-customer-facing.json';
import type { ServiceAddOn } from './types';

interface BundlesFile {
  bundles: Array<{
    services: Array<{ serviceId: string; name: string; optional: boolean }>;
    notIncluded: string[];
  }>;
}

const source = bundlesFile as BundlesFile;
const seen = new Set<string>();

/** Service names taken from the customer-facing bundle file. Fees stay in pricing rules. */
export const services: ServiceAddOn[] = source.bundles.flatMap((bundle) =>
  bundle.services.flatMap((service) => {
    if (seen.has(service.serviceId)) return [];
    seen.add(service.serviceId);
    return [
      {
        id: service.serviceId,
        name: service.name,
        scope: [service.name],
        exclusions: bundle.notIncluded,
        assumptions: ['Fixed scope, confirmed on the quote.', 'Installation stays on request until an installer is in place.'],
      },
    ];
  }),
);
