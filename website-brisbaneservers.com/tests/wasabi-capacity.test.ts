import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  WASABI_CAPACITY_TIERS,
  WASABI_DEFAULT_TIER,
  WASABI_VAULT_TITLE,
  shopProductPath,
  wasabiQuoteIntent,
  wasabiQuotePath,
} from '../src/data/shop/wasabi-capacity';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('Wasabi capacity tiers', () => {
  it('offers standard vaults and volume tiers with a 1 TB default', () => {
    expect(WASABI_VAULT_TITLE).toBe('Wasabi offsite cloud backup vault');
    expect(WASABI_DEFAULT_TIER.id).toBe('1tb');
    expect(WASABI_CAPACITY_TIERS.map((tier) => tier.label)).toEqual([
      '1 TB',
      '2 TB',
      '5 TB',
      '10 TB',
      '25 TB+',
      '50 TB+',
      '100 TB+ / Custom',
    ]);
    expect(shopProductPath('wasabi-cloud-vault-1tb')).toBe('/shop/wasabi-cloud-backup');
    expect(shopProductPath('wasabi-cloud-backup')).toBe('/shop/wasabi-cloud-backup');
    expect(wasabiQuotePath('5tb')).toBe('/shop/quote?add=wasabi-cloud-vault-1tb&capacity=5tb');
    expect(wasabiQuotePath('5tb', 'office-network-essential')).toBe(
      '/shop/quote?add=wasabi-cloud-vault-1tb&capacity=5tb&bundle=office-network-essential',
    );
    expect(wasabiQuoteIntent('5tb', 'office-network-essential')).toContain('office-network-essential');
    expect(wasabiQuoteIntent('25tb')).toContain('25 TB+');
    expect(WASABI_CAPACITY_TIERS.find((tier) => tier.id === '5tb')?.cta).toBe('Include 5 TB in quote');
    expect(WASABI_CAPACITY_TIERS.find((tier) => tier.id === '25tb')?.cta).toBe('Request 25 TB+ volume quote');
  });

  it('keeps restricted Wasabi claims out of customer-facing catalogue copy', () => {
    const catalogue = readFileSync(join(root, 'src/data/shop/catalogue-customer-facing.json'), 'utf8');
    expect(catalogue).not.toMatch(/authorised Wasabi partner/i);
    expect(catalogue).not.toMatch(/no egress or API request surprises/i);
    expect(catalogue).not.toMatch(/no egress fees/i);
    expect(catalogue).toContain('Wasabi offsite cloud backup vault');
    expect(catalogue).toContain("Wasabi's reasonable-use policy");
  });
});
