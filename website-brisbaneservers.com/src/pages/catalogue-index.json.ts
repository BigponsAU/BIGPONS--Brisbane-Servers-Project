export const prerender = true;

import { publicCatalogueIndex } from '../lib/shop/catalogue-index';

export function GET() {
  return new Response(JSON.stringify(publicCatalogueIndex()), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}
