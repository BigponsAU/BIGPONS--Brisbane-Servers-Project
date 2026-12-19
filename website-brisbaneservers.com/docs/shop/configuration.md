# Shop configuration

Names only. Do not put values in the repository, in tests, or in chat. Set worker secrets with Wrangler from `website-brisbaneservers.com/workers/api`. Set the `PUBLIC_` names on the Pages build as well as on the worker, because the static pages are baked at build time.

After a secret change, redeploy the worker. After a `PUBLIC_` change, rebuild Pages.

## Switches that must stay off until you mean them

| Name | What `1` does |
|---|---|
| `PUBLIC_SHOP_QUOTE_ENABLED` | Shows the quote form and accepts `POST /api/shop/quote-request` |
| `PUBLIC_SHOP_CHECKOUT_ENABLED` | Shows checkout and accepts orders, price preview, and card sessions |
| `PUBLIC_SHOP_ORDER_TRACKING_ENABLED` | Shows `/orders`, the status timeline, and the lookup and returns routes |
| `PUBLIC_SHOP_ADMIN_ENABLED` | Shows the back-office pages. The API still requires `SHOP_ADMIN_TOKEN` |
| `PUBLIC_SHOP_LIVE` | Build check only. Fails the build if any block in `policies.ts` still has `tbd: true` |
| `PUBLIC_SHOP_SHOW_REVIEW_MARKERS` | Shows the text of any policy block that is still `tbd`. Approved blocks show either way |
| `PUBLIC_SHOP_BUY_PREVIEW` | Shows the basket and a card review that does not take payment. `1` turns it on outside the production branch. A Cloudflare Pages preview branch turns it on by itself. `0` forces it off. The production branch stays off even if this is `1`. It does not enable checkout, Stripe, PayID, or email |

`PRICES_APPROVED` is not an environment variable. It is a constant in `src/data/shop/prices.ts`. Leave it false until Matthew puts real approved prices in that file himself. While it is false, a row with a price fails the build.

`QUOTE_ENABLED`, `CHECKOUT_ENABLED`, and `ORDER_TRACKING_ENABLED` in `src/data/shop/shop-config.ts` are also constants. They stay false. Use the `PUBLIC_` variables above.

`PUBLIC_SHOP_BUY_PREVIEW` is not checkout. Preview bundle figures come from the proposed pricing engine and stay labelled as not approved. They are not written into `prices.ts`. `PRICES_APPROVED` stays false. A Pages build with `CF_PAGES=1` and `CF_PAGES_BRANCH` other than `main` or `master` shows the same review. `PUBLIC_SHOP_LIVE=1` keeps the review off. The review does not call Stripe or PayID, does not send email, and does not place a supplier order.

`SHOP_CATALOGUE_REFRESH_ENABLED` stays unset. The refresh route is closed unless that name is `1`, and it stays closed on `main`. Scheduled refresh is not enabled.

## Payments

| Name | What it does |
|---|---|
| `STRIPE_SHOP_SECRET_KEY` | Restricted key for hosted Checkout. Test mode until you deliberately switch. Not the AI Boost billing key |
| `STRIPE_SHOP_WEBHOOK_SECRET` | Checks the `Stripe-Signature` header on `POST /api/shop/stripe-webhook`. A bad signature is rejected |
| `SHOP_HARDWARE_CARD_MODE` | `A` (default): hardware and hardware bundles are PayID only. `B`: card allowed after `SHOP_CARD_HOLD_DAYS`. `C`: card allowed, and the checklist still needs a card-release decision |
| `SHOP_CARD_HOLD_DAYS` | Used only in mode `B`. If it is missing, mode `B` stays closed |
| `SHOP_STRIPE_PAYTO_ENABLED` | `1` allows PayTo. Otherwise PayTo is refused |
| `PAYID_VALUE` | PayID shown to the customer at order time |
| `PAYID_DISPLAY_NAME` | Name shown next to the PayID |
| `PAYMENT_BSB` | Optional. Shown only when both this and the account are set |
| `PAYMENT_ACCOUNT` | Optional. Shown only together with the BSB |

There is no card-fee line and no PayID discount in the code.

## People, mail, and the cash gate

| Name | What it does |
|---|---|
| `SHOP_ADMIN_TOKEN` | Bearer token for the back office. Compared in constant time. If it is unset, the admin API returns 503 |
| `SHOP_NOTIFY_EMAIL` | Where quote requests, new orders, and return requests are sent. If unset or not a valid address, mail goes to connect@brisbaneservers.com |
| `PUBLIC_SITE_URL` | Used to build order links and the Stripe success and cancel URLs. Falls back to https://brisbaneservers.com |
| `SUPPLIER_LIMIT_GATE_CENTS` | Integer cents. If unset, the supplier-order checklist stays red |
| `MIN_GROSS_PROFIT_CENTS` | Integer cents. If unset, the floor is 7500 cents |
| `DATABASE_URL` | Existing Postgres connection, already reached through the `HYPERDRIVE` binding. Shop tables are created on the first allowed shop request. Do not point a development machine at the production database |

The worker copies these names onto the request environment in `workers/api/src/runtime-bridge.ts`. They are not written into `wrangler.toml`.
