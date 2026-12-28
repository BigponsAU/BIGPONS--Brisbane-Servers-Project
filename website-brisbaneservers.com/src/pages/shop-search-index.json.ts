export const prerender = true;

import { shopSearchIndex } from '../lib/shop/shop-search-index';

export function GET() {
  return new Response(JSON.stringify(shopSearchIndex()), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}
