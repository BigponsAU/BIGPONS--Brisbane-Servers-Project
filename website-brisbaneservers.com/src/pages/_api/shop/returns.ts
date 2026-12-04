import type { APIRoute } from 'astro';
import { authRateLimitResponse } from '../../../lib/auth-rate-limit';
import { submitShopReturn } from '../../../lib/shop/returns';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const limited = authRateLimitResponse(request, 'shop-returns', 5, 15 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = await request.json();
    const result = await submitShopReturn(body);
    if (!result.ok) return json({ success: false, error: result.error, code: result.code }, result.status);
    return json({
      success: true,
      state: result.state,
      message: 'We have your request. We will repair, replace or refund as the law requires.',
    }, 200);
  } catch {
    return json({ success: false, error: 'Orders are not available yet.', code: 'ORDER_STORE_UNAVAILABLE' }, 503);
  }
};
