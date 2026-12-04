import { QUOTE_ENABLED } from '../../data/shop/shop-config';
import { getRuntimeEnv } from '../../utils/runtime-env';

/** Quote form and API stay off unless the preview build sets this to 1. */
export function isShopQuoteEnabled(): boolean {
  if (QUOTE_ENABLED) return true;
  return getRuntimeEnv('PUBLIC_SHOP_QUOTE_ENABLED') === '1';
}

/** Review notes such as TBD (Matthew) render only for a review build. */
export function showShopReviewMarkers(): boolean {
  return getRuntimeEnv('PUBLIC_SHOP_SHOW_REVIEW_MARKERS') === '1';
}
