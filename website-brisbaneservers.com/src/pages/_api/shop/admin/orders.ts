import type { APIRoute } from 'astro';
import { listAdminOrders } from '../../../../lib/shop/admin-actions';
import { requireShopAdmin } from '../../../../lib/shop/admin-auth';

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
    return json({ success: true, orders: await listAdminOrders() }, 200);
  } catch {
    return json({ success: false, error: 'Orders are not available yet.', code: 'ORDER_STORE_UNAVAILABLE' }, 503);
  }
};
