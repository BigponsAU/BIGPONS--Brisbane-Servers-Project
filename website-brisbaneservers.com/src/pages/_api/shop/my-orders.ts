import type { APIRoute } from 'astro';
import { requireAuth } from '../../../utils/auth';
import { listAccountOrdersForEmail } from '../../../lib/shop/account-orders';
import { findUserById, isUserEmailVerified } from '../../../lib/db/users';
import { hasWorkspaceAccess } from '../../../lib/workspace-access';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/**
 * Signed-in customer orders. Uses the existing session check.
 * Does not change login, passwords, or billing.
 * GET /api/shop/my-orders
 */
export const GET: APIRoute = async ({ request }) => {
  const authResult = await requireAuth(request);
  if ('error' in authResult) {
    return json({ success: false, error: authResult.error, code: authResult.code }, 401);
  }

  const stored = await findUserById(authResult.user.id).catch(() => null);
  const email = (stored?.email || authResult.user.email || '').trim().toLowerCase();
  const account = {
    email,
    emailVerified: stored ? isUserEmailVerified(stored) : Boolean(authResult.user.emailVerified),
    role: authResult.user.role,
    workspaceEnabled: hasWorkspaceAccess({
      role: authResult.user.role,
      workspaceEnabled: stored?.workspaceEnabled ?? authResult.user.workspaceEnabled,
    }),
  };

  try {
    const orders = await listAccountOrdersForEmail(email);
    return json({ success: true, account, orders }, 200);
  } catch {
    return json(
      {
        success: true,
        account,
        orders: [],
        ordersUnavailable: true,
      },
      200,
    );
  }
};
