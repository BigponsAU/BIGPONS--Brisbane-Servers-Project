# Shop order storage

Shop orders use the API worker's existing Postgres database. There is no new Cloudflare account, database, or binding.

- Connection: `DATABASE_URL` on the worker, already routed through the existing `HYPERDRIVE` binding in `workers/api/wrangler.toml`.
- Code: `src/lib/db/shop-pg.ts` (`SHOP_SCHEMA_SQL`) and `src/lib/shop/order-store.ts`.
- Tables are created with `CREATE TABLE IF NOT EXISTS` on the first shop request that is allowed to run (checkout, PayID order, webhook, or back office). With the default flags off, those routes return before they touch the database.
- Local tests and a machine without `DATABASE_URL` use an in-memory store. A production worker without `DATABASE_URL` refuses to keep orders.
- Supplier cost, the unpaid supplier balance, and bank references live only in `shop_supplier_checks`. Customer responses do not select those columns.

Tables:

| Table | Purpose |
|---|---|
| `shop_orders` | Order header, customer, totals, payment rail, private link hash |
| `shop_order_lines` | Item name, quantity, and GST-inclusive unit amount |
| `shop_order_events` | Append-only audit log |
| `shop_stripe_events` | Webhook event id, so a repeat delivery changes nothing |
| `shop_supplier_checks` | Cleared funds, card release, limit, cost, and pre-order ticks |
| `shop_order_seq` | `BP-ORD-YYYY-NNNN` sequence |
| `shop_returns` | Customer return request and the admin checklist |

`shop_returns` is created by the same `CREATE TABLE IF NOT EXISTS` batch. Do not run a migration by hand for this branch, and do not point this repository at a live database from a development machine.
