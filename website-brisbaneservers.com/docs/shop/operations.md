# Shop operations

These are the jobs a person does. The site does not do them by itself.

The shop email is connect@brisbaneservers.com unless `SHOP_NOTIFY_EMAIL` is set. The phone on the policy pages is 0490 478 864.

## Quotes

1. A visitor sends the quote form. No payment is taken.
2. You receive an email with the name, email, suburb, postcode, items, and notes. It does not include a supplier cost or a stock code.
3. The customer receives an acknowledgement. It says we reply within 2 business days with one total price including GST and delivery. It does not add them to a mailing list.
4. Reply within 2 business days. Aim for the same day or the next business day. A business day is Monday to Friday, except Queensland public holidays.
5. Check the supplier price and whether the goods can be supplied before you send the quote. The quote is valid for 7 days.
6. The quote shows one total, including GST and delivery. Optional setup lines are not pre-ticked. Say how to pay: PayID for hardware, Stripe for software and licences.
7. For a pre-order, show the estimated dispatch date, a 25 percent deposit, and the balance. Do not take the deposit unless the supplier has given a date and you have no reason to think you cannot supply by then.

If the quote form is still off, the page tells people to email connect@brisbaneservers.com and name the item. The same 2 business day reply applies.

## Matching a PayID payment

1. The order page shows the PayID, the amount, and the order reference. Those values come from the worker environment, not from the website source.
2. The customer should pay the exact amount and put the order reference on the payment.
3. Check the bank on every business day.
4. In the back office, record the date the funds cleared and the bank reference. That is a manual match. The site does not read the bank feed.
5. Only then can the order move to funds cleared. A card payment also needs the card-release note first.

Do not change payment details by email. If a customer asks, tell them to use the details on the quote, the order page, or an invoice from connect@brisbaneservers.com, and to check that the name their bank shows matches the name on the quote.

## Ordering from the supplier

Do this yourself, in the supplier portal, after the cash-gate checklist is entirely green. The website will not place the order.

1. Open the order in the back office.
2. Confirm today's availability, the re-checked cost, the supplier balance against the limit, and, for a pre-order, the allocation and the cleared balance.
3. When the supplier-order button is available, place the order in the supplier portal.
4. Come back and record the supplier's reference and the estimate. That stores the fact. It does not send anything to the supplier.
5. Email the customer that the order has been placed with the supplier. That email is the point after which a change-of-mind cancellation is no longer a full refund.

Supplier cost is visible in the back office and on the cost column of the CSV export. It is never on the customer page and never in a customer email.

## Dispatch and delivery

1. When you have a carrier and a tracking number, save them. The customer gets a plain email.
2. Mark dispatched when the goods have left. The customer gets another email, with the carrier, the tracking number, and the estimate.
3. If the date moves, save a delay note and the new estimate. The customer email uses the word "estimate".
4. Mark delivered when the goods have arrived.
5. In-stock goods to a Brisbane metro street address are usually 2 to 5 business days after the payment has cleared. Other places are whatever the quote said. We do not deliver to PO boxes.
6. We remain responsible for the goods until they reach the address on the quote.

## Returns

Customers can report a problem from the order page or from `/orders`. Reasons are: faulty or damaged on arrival, wrong item, not received, or other. There is no change-of-mind option on the form. Photos are not uploaded. Ask them to reply to the email and attach photos.

1. You get an email at the shop notify address with the reference and the description.
2. Reply within 2 business days.
3. For a major failure the customer chooses a refund or a replacement. For a minor failure, repair, replace, or refund within a reasonable time. Deal with BIGPONS, not the manufacturer.
4. In the back office, record the supplier RMA number, that the return shipped, that the credit or replacement arrived, and that the customer remedy is done. Each save is written to the audit log.
5. Mark the return resolved only when all four of those are done.
6. Refunds go back the way the customer paid, within 10 business days of agreeing them. PayID refunds go to the account that paid. Card refunds go to the same card. The site does not send the Stripe refund. You do that in Stripe, then record it.

Change of mind: full refund if they cancel before you place the supplier order. After that, no refund just because they changed their mind. Faulty goods are separate and are always covered.

A complaint email with "Complaint" in the subject gets an outcome within 10 business days.

## What the customer can see

Order reference, items, the one total, GST included in that total, the public status labels, tracking, an estimate, and a delay note in plain words. They cannot see supplier names, supplier cost, account numbers, or internal notes.
