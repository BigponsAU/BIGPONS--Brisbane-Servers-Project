import type { APIRoute } from 'astro';
import { loadCustomerOrder } from '../../../../lib/shop/customer-view';

export function getStaticPaths() {
  return [];
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const GET: APIRoute = async ({ params, request }) => {
  const ref = params.ref ?? '';
  const token = new URL(request.url).searchParams.get('t') ?? '';
  try {
    const loaded = await loadCustomerOrder(ref, token);
    if (!loaded.ok) {
      return json({ success: false, error: loaded.error, code: loaded.code }, loaded.status);
    }
    return json({ success: true, order: loaded.view }, 200);
  } catch {
    return json({ success: false, error: 'Orders are not available yet.', code: 'ORDER_STORE_UNAVAILABLE' }, 503);
  }
};
