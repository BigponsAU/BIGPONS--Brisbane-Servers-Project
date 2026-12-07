import { isAbsolute, relative, resolve } from 'path';
import type { Approval } from './types';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Write approved prices into the text of src/data/shop/prices.ts.
 * Only the three fields of existing entries change. Unknown ids throw, so a typo
 * can never add a stray row. The caller still has to set PRICES_APPROVED by hand.
 */
export function patchPricesSource(source: string, approvals: Approval[]): string {
  let out = source;
  for (const approval of approvals) {
    if (!DATE.test(approval.approvedOn)) throw new Error(`${approval.id}: approvedOn must be YYYY-MM-DD`);
    if (!Number.isInteger(approval.priceIncCents) || approval.priceIncCents <= 0) {
      throw new Error(`${approval.id}: price must be positive whole cents`);
    }
    const escaped = approval.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(['"]${escaped}['"]\\s*:\\s*)\\{[^}]*\\}`);
    if (!pattern.test(out)) throw new Error(`${approval.id}: no entry in prices.ts`);
    out = out.replace(
      pattern,
      `$1{ priceIncGstCents: ${approval.priceIncCents}, approvedOn: '${approval.approvedOn}', validDays: 7 }`,
    );
  }
  return out;
}

/** Private files (costs, feeds, review sheets) must never be written inside the repo. */
export function assertOutsideRepo(path: string, repoRoot: string): void {
  const rel = relative(resolve(repoRoot), resolve(path));
  const inside = rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  if (inside) throw new Error(`Refusing to use ${path}: private catalogue files must live outside the repo`);
}
