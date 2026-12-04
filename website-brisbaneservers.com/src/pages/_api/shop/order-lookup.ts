import type { APIRoute } from 'astro';
import { authRateLimitResponse } from '../../../lib/auth-rate-limit';
import { loadCustomerOrderByEmail } from '../../../lib/shop/customer-view';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const limited = authRateLimitResponse(request, 'shop-order-lookup', 8, 15 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const ref = typeof body.ref === 'string' ? body.ref : '';
    const email = typeof body.email === 'string' ? body.email : '';
    const loaded = await loadCustomerOrderByEmail(ref, email);
    if (!loaded.ok) return json({ success: false, error: loaded.error, code: loaded.code }, loaded.status);
    return json({ success: true, order: loaded.view }, 200);
  } catch {
    return json({ success: false, error: 'Orders are not available yet.', code: 'ORDER_STORE_UNAVAILABLE' }, 503);
  }
};
