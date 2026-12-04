import { getRuntimeEnv } from '../../utils/runtime-env';
import { secretMatches } from './link-token';

export function shopAdminToken(): string {
  return getRuntimeEnv('SHOP_ADMIN_TOKEN') || '';
}

export function requireShopAdmin(request: Request): { ok: true } | { ok: false; status: number; code: string; error: string } {
  const expected = shopAdminToken();
  if (!expected) {
    return { ok: false, status: 503, code: 'ADMIN_NOT_CONFIGURED', error: 'The shop back office is not configured.' };
  }
  const header = request.headers.get('authorization') ?? '';
  const presented = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!presented || !secretMatches(presented, expected)) {
    return { ok: false, status: 401, code: 'ADMIN_REQUIRED', error: 'The shop back office token is required.' };
  }
  return { ok: true };
}
