# Go-live checklist

Do these before a real customer can pay. The default build does not take payment.

## Prices and catalogue

- [ ] Matthew approves real prices and sets `PRICES_APPROVED` himself. Placeholder rows cannot be ordered
- [ ] The supplier has allowed the public listing of each real item
- [ ] Each pre-order bundle has a deposit of 25 percent (the code accepts 20 to 30)
- [ ] Freight that is not included is quoted, not given a made-up figure
- [ ] Wrong prices are fixed before an order. If two prices show, honour the lower one or stop offering the item

## Flags and secrets

- [ ] `PUBLIC_SHOP_QUOTE_ENABLED=1` on Pages and the worker, then rebuild Pages
- [ ] `PUBLIC_SHOP_CHECKOUT_ENABLED=1` on both, when you are ready to take payment
- [ ] `PUBLIC_SHOP_ORDER_TRACKING_ENABLED=1` on both, when `/orders` should open
- [ ] `PUBLIC_SHOP_ADMIN_ENABLED=1` on both, and `SHOP_ADMIN_TOKEN` set on the worker
- [ ] `SHOP_NOTIFY_EMAIL` set if it should not be connect@brisbaneservers.com
- [ ] Stripe test key and webhook secret set. Webhook points at `https://api.brisbaneservers.com/api/shop/stripe-webhook`. Signature check proven with a test event
- [ ] `PAYID_VALUE` and `PAYID_DISPLAY_NAME` set. BSB and account only if you want them shown
- [ ] `SUPPLIER_LIMIT_GATE_CENTS` set. Without it the supplier-order checklist stays red
- [ ] `SHOP_HARDWARE_CARD_MODE` left at `A` unless you deliberately choose `B` or `C`. Mode `B` also needs `SHOP_CARD_HOLD_DAYS`
- [ ] Production `DATABASE_URL` is the existing database. Do not run the shop against it from a laptop

## Policy and the business

- [ ] Policy pages match the 4 December 2026 text. Phone 0490 478 864. No "working draft" section
- [ ] `PUBLIC_SHOP_LIVE=1` passes the build. Every policy block is `tbd: false`
- [ ] "BIGPONS" and "Brisbane Servers" are registered business names, or you trade only under Matthew's own name
- [ ] Tax invoices are raised by hand in Xero. Each invoice includes the consumer guarantees sentence, the ABN, the date, the goods, and the price
- [ ] No page claims the goods are insured
- [ ] Quote emails stay about that quote. No mailing list and no extra offers

## A trial before real money

- [ ] One test-mode card payment of a software item. The webhook, not the success page, marks it paid
- [ ] One PayID order that you match by hand with a date and a bank reference
- [ ] One refund you record after doing it in Stripe or the bank
- [ ] Confirm a customer cannot open another customer's order with the wrong email
- [ ] Confirm the back office will not record a supplier order while any cash-gate line is red

## Still outside the website

- [ ] A lawyer can still review the goods terms, liability for business customers, and the privacy position later. Publishing on 4 December 2026 did not include that review
- [ ] Public liability, product liability, and professional indemnity, if you want them. Do not mention them on the site until they exist
- [ ] Carrier terms, so the "we are responsible until delivery" promise matches how the courier and the supplier actually pass risk
