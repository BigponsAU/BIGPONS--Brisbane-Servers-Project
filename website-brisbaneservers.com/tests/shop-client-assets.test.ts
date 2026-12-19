import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const COST_FIELD = /DealerEx|dealerEx|costExGst|supplierStockCode|hardwareCostExGst|wasabiCost|marginHeadroom|unitCostExGst/i;

function walk(dir: string, files: string[] = []): string[] {
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

describe('customer-facing shop files', () => {
  it('keeps dealer cost fields out of checked-in customer-facing data', () => {
    const files = [
      'src/data/shop/catalogue-customer-facing.json',
      'src/data/shop/bundles-customer-facing.json',
      'src/data/shop/ranked-catalogue-customer-facing.json',
      'src/data/shop/proposed-prices-customer-facing.json',
    ];
    for (const file of files) {
      const source = readFileSync(join(root, file), 'utf8');
      expect(source, file).not.toMatch(COST_FIELD);
    }
  });

  it('keeps dealer cost fields out of built client assets when dist exists', () => {
    const dist = join(root, 'dist');
    if (!existsSync(dist)) return;
    const assets = walk(dist).filter((file) => {
      if (!/\.(js|css|html|json|mjs)$/i.test(file)) return false;
      const normalised = file.replace(/\\/g, '/');
      return !normalised.includes('/shop/admin') && !/ShopAdminConsole/i.test(normalised);
    });
    expect(assets.length).toBeGreaterThan(0);
    for (const file of assets) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(COST_FIELD);
    }
  });
});
