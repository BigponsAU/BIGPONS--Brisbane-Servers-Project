import { describe, expect, it } from 'vitest';
import { rankedBundleListings, rankedListingsForCategory } from '../src/lib/shop/ranking/listings';
import { algorithmListingCards, remainingCatalogueCards } from '../src/lib/shop/category-listings';
import { rankFeedInChunks } from '../src/lib/shop/ranking/rank-feed';
import { parseFeedCsv } from '../src/lib/shop/engine/feed';

describe('ranked catalogue listings', () => {
  it('orders each category by attractiveness rank and lists more than four items', () => {
    for (const slug of ['networking', 'storage', 'business-notebooks', 'software-and-licensing']) {
      const rows = rankedListingsForCategory(slug);
      expect(rows.length).toBeGreaterThan(4);
      expect(rows.length).toBe(48);
      for (let i = 1; i < rows.length; i += 1) {
        expect(rows[i]!.rank).toBeGreaterThan(rows[i - 1]!.rank);
        expect(rows[i]!.score).toBeLessThanOrEqual(rows[i - 1]!.score);
      }
      expect(rows.every((row) => row.priceAudIncGst === null)).toBe(true);
    }
    expect(rankedBundleListings().length).toBeGreaterThan(4);
  });

  it('keeps dealer fields out of the customer-facing ranked data', () => {
    const raw = JSON.stringify(rankedListingsForCategory('networking'));
    expect(raw).not.toMatch(/dealerEx|costExGst|supplierStockCode|stockAvailable|marginHeadroom/i);
  });

  it('keeps the category page listing free of ranking labels', async () => {
    const { readFileSync } = await import('fs');
    const { dirname, join } = await import('path');
    const { fileURLToPath } = await import('url');
    const source = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'pages', 'shop', 'category', '[slug].astro'),
      'utf8',
    );
    expect(source).not.toMatch(/Ranked catalogue|Ranked listings|attractiveness|Score \{|shop-ranked-rank|shop-product-list/);
    expect(source).toMatch(/quote on request/i);
    expect(source).toContain('algorithmListingCards');
    expect(source).toContain('ShopCatalogueBrowser');
    expect(source).not.toMatch(/Ranked/);
  });

  it('shows algorithm products as cards in algorithm order and keeps one card for duplicates', () => {
    const storage = algorithmListingCards('storage');
    const ranked = rankedListingsForCategory('storage');
    expect(storage).toHaveLength(ranked.length);
    expect(storage[0]?.title).toBe('Seagate IronWolf 4TB 3.5-inch SATA NAS hard drive');
    expect(storage[0]?.href).toBe('/shop/seagate-ironwolf-4tb');
    expect(storage[3]?.title).toBe('Seagate IronWolf 8TB 3.5-inch SATA NAS hard drive');
    expect(remainingCatalogueCards('storage').map((card) => card.title).join(' ')).not.toMatch(/IronWolf 4TB|IronWolf 8TB/);

    const networking = algorithmListingCards('networking');
    const networkingRanked = rankedListingsForCategory('networking');
    expect(networking[0]?.title).toBe(networkingRanked[0]?.title);
    expect(networking[29]?.href).toBe('/shop/ubiquiti-u7-pro');
    expect(remainingCatalogueCards('networking').some((card) => card.href === '/shop/ubiquiti-u7-pro')).toBe(false);

    const software = algorithmListingCards('software-and-licensing');
    expect(software[44]?.title).toMatch(/Veeam Data Cloud for Microsoft 365 Express/);
    expect(software[23]?.title).toMatch(/Adobe Acrobat Sign Solutions Business/);
    expect(software.every((card) => !/\$\d/.test(card.description))).toBe(true);
  });
});

describe('ranking from a feed chunk', () => {
  it('drops out-of-stock hardware and orders remaining rows by score', () => {
    const csv = [
      'StockCode,VendorStockCode,DealerEx,StockAvailable,Status,Type,PrimaryCategory,SecondaryCategory,Vendor,StockDescription,RRPEx',
      'A1,GS308EPP,80,60,A,StockedItem,NETWORKING,SWITCHES,NETGEAR,Netgear GS308EPP 8 port PoE switch 123W,199',
      'A2,GS108LP,70,8,A,StockedItem,NETWORKING,SWITCHES,NETGEAR,Netgear GS108LP 8 port PoE switch,149',
      'A3,OLD,40,0,A,StockedItem,NETWORKING,SWITCHES,NETGEAR,Netgear old switch,99',
    ].join('\n');
    const ranked = rankFeedInChunks(parseFeedCsv(csv), { chunkSize: 2, topN: 48 });
    expect(ranked.Networking?.map((row) => row.title).join(' ')).not.toMatch(/old switch/i);
    expect((ranked.Networking?.length ?? 0)).toBeGreaterThan(0);
    if ((ranked.Networking?.length ?? 0) > 1) {
      expect(ranked.Networking![0]!.score).toBeGreaterThanOrEqual(ranked.Networking![1]!.score);
    }
    expect(JSON.stringify(ranked)).not.toMatch(/dealerEx|DealerEx|stockCode/i);
  });
});
