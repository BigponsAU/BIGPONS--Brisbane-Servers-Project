# Shop Stripe setup

The shop uses Stripe hosted Checkout only. Card numbers never reach this site. The shop does not use the AI Boost Stripe keys or `src/lib/billing/*`.

Nothing here is turned on until you set the flags below and rebuild the site. The checked-in flags stay off.

## Keys

Create these in the Stripe Dashboard while the account is in test mode. Put the values only in Cloudflare worker secrets. Do not paste them into the repository, a test, or a chat.

1. Stripe Dashboard → Developers → API keys. Create a restricted key that can create Checkout Sessions. Name it for the shop.
2. Developers → Webhooks → Add endpoint.
   - URL: `https://api.brisbaneservers.com/api/shop/stripe-webhook`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`
3. Open the endpoint and copy its signing secret.

Worker secret names (values stay in Cloudflare):

| Name | What it is |
|---|---|
| `STRIPE_SHOP_SECRET_KEY` | Restricted key for Checkout Sessions |
| `STRIPE_SHOP_WEBHOOK_SECRET` | Signing secret for the endpoint above |

Set them with `wrangler secret put` from `website-brisbaneservers.com/workers/api`, then redeploy the API worker. Do not add the values to `wrangler.toml`.

On the Stripe account, set the public business name and the statement descriptor to **BIGPONS**. Leave customer receipt emails off unless the receipt shows the ABN and GST. The tax invoice is issued from Xero, not by this site.

The Checkout Session is one GST-inclusive total. The code does not add a payment-fee line.

## When you are ready to turn checkout on

Set both of these to `1`, then rebuild and redeploy the site as well as the worker:

- `PUBLIC_SHOP_CHECKOUT_ENABLED` on the worker and on the Pages build
- Prices must already be approved in `src/data/shop/prices.ts` (`PRICES_APPROVED` and a date on each figure). This branch does not do that.

Related settings, still optional:

| Name | Default if unset |
|---|---|
| `SHOP_HARDWARE_CARD_MODE` | `A` (hardware is PayID only). `B` allows card and waits out `SHOP_CARD_HOLD_DAYS`. `C` allows card per order and still needs a recorded release. |
| `SHOP_CARD_HOLD_DAYS` | Unset. Mode B will not pass the checklist until you set it. |
| `SHOP_STRIPE_PAYTO_ENABLED` | Off. Set to `1` only after PayTo is enabled on the Stripe account. |
| `SUPPLIER_LIMIT_GATE_CENTS` | Unset. The checklist stays red until you set the unpaid-supplier limit. |
| `MIN_GROSS_PROFIT_CENTS` | `7500` when unset. |
| `PUBLIC_SITE_URL` | Already `https://brisbaneservers.com`. Checkout return links use it. |

PayID names are listed in `docs/shop/database.md` and the PayID section of the checkout notes. They are read at runtime and are not stored in the repo.

## What the success page does

Stripe sends the customer back to `/shop/order/<ref>?t=<token>`. That page does not decide that a payment succeeded. Only a verified webhook moves the order. Until then the page says the payment is being confirmed.

A card payment on hardware stops at `paid_card_held`. It does not mark funds cleared and it does not record a supplier order.
