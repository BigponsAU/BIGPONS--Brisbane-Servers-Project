export const WASABI_PRODUCT_ID = 'wasabi-cloud-vault-1tb';
export const WASABI_PRODUCT_SLUG = 'wasabi-cloud-vault-1tb';
export const WASABI_PUBLIC_SLUG = 'wasabi-cloud-backup';
export const WASABI_PUBLIC_PATH = '/shop/wasabi-cloud-backup';

export function wasabiInternalSlug(slug: string): string {
  return slug === WASABI_PUBLIC_SLUG ? WASABI_PRODUCT_SLUG : slug;
}

export function shopProductPath(slug: string): string {
  return slug === WASABI_PRODUCT_SLUG || slug === WASABI_PUBLIC_SLUG ? WASABI_PUBLIC_PATH : `/shop/${slug}`;
}
export const WASABI_VAULT_TITLE = 'Brisbane Servers Cloud Vault';

export type WasabiCapacityGroup = 'standard' | 'volume';

export interface WasabiCapacityTier {
  id: string;
  label: string;
  group: WasabiCapacityGroup;
  fit: string;
  cta: string;
}

export const WASABI_CAPACITY_TIERS: WasabiCapacityTier[] = [
  {
    id: '1tb',
    label: '1 TB',
    group: 'standard',
    fit: '1 TB = Small office & NAS essential backup',
    cta: 'Add 1 TB to this quote',
  },
  {
    id: '2tb',
    label: '2 TB',
    group: 'standard',
    fit: '2 TB = Growing team & multi-server backup',
    cta: 'Add 2 TB to this quote',
  },
  {
    id: '5tb',
    label: '5 TB',
    group: 'standard',
    fit: '5 TB = Growing team & multi-server backup',
    cta: 'Add 5 TB to this quote',
  },
  {
    id: '10tb',
    label: '10 TB',
    group: 'standard',
    fit: '10 TB = High-retention business archive',
    cta: 'Add 10 TB to this quote',
  },
  {
    id: '25tb',
    label: '25 TB+',
    group: 'volume',
    fit: '25 TB+ = Reserved Capacity or Flex volume quote',
    cta: 'Quote 25 TB+ volume',
  },
  {
    id: '50tb',
    label: '50 TB+',
    group: 'volume',
    fit: '50 TB+ = Reserved Capacity or Flex volume quote',
    cta: 'Quote 50 TB+ volume',
  },
  {
    id: '100tb',
    label: '100 TB+',
    group: 'volume',
    fit: '100 TB+ = Reserved Capacity or Flex volume quote',
    cta: 'Quote 100 TB+ volume',
  },
];

export const WASABI_DEFAULT_TIER = WASABI_CAPACITY_TIERS[0];

export function wasabiTierById(id: string | null | undefined): WasabiCapacityTier {
  return WASABI_CAPACITY_TIERS.find((tier) => tier.id === id) ?? WASABI_DEFAULT_TIER;
}

export function wasabiQuotePath(capacityId: string = WASABI_DEFAULT_TIER.id, bundle?: string): string {
  const tier = wasabiTierById(capacityId);
  const params = new URLSearchParams({
    add: WASABI_PRODUCT_ID,
    capacity: tier.id,
  });
  if (bundle) params.set('bundle', bundle);
  return `/shop/quote?${params.toString()}`;
}

export function wasabiQuoteIntent(capacityId: string | null | undefined, bundle?: string | null): string {
  const tier = wasabiTierById(capacityId);
  const pairing = bundle ? ` Paired with ${bundle}.` : '';
  return `${WASABI_VAULT_TITLE}, ${tier.label}. ${tier.fit}.${pairing} Quote on request.`;
}
