import { CHECKOUT_ENABLED, ORDER_TRACKING_ENABLED, QUOTE_ENABLED } from '../../data/shop/shop-config';
import { getRuntimeEnv } from '../../utils/runtime-env';

/** Quote form and API stay off unless the preview build sets this to 1. */
export function isShopQuoteEnabled(): boolean {
  if (QUOTE_ENABLED) return true;
  return getRuntimeEnv('PUBLIC_SHOP_QUOTE_ENABLED') === '1';
}

/** Card and PayID checkout stay off unless the preview build sets this to 1. */
export function isShopCheckoutEnabled(): boolean {
  if (CHECKOUT_ENABLED) return true;
  return getRuntimeEnv('PUBLIC_SHOP_CHECKOUT_ENABLED') === '1';
}

/** Order tracking stays off unless the preview build sets this to 1. */
export function isShopOrderTrackingEnabled(): boolean {
  if (ORDER_TRACKING_ENABLED) return true;
  return getRuntimeEnv('PUBLIC_SHOP_ORDER_TRACKING_ENABLED') === '1';
}

/** Back office pages stay off unless a review build sets this to 1. The API still requires its own token. */
export function isShopAdminEnabled(): boolean {
  return getRuntimeEnv('PUBLIC_SHOP_ADMIN_ENABLED') === '1';
}

/** Review notes such as TBD (Matthew) render only for a review build. */
export function showShopReviewMarkers(): boolean {
  return getRuntimeEnv('PUBLIC_SHOP_SHOW_REVIEW_MARKERS') === '1';
}
