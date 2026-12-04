import type { APIRoute } from 'astro';
import { ordersForExport } from '../../../../lib/shop/admin-actions';
import { requireShopAdmin } from '../../../../lib/shop/admin-auth';
import { buildShopExport } from '../../../../lib/shop/export-csv';
import { getOrderStore } from '../../../../lib/shop/order-store';
import { emptyChecks, type OrderLine, type SupplierChecks } from '../../../../lib/shop/order-types';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const GET: APIRoute = async ({ request }) => {
  const auth = requireShopAdmin(request);
  if (!auth.ok) return json({ success: false, error: auth.error, code: auth.code }, auth.status);
  try {
    const url = new URL(request.url);
    const orders = await ordersForExport(url.searchParams.get('from'), url.searchParams.get('to'));
    const includeCost = url.searchParams.get('includeCost') === '1';
    const store = getOrderStore();
    const lines = new Map<string, OrderLine[]>();
    const checks = new Map<string, SupplierChecks>();
    for (const order of orders) {
      lines.set(order.id, await store.listLines(order.id));
      checks.set(order.id, await store.getChecks(order.id));
    }
    const body = buildShopExport(
      orders,
      (orderId) => lines.get(orderId) ?? [],
      (orderId) => checks.get(orderId) ?? emptyChecks(orderId),
      includeCost,
    );
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Disposition': 'attachment; filename="shop-orders.csv"',
      },
    });
  } catch {
    return json({ success: false, error: 'Could not export orders.', code: 'EXPORT_FAILED' }, 500);
  }
};
