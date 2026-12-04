import type { Bundle } from './types';

/** Clearly fake bundles. Names start with "Example". */
export const bundles: Bundle[] = [
  {
    id: 'example-office-starter',
    slug: 'example-office-starter',
    placeholder: true,
    name: 'Example Office Starter',
    tagline: 'An example notebook, switch, and setup, quoted together.',
    audience: 'A small office that wants one example quote instead of separate lines.',
    includes: [
      { productId: 'example-notebook', qty: 1, note: 'Example notebook only.' },
      { productId: 'example-switch', qty: 1 },
    ],
    services: [
      { serviceId: 'example-setup', optional: false },
      { serviceId: 'example-handover', optional: true },
    ],
    notIncluded: [
      'Backup disk.',
      'Mailbox licence.',
      'Cabling in walls.',
    ],
    deliveryMode: 'pre_order',
    deliveryText: 'Dispatch is an estimate confirmed on the quote. This example bundle is not in stock.',
    warrantyText: 'Each example item keeps the warranty named on its own line.',
  },
];
