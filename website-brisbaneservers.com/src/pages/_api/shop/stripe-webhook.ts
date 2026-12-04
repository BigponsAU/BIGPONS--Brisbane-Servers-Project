import type { APIRoute } from 'astro';
import { handleStripeWebhook } from '../../../lib/shop/stripe-shop';

export const POST: APIRoute = async ({ request }) => {
  const rawBody = await request.text();
  const signature = request.headers.get('stripe-signature');
  try {
    const result = await handleStripeWebhook(rawBody, signature);
    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ received: false, code: 'WEBHOOK_FAILED' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
