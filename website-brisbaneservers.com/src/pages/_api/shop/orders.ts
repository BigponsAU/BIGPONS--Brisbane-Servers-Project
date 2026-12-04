import type { APIRoute } from 'astro';
import { authRateLimitResponse } from '../../../lib/auth-rate-limit';
import { createShopOrder } from '../../../lib/shop/create-order';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const limited = authRateLimitResponse(request, 'shop-order', 8, 15 * 60 * 1000);
  if (limited) return limited;

  try {
    const body = await request.json();
    const created = await createShopOrder(body);
    if (!created.ok) {
      return json({ success: false, error: created.error, code: created.code }, created.status);
    }
    if (created.spam) {
      return json({ success: true, message: 'Thanks. No payment has been taken.' }, 200);
    }
    return json(
      {
        success: true,
        ref: created.ref,
        token: created.token,
        totalIncGstCents: created.totalIncGstCents,
        gstCents: created.gstCents,
        amountDueCents: created.amountDueCents,
        depositCents: created.depositCents,
        paymentRail: created.paymentRail,
        preOrder: created.preOrder,
        hardware: created.hardware,
      },
      200,
    );
  } catch {
    return json({ success: false, error: 'Could not create the order.', code: 'ORDER_FAILED' }, 500);
  }
};
