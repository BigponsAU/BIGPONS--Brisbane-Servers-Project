import type { APIRoute } from 'astro';
import { getRuntimeEnv } from '../../../utils/runtime-env';
import { refreshFromFeed } from '../../../lib/shop/engine/refresh';
import { products } from '../../../data/shop/products';
import { bundles } from '../../../data/shop/bundles';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function refreshEnabled(): boolean {
  if (getRuntimeEnv('SHOP_CATALOGUE_REFRESH_ENABLED') !== '1') return false;
  const branch = (getRuntimeEnv('CF_PAGES_BRANCH') || '').toLowerCase();
  if (branch === 'main' || branch === 'master') return false;
  if (getRuntimeEnv('PUBLIC_SHOP_LIVE') === '1') return false;
  return true;
}

/** Preview-only feed refresh. Off unless SHOP_CATALOGUE_REFRESH_ENABLED=1, and never on production. */
export const POST: APIRoute = async ({ request }) => {
  if (!refreshEnabled()) {
    return json({ success: false, error: 'Catalogue refresh is closed.', code: 'REFRESH_DISABLED' }, 403);
  }
  try {
    const body = (await request.json()) as { feedCsv?: string };
    if (!body.feedCsv || typeof body.feedCsv !== 'string') {
      return json({ success: false, error: 'Send a feedCsv string.', code: 'FEED_REQUIRED' }, 400);
    }
    if (body.feedCsv.length > 400_000) {
      return json(
        {
          success: false,
          error: 'Send the feed in chunks of 250 rows. This request is too large for one Worker invocation.',
          code: 'FEED_TOO_LARGE',
        },
        413,
      );
    }
    const result = refreshFromFeed({
      feedCsv: body.feedCsv,
      products: products.map((product) => ({ id: product.id, category: product.category, mpn: product.mpn })),
      bundles: bundles.map((bundle) => ({ id: bundle.id, name: bundle.name })),
    });
    return json({ success: true, result }, 200);
  } catch {
    return json({ success: false, error: 'Could not refresh the catalogue.', code: 'REFRESH_FAILED' }, 500);
  }
};
