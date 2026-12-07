# Catalogue pipeline (staff documentation)

Turns the supplier stock feed into a draft price list, sorts the lines into "approved by rule" and "needs a person", and writes only approved prices into the shop.

Nothing here publishes anything. The shop reads prices from `src/data/shop/prices.ts`. That file changes only through a pull request that Matthew approves. `PRICES_APPROVED` and `FEATURED_APPROVED` stay `false` until he flips them.

## What stays out of the repo

Supplier cost, stock levels, RRP, the feed files, review sheets and the list of approved costs all live in a private folder **outside** the repo, for example `~/bigpons-private`. The CLI refuses a private folder inside the repo. `.gitignore` in this folder blocks `*.csv`, `*.zip` and `*.xlsx` as a second guard.

Private folder layout:

```
bigpons-private/
  config.json      settings, review policy, curated range, bundle pairing rules (all optional)
  watchlist.csv    the curated range: id, sku, title, mpn, category, brand, featured, freight_ex, min_stock
  market.csv       sku, retailer, url, price_inc, seen_on (optional, from real retailer pages)
  approved.json    last approved price and cost per id (written by `apply`)
  feeds/<date>/    the feed attachment (datafeed.zip or .csv)
  out/<date>/      draft.json, review.csv, summary.json, bundles.suggested.json, approvals.json
```

## Daily flow

1. The Dicker "Stock Availability CSV" email arrives (noreply@dickerdata.com.au, attachment `datafeed.zip`). Save the attachment into `feeds/<date>/`.
2. `npx tsx scripts/catalogue-pipeline/cli.ts draft --private ~/bigpons-private --feed feeds/<date>/datafeed.zip`
3. Read `out/<date>/summary.json`. Only `REVIEW` rows need a person.
4. Approve:
   - `approve --auto --by rules` records approvals for every `AUTO` row.
   - `approve --bulk-category networking --by MO` approves the `REVIEW` rows in a category (hard-flagged rows are skipped and listed).
   - `approve --reviewed review.csv` reads the sheet where Matthew marked rows `Y` (initials required; price must be at or below RRP and at or above the floor).
5. `apply --private ~/bigpons-private --date <date>` writes the approved prices into `prices.ts` and updates `approved.json`. Review the diff and open a pull request. Only `prices.ts` should change.

All commands take `--date YYYY-MM-DD` (default today).

## The rules

Defaults live in `types.ts` and can be overridden in `config.json`. Matthew chose this policy on 7 Dec 2026. The former 15% target no longer applies.

| Rule | Default |
|---|---|
| Sell price | The top of the observed AU market range (GST inclusive), rounded down to whole dollars |
| Floor margin of sell price ex GST | 10%. A line that cannot hold 10% at market is quote-only (no sell price) |
| Never above | RRP including GST, rounded down to whole dollars |
| Minimum gross profit per order | A$75 (a flag and a minimum quantity, not a block on the unit price) |
| Card fee | 1.65% of the GST-inclusive price plus A$0.30 |
| Refund and warranty reserve | 2% of sell ex GST |
| Sell prices | GST inclusive, whole dollars |

Market prices come from `market.csv` (real retailer pages). Without market data the row is flagged `NO_MARKET` and no price is proposed.

## Sorting: AUTO, REVIEW, HOLD

- **AUTO**: in the curated range, previously approved, holds the 10% floor at the market-high price, price within 5% and cost within 3% of the last approved figures, complete data. Approved by rule, no person needed.
- **REVIEW**: anything with one of these flags: `NEW_SKU`, `PRICE_CHANGE_OVER_X`, `COST_JUMP`, `OVER_RRP_CAPPED`, `QUOTE_ONLY`, `NO_MARKET`, `BELOW_FLOOR`, `MISSING_DATA`, `ABOVE_MARKET`.
- **HOLD**: `OUT_OF_STOCK`, `DISCONTINUED`, `NOT_IN_FEED`. No price shows and nobody needs to act. The row returns when the feed does.
- Informational only: `LOW_STOCK`, `MIN_QTY_FOR_GP`. The A$75 per-order gross profit check never blocks a unit price; it sets a minimum quantity.
- Bulk approval never clears `MISSING_DATA` or `BELOW_FLOOR`. Quote-only rows have no proposed price, so they are skipped in bulk approve until a person decides.

The first run puts every row in REVIEW as `NEW_SKU`. Approve by category once, then later runs are mostly AUTO.

## Curated range

Only the watchlist is ever priced. `config.json` can add a discovery range (Dicker categories and vendors) so new SKUs inside curated categories appear in the REVIEW queue, capped per run. Nothing outside the watchlist and the discovery range is looked at.

## Bundles

Model: `src/lib/shop/bundle-pricing.ts`. A bundle is slots (router, switch, access points, cabling, UPS, optional backup). Each slot has options (first is the default, more than one is a swap group), a quantity range and a required flag. Customers can remove optional slots, swap options and change quantities, or switch to buying the parts separately. The bundle price is the sum of the approved part prices minus a whole-percent discount (0 to 10).

`bundles.ts` proposes the discount: the largest whole percent that keeps every reachable composition (default, required only, each swap, maximum quantities) at or above the floor margin for the whole order. `suggestBundles` builds template proposals from category pairing rules in `config.json`, using only AUTO rows. A template is approved once, then it re-prices itself whenever part prices change.

The builder page is `/shop/bundles/build/<slug>`. It stays closed until `BUNDLE_BUILDER_APPROVED` is true.

## Featured items

`src/data/shop/featured.ts` is the pool. `src/lib/shop/featured.ts` rotates through it every `FEATURED_ROTATION_DAYS` days (weekly, Brisbane time, starting Monday), `FEATURED_SLOTS` at a time. The section on `/shop` shows nothing unless the quote flag is on, `FEATURED_APPROVED` is true and the item has `approvedOn` (priced items also need an approved price). The rotation is computed at build time, so the site has to rebuild at least weekly (the existing Cloudflare Pages deploy hook can do this on a schedule).

Refresh process for rotating stock:

1. Run the daily flow. Items on HOLD drop out automatically because their price is not approved or the item is held.
2. Weekly: look at `summary.json`, clear the REVIEW queue (bulk by category where it makes sense).
3. Weekly: add two or three new candidates to the watchlist, check three Australian retailer pages, record them in `market.csv`, and mark them `featured`.
4. Add or retire pool entries in `featured.ts` in a pull request. Never set `approvedOn` without Matthew's OK.
5. Before ordering from the supplier for any sale, re-check the price in the supplier portal.

## Tests

`npx vitest run scripts/catalogue-pipeline src/lib/shop`
