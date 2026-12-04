import type { APIRoute } from 'astro';
import { authRateLimitResponse } from '../../../lib/auth-rate-limit';
import { previewShopPrice } from '../../../lib/shop/create-order';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const limited = authRateLimitResponse(request, 'shop-price', 20, 15 * 60 * 1000);
  if (limited) return limited;
  try {
    const preview = await previewShopPrice(await request.json());
    if (!preview.ok) {
      return json({ success: false, error: preview.error, code: preview.code }, preview.status);
    }
    return json({ success: true, ...preview }, 200);
  } catch {
    return json({ success: false, error: 'Could not price that order.', code: 'PRICE_FAILED' }, 500);
  }
};
