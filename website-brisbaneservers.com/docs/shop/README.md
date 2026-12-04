# Shop docs

Staff notes for the BIGPONS shop on brisbaneservers.com. The seller is Matthew Pons O'Donnell trading as BIGPONS, ABN 93 297 393 962. The phone on the policy pages is 0490 478 864. The shop email is connect@brisbaneservers.com.

These pages are the public shop, not the account workspace behind the login.

| Doc | What it is for |
|---|---|
| [architecture.md](architecture.md) | How the shop is built: pages, API routes, data, flags, order states, and the cash gate |
| [operations.md](operations.md) | What a person does: quotes, PayID, supplier orders, dispatch, returns, refunds |
| [configuration.md](configuration.md) | Every flag and environment name, and what it does. No secret values |
| [policies-decisions.md](policies-decisions.md) | Defaults Matthew approved on 4 December 2026 |
| [go-live-checklist.md](go-live-checklist.md) | What has to be true before the shop takes real orders |
| [database.md](database.md) | Where orders are stored |
| [stripe-setup.md](stripe-setup.md) | Test-mode Stripe Checkout and the webhook |
| [phase-2-verification.md](phase-2-verification.md) | What the automated checks cover, and what was not run against live Stripe |

The public policy pages are Delivery, Returns and warranty, Pre-orders, Payments, and Goods terms. With the default flags off, checkout, order tracking, and the back office stay closed. The catalogue stays quote-only until prices are approved.
