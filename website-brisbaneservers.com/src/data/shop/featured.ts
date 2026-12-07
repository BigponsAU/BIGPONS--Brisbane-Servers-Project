/**
 * Featured items for the rotating section on /shop.
 *
 * Own titles and own wording only. No supplier cost, no stock level, no
 * supplier price list text. A price is never stored here: it comes from
 * prices.ts and only shows after approval.
 *
 * The section stays hidden while FEATURED_APPROVED is false. Matthew sets it
 * to true in the same pull request that approves the first featured prices.
 */
export const FEATURED_APPROVED = false;

/** How many items show at once. */
export const FEATURED_SLOTS = 4;

/** The set changes every this many days (Brisbane time). The site must rebuild at least this often. */
export const FEATURED_ROTATION_DAYS = 7;

export type FeaturedListing = 'priced' | 'quote_only';

export interface FeaturedItem {
  /** Key into prices.ts. */
  id: string;
  title: string;
  brand: string;
  mpn: string;
  group: string;
  summary: string;
  listing: FeaturedListing;
  /** Date Matthew approved this item for display. Null keeps it hidden. */
  approvedOn: string | null;
}

/** Candidate pool. Items stay hidden until approvedOn is set. */
export const featuredPool: FeaturedItem[] = [
  {
    id: 'feat-rtx-a400',
    title: 'NVIDIA RTX A400 graphics card, 4 GB',
    brand: 'NVIDIA',
    mpn: '900-5G172-2560-000',
    group: 'Graphics',
    summary: 'Single-slot professional graphics card with 4 GB of memory and four mini DisplayPort outputs.',
    listing: 'quote_only',
    approvedOn: null,
  },
  {
    id: 'feat-exos-20tb',
    title: 'Seagate Exos 20 TB enterprise hard drive',
    brand: 'Seagate',
    mpn: 'ST20000NM002H',
    group: 'Storage',
    summary: '20 TB 3.5 inch SATA enterprise drive for NAS and server capacity, with a manufacturer warranty.',
    listing: 'priced',
    approvedOn: null,
  },
  {
    id: 'feat-reyee-es228gsp',
    title: 'Ruijie Reyee 24-port PoE+ cloud managed switch',
    brand: 'Ruijie Reyee',
    mpn: 'RG-ES228GS-P-V2',
    group: 'Networking',
    summary: 'Gigabit switch with 24 PoE+ ports and two SFP uplinks for small and mid-size office networks.',
    listing: 'priced',
    approvedOn: null,
  },
  {
    id: 'feat-instanton-ap32',
    title: 'HPE Aruba Instant On AP32 Wi-Fi 6E access point',
    brand: 'HPE Aruba Networking',
    mpn: 'S1T23A',
    group: 'Networking',
    summary: 'Ceiling-mount Wi-Fi 6E access point managed from the Instant On app. Powered over Ethernet or by adapter.',
    listing: 'priced',
    approvedOn: null,
  },
  {
    id: 'feat-samsung-s85th-40',
    title: 'Samsung ViewFinity S85TH 40 inch curved 5K2K monitor',
    brand: 'Samsung',
    mpn: 'LS40H850TAEXXY',
    group: 'Displays',
    summary: '40 inch curved ultrawide monitor with USB-C and Thunderbolt connections and a manufacturer warranty.',
    listing: 'priced',
    approvedOn: null,
  },
];
