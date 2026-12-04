import type { APIRoute } from 'astro';
import { authRateLimitResponse } from '../../../lib/auth-rate-limit';
import { startCardCheckout } from '../../../lib/shop/stripe-shop';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const limited = authRateLimitResponse(request, 'shop-checkout', 8, 15 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const ref = typeof body.ref === 'string' ? body.ref.trim() : '';
    const token = typeof body.token === 'string' ? body.token : '';
    const started = await startCardCheckout(ref, token);
    if (!started.ok) {
      return json({ success: false, error: started.error, code: started.code }, started.status);
    }
    return json({ success: true, url: started.url }, 200);
  } catch {
    return json({ success: false, error: 'Card checkout could not be started.', code: 'STRIPE_CHECKOUT_FAILED' }, 500);
  }
};
