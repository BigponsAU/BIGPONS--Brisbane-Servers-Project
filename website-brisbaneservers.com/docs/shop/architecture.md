# Shop architecture

The shop lives in `website-brisbaneservers.com`. The public site is a static Astro build. The API is the existing Cloudflare Worker at `https://api.brisbaneservers.com/api`. Shop routes are registered in `standalone-api/route-manifest.ts`.

Nothing in this shop places an order with a supplier. A person does that in the supplier's own portal, and only after the cash gate is green.

## Pages

| Path | What a visitor sees with the flags off |
|---|---|
| `/shop` and `/shop/category/...` | The catalogue. Item pages are not in the sitemap |
| `/shop/[slug]` | One item. The action is "Request a quote". Prices show "Quote on request" |
| `/shop/quote` | Quote form when quotes are on. Otherwise an email line and the 2 business day reply |
| `/shop/policies/delivery` | Delivery policy |
| `/shop/policies/returns-and-warranty` | Returns and warranty |
| `/shop/policies/pre-orders` | Pre-orders |
| `/shop/policies/payments` | Payments |
| `/shop/terms` | Goods terms, including the quote privacy notice |
| `/shop/checkout` | Closed sentence until checkout is on. A preview branch can show a card review that takes no payment |
| `/shop/basket` | Closed until that same preview is on. Then one placeholder total, including GST and delivery |
| `/shop/order/` and `/shop/order/:ref` | Closed until checkout or order tracking is on. The reference stays in the browser address. Pages serves one shell |
| `/shop/admin/` and `/shop/admin/:ref` | Closed until the back-office flag is on |
| `/orders` | Closed until order tracking is on. Lookup is the order reference plus the email, or the signed link from the email |

`/orders` is not inside the account area. It does not use the sign-in session.

## Data

Catalogue rows are checked in under `src/data/shop/`. The public view never includes supplier cost, stock codes, or trade price. `PRICES_APPROVED` in `prices.ts` is false, so every public price is "Quote on request". Proposed bundle prices, including card-fee inclusion, live in `src/lib/shop/preview-prices.ts` and stay labelled as not approved. Ranking order comes from the customer-facing ranked catalogue. A feed refresh can be loaded with `scripts/refresh-shop-catalogue.ts`. Scheduled refresh stays off, including on production.

Policy sentences that the build treats as publication blockers live in `src/data/shop/policies.ts`. Each block has `tbd`. If `PUBLIC_SHOP_LIVE=1` and any block is still `tbd: true`, the build fails. As of 4 December 2026 every block is `tbd: false`.

Orders are not stored in the catalogue. See [database.md](database.md). Tests and a machine without `DATABASE_URL` use memory. Production without `DATABASE_URL` refuses to keep an order.

## Flags

Page HTML is baked at build time. The worker reads the same names at request time. Both must be set before a feature is really on. Defaults are off. Names and meanings are in [configuration.md](configuration.md).

The preview basket is separate. It is on for a Cloudflare Pages branch other than `main`, or when `PUBLIC_SHOP_BUY_PREVIEW=1`, and it stays off on the production branch. It does not create an order and it does not change the cash gate.

## API routes

| Method and path | When it runs |
|---|---|
| `POST /api/shop/quote-request` | Quote flag on. Emails the customer and `SHOP_NOTIFY_EMAIL` |
| `POST /api/shop/price-preview` | Checkout flag on. Prices the basket on the server |
| `POST /api/shop/orders` | Checkout flag on. Creates `BP-ORD-YYYY-NNNN` and a one-time link |
| `POST /api/shop/checkout-session` | Checkout flag on, and only for a card or PayTo order the rules allow |
| `POST /api/shop/stripe-webhook` | Stripe signature must match. This is the only place a card payment is marked paid |
| `GET /api/shop/orders/:ref` | Checkout or tracking on. Needs the signed token |
| `POST /api/shop/order-lookup` | Tracking on. Needs the reference and the email on the order |
| `POST /api/shop/returns` | Checkout or tracking on. Needs the token, or the reference and email |
| `GET /api/shop/admin/orders` | Back office. Needs `SHOP_ADMIN_TOKEN` |
| `GET` and `POST /api/shop/admin/orders/:ref` | Same token. Checklist actions |
| `GET /api/shop/admin/export.csv` | Same token. Cost column only when `includeCost=1` |

The success page never decides that a card payment worked. Only the webhook does, and only after the signature check.

## How an order is priced and paid

The server ignores any price sent by the browser. It reads the catalogue. GST is the included tax in the one total. There is no extra fee line for the way someone pays.

Hardware is networking, storage, and business notebooks. A bundle that includes any of those is PayID only while `SHOP_HARDWARE_CARD_MODE` is `A` (the default). Software, licences, and online services use Stripe hosted Checkout. Setup and support can use either rail. A single hardware product that is not a fixed bundle stays quote-only. PayTo is off unless `SHOP_STRIPE_PAYTO_ENABLED` is `1`.

A pre-order charges the deposit, not the full total. The deposit on a bundle must be from 20 to 30 percent or the order is refused. The approved default for new pre-order quotes is 25 percent.

## Order states

The only state changes go through `moveOrder` in `src/lib/shop/states.ts`.

Main path: `awaiting_payment` → `payment_received` → `funds_cleared` → `supplier_order_placed` → `supplier_confirmed` → `dispatched` → `delivered` → `closed`.

Other states:

- `paid_card_held` — card or PayTo payment for hardware, waiting for a person's release decision
- `deposit_held` — pre-order deposit recorded, balance not yet cleared
- `cancelled`, `refund_pending`, `refunded`, `dispute_open`
- `return_requested`, `return_resolved`
- `quote_requested` and `quoted` exist in the list. The live shop creates orders at `awaiting_payment`

A Stripe webhook cannot move an order to `funds_cleared` or `supplier_order_placed`. Those two steps require an admin actor. `supplier_order_placed` also requires the cash gate to have passed.

Customer labels, in order: Order received, Payment received, Payment cleared, Ordered from our supplier, Dispatched, Delivered. Dates appear once that step has happened. A supplier date is shown only with the word "estimate".

## Cash gate

Before anyone records "supplier order placed", every check in `evaluateSupplierOrderGate` must pass:

1. Funds cleared, with a date, the word admin, and a bank reference. A Stripe success message is not this tick.
2. Card and PayTo also need a written card-release decision. PayID does not. If hardware card mode is `B`, the hold days must have passed as well.
3. `SUPPLIER_LIMIT_GATE_CENTS` must be set, and a current supplier balance must be entered. The order is refused if balance plus this order would go over the limit. The limit is not hard-coded.
4. Gross profit on the order must be at least `MIN_GROSS_PROFIT_CENTS`, or 7500 cents if that variable is unset. Profit is the ex-GST total minus the supplier cost ex GST.
5. The cost must have been re-checked.
6. Availability must have been confirmed within 24 hours, or the order is a pre-order.
7. A pre-order also needs the allocation confirmed and the balance cleared.

The back office button stays disabled until those checks are green. Recording the supplier order stores the reference, the estimate, and the time. It does not call the supplier.
