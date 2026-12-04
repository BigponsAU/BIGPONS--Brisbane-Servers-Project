import type { ServiceAddOn } from './types';

/** Clearly fake add-on services. Names start with "Example". */
export const services: ServiceAddOn[] = [
  {
    id: 'example-setup',
    name: 'Example Setup',
    scope: [
      'Unbox the example items named on the quote.',
      'Connect them on site in Brisbane metro.',
      'Confirm each item powers on.',
    ],
    exclusions: [
      'Cabling in walls.',
      'After-hours work.',
      'Items that are not on the quote.',
    ],
    assumptions: [
      'Fixed price for a defined scope.',
      'The site has power and a free bench.',
    ],
  },
  {
    id: 'example-handover',
    name: 'Example Handover',
    scope: [
      'A short walkthrough for the people named on the quote.',
      'A written list of what was left on site.',
    ],
    exclusions: [
      'Training beyond that walkthrough.',
      'Ongoing support after the handover day.',
    ],
    assumptions: [
      'Fixed price for a defined scope.',
      'The walkthrough is on the same day as setup.',
    ],
  },
];
