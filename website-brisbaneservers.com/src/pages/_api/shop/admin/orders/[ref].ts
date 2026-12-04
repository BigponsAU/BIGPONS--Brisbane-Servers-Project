import type { APIRoute } from 'astro';
import { AdminActionError, adminOrderDetail, runAdminAction } from '../../../../../lib/shop/admin-actions';
import { requireShopAdmin } from '../../../../../lib/shop/admin-auth';

export function getStaticPaths() {
  return [];
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function denied(request: Request): Response | null {
  const auth = requireShopAdmin(request);
  if (!auth.ok) return json({ success: false, error: auth.error, code: auth.code }, auth.status);
  return null;
}

export const GET: APIRoute = async ({ params, request }) => {
  const blocked = denied(request);
  if (blocked) return blocked;
  try {
    return json({ success: true, ...(await adminOrderDetail(params.ref ?? '')) }, 200);
  } catch (error) {
    if (error instanceof AdminActionError) {
      return json({ success: false, error: error.message, code: error.code }, error.status);
    }
    return json({ success: false, error: 'Orders are not available yet.', code: 'ORDER_STORE_UNAVAILABLE' }, 503);
  }
};

export const POST: APIRoute = async ({ params, request }) => {
  const blocked = denied(request);
  if (blocked) return blocked;
  try {
    const result = await runAdminAction(params.ref ?? '', await request.json());
    return json({ success: true, ...result }, 200);
  } catch (error) {
    if (error instanceof AdminActionError) {
      return json({ success: false, error: error.message, code: error.code }, error.status);
    }
    return json({ success: false, error: 'Could not update the order.', code: 'ADMIN_ACTION_FAILED' }, 500);
  }
};
