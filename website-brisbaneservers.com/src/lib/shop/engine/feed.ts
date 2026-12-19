import type { FeedRow } from './types';

const HEADER_ALIASES: Record<string, keyof FeedRow> = {
  stockcode: 'stockCode',
  vendorstockcode: 'vendorStockCode',
  [['dealer', 'ex'].join('')]: 'tradeEx',
  stockavailable: 'stockAvailable',
  status: 'status',
  type: 'type',
  primarycategory: 'primaryCategory',
  secondarycategory: 'secondaryCategory',
  vendor: 'vendor',
  stockdescription: 'description',
  [['rrp', 'ex'].join('')]: 'listEx',
};

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function toNumber(value: string | undefined): number | null {
  if (value == null) return null;
  const cleaned = value.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseFeedCsv(text: string): FeedRow[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0] ?? '').map((header) => header.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const rows: FeedRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = parseCsvLine(line);
    const raw: Record<string, string> = {};
    headers.forEach((header, index) => {
      raw[header] = cells[index] ?? '';
    });
    const mapped: Partial<FeedRow> = {};
    for (const [alias, key] of Object.entries(HEADER_ALIASES)) {
      const value = raw[alias];
      if (value == null) continue;
      if (key === 'tradeEx' || key === 'stockAvailable' || key === 'listEx') {
        (mapped as Record<string, number | null>)[key] = toNumber(value);
      } else {
        (mapped as Record<string, string>)[key] = value.trim();
      }
    }
    rows.push({
      stockCode: mapped.stockCode ?? '',
      vendorStockCode: mapped.vendorStockCode ?? '',
      tradeEx: mapped.tradeEx ?? null,
      stockAvailable: mapped.stockAvailable ?? null,
      status: (mapped.status ?? '').toUpperCase(),
      type: mapped.type ?? '',
      primaryCategory: mapped.primaryCategory ?? '',
      secondaryCategory: mapped.secondaryCategory ?? '',
      vendor: mapped.vendor ?? '',
      description: mapped.description ?? '',
      listEx: mapped.listEx ?? null,
    });
  }
  return rows;
}

export function chunkRows<T>(rows: T[], size: number): T[][] {
  const chunks: T[][] = [];
  const width = Math.max(1, size);
  for (let i = 0; i < rows.length; i += width) {
    chunks.push(rows.slice(i, i + width));
  }
  return chunks;
}

export function indexFeedByMpn(rows: FeedRow[]): Map<string, FeedRow> {
  const index = new Map<string, FeedRow>();
  for (const row of rows) {
    const keys = [row.vendorStockCode, row.stockCode]
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean);
    for (const key of keys) {
      if (!index.has(key)) index.set(key, row);
    }
  }
  return index;
}
