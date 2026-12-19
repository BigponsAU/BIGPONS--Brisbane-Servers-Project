import { execFileSync } from 'child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { PRICES_APPROVED } from '../src/data/shop/prices';
import { CHECKOUT_ENABLED, ORDER_TRACKING_ENABLED, QUOTE_ENABLED } from '../src/data/shop/shop-config';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(projectRoot, '..');

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) found.push(...walk(full));
    else found.push(full);
  }
  return found;
}

function forbiddenPath(file: string): boolean {
  const path = file.replace(/\\/g, '/');
  return (
    /\/src\/pages\/account(?:\.astro|\/)/.test(path)
    || /\/src\/components\/account\//.test(path)
    || /\/src\/layouts\/AccountSiteShell/.test(path)
    || /\/src\/styles\/portal-/.test(path)
    || /\/src\/data\/account-workspace/.test(path)
    || /\/src\/scripts\/account-/.test(path)
    || /\/src\/pages\/_api\/auth\//.test(path)
    || /\/src\/pages\/_api\/billing\//.test(path)
    || /\/src\/lib\/billing\//.test(path)
    || /\/src\/data\/billing-offer/.test(path)
    || /\/src\/lib\/db\/auth-/.test(path)
    || /\/src\/utils\/auth/.test(path)
  );
}

describe('phase 2 guardrails', () => {
  it('keeps the public flags off', () => {
    expect(PRICES_APPROVED).toBe(false);
    expect(QUOTE_ENABLED).toBe(false);
    expect(CHECKOUT_ENABLED).toBe(false);
    expect(ORDER_TRACKING_ENABLED).toBe(false);
  });

  it('does not change account, portal, billing, or auth files', () => {
    const diff = execFileSync('git', ['diff', '--name-only', 'main...HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    const capitalisation = execFileSync(
      'git',
      ['diff', '--name-only', 'origin/cursor/shop-buy-now-f7da...origin/cursor/site-capitalisation-b4c6'],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    const allowed = new Set(capitalisation.split('\n').map((line) => line.trim()).filter(Boolean));
    const flagged = diff
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .filter(forbiddenPath)
      .filter((file) => !allowed.has(file));
    expect(flagged).toEqual([]);
  });

  it('has no shop code that places a supplier order or stores a secret', () => {
    const roots = [
      join(projectRoot, 'src', 'lib', 'shop'),
      join(projectRoot, 'src', 'pages', '_api', 'shop'),
      join(projectRoot, 'src', 'pages', 'shop'),
      join(projectRoot, 'src', 'components', 'shop'),
      join(projectRoot, 'docs', 'shop'),
    ];
    const files = roots.flatMap((dir) => walk(dir));
    const source = files.map((file) => readFileSync(file, 'utf8')).join('\n');
    expect(source).not.toMatch(/sk_live|sk_test|whsec_/);
    expect(source).not.toMatch(/dealerex/i);
    expect(source).not.toMatch(/\b\d{3}-\d{3}\b/);
    expect(source).not.toContain('placeSupplierOrder');
    const fetches = files.filter((file) => /\bfetch\s*\(/.test(readFileSync(file, 'utf8')));
    const unexpected = fetches.filter((file) => !file.endsWith(`${join('lib', 'shop', 'stripe-shop.ts')}`) && !file.endsWith('.astro') && !file.includes(`${join('scripts')}`));
    expect(unexpected.map((file) => relative(projectRoot, file))).toEqual([]);
    const stripe = readFileSync(join(projectRoot, 'src', 'lib', 'shop', 'stripe-shop.ts'), 'utf8');
    expect(stripe).toContain('https://api.stripe.com/v1/checkout/sessions');
    expect(stripe).not.toMatch(/dicker|ingram|synnex/i);
  });
});
