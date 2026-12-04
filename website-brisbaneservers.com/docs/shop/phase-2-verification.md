# Phase 2 verification

Checked on branch `cursor/shop-phase-2-3`. This note does not turn anything on. `PRICES_APPROVED`, `CHECKOUT_ENABLED`, and `ORDER_TRACKING_ENABLED` stay false.

## What the tests cover

| Check | Where |
|---|---|
| Client price is ignored | `tests/shop-pricing.test.ts`, `tests/shop-stripe.test.ts` |
| Bad webhook signature is rejected | `tests/shop-stripe.test.ts` |
| The same webhook event twice does not change state again | `tests/shop-stripe.test.ts` |
| Expired session and failed payment stay unpaid | `tests/shop-stripe.test.ts` |
| Refund and dispute never mark funds cleared | `tests/shop-stripe.test.ts` |
| Hardware card payment stops at `paid_card_held` | `tests/shop-stripe.test.ts`, `tests/shop-states.test.ts` |
| PayID needs an admin date and bank reference | `tests/shop-cash-gate.test.ts` |
| Limit, gross-profit floor, cost re-check, stale availability, pre-order allocation and balance | `tests/shop-cash-gate.test.ts` |
| No code path places a supplier order | `tests/shop-states.test.ts`, `tests/shop-phase2-rules.test.ts` |
| Back office token required; export columns; cost omitted unless requested | `tests/shop-admin.test.ts` |
| Guessed order link fails; customer JSON has no cost or supplier fields | `tests/shop-customer-view.test.ts` |
| No account, portal, billing, or auth file in the diff | `tests/shop-phase2-rules.test.ts` |

`workers/api/src/standalone-dispatch.ts` did not need an edit. It already loads `standalone-api/route-manifest.ts`, which is where the shop routes are registered.

## What was not verified here

- A real Stripe test-mode or live payment, refund, or dispute. The webhook tests use signed fixtures, not Stripe's network.
- Lighthouse and axe on the checkout and order pages. With the flags off, those pages only render the closed sentence.
- Screenshot comparison of the existing marketing pages. The shop page sources from Phase 1 were not edited in Phase 2.

## Manual script for Matthew

Do this only after prices are approved in `src/data/shop/prices.ts` and the worker secrets from `docs/shop/stripe-setup.md` are set. Keep Stripe in test mode.

1. Set `PUBLIC_SHOP_CHECKOUT_ENABLED=1` on the worker and on the Pages build, then rebuild the site.
2. Software or licence bundle, card: open checkout, review the total, continue to Stripe's page, pay with a test card. The return page should say the payment is being confirmed until the webhook arrives, then "Payment received". The order must not reach `supplier_order_placed` by itself.
3. Hardware bundle, PayID: the order page shows the PayID, the amount, and the order reference. In the back office (`PUBLIC_SHOP_ADMIN_ENABLED=1` and `SHOP_ADMIN_TOKEN`), record funds cleared with a date and a bank reference. Try the supplier-order control before the other ticks; it must stay refused. After the balance, cost, re-check, and availability ticks, record that you placed the order yourself in the supplier portal.
4. In the Stripe dashboard, refund the test card payment. The webhook should move the order to `refunded`.

## Shared files touched

- `standalone-api/route-manifest.ts` (shop routes only)
- `workers/api/src/env.ts` and `workers/api/src/runtime-bridge.ts` (shop env names copied onto `process.env`)
- `public/_headers` and `public/_redirects` (no-store and the order/back-office shells)

No file under account, portal, billing, or auth was edited.
