import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('Wasabi dashboard card', () => {
  it('keeps the slim card, slide-out topics, and compliant copy', () => {
    const card = readFileSync(join(root, 'src/components/shop/ShopAddonShowcase.astro'), 'utf8');
    const body = readFileSync(join(root, 'src/components/shop/ShopItemBody.astro'), 'utf8');
    const script = readFileSync(join(root, 'src/scripts/wasabi-capacity.ts'), 'utf8');
    const source = `${card}\n${body}`;

    const catalogue = readFileSync(join(root, 'src/data/shop/catalogue-customer-facing.json'), 'utf8');
    expect(card).toContain('Wasabi Cloud Backup Vault');
    expect(card).toContain('Lock out ransomware in Sydney. Zero setup fee when paired with an installed bundle.');
    expect(card).toContain('Zero setup with any installed pack');
    expect(card).not.toMatch(/\$\d/);
    expect(card).toContain('Provisioned and monitored by Brisbane Servers');
    expect(card).toContain('Sydney & immutable');
    expect(card).toContain('Predictable billing');
    expect(card).toContain('Setup & AU support');
    expect(card).toContain('Large-volume RCS / Flex');
    expect(card).toContain('Back to options');
    expect(card).toContain('/images/shop/wasabi-brand-stacked.webp');
    expect(card).toContain("within Wasabi's reasonable-use policy");
    expect(card).toContain('Backed by Brisbane Servers');
    expect(card).not.toContain('ABN 93 297 393 962');
    expect(catalogue).not.toContain('Local Australian support from BIGPONS, ABN 93 297 393 962.');
    expect(catalogue).toContain('Backed by Brisbane Servers');
    const page = readFileSync(join(root, 'src/pages/shop/[slug].astro'), 'utf8');
    const nav = readFileSync(join(root, 'src/data/navigation.ts'), 'utf8');
    expect(page).toContain('ShopAddonShowcase');
    expect(page).toContain('WASABI_PUBLIC_SLUG');
    expect(page.indexOf('id="wasabi-cloud-backup"')).toBeGreaterThan(-1);
    expect(page.indexOf('id="wasabi-cloud-backup"')).toBeLessThan(page.indexOf('id="shop-item-details"'));
    expect(nav).toContain('Cloud Backup (Wasabi)');
    expect(nav).toContain('/shop/wasabi-cloud-backup');
    expect(script).toContain('closeWasabiDash');
    expect(source).not.toMatch(/sovereign/i);
    expect(source).not.toMatch(/certified/i);
    expect(source).not.toMatch(/authorised Wasabi partner/i);
    expect(source).not.toMatch(/authorized/i);
    expect(source).not.toMatch(/no egress fees/i);
  });
});
