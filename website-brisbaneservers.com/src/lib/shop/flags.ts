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

const PRODUCTION_BRANCHES = new Set(['main', 'master']);

/**
 * Basket and card review for a Pages preview. Does not turn on checkout,
 * Stripe, PayID, email, or a supplier order. Off for the production branch,
 * and off when the live shop flag is set.
 */
export function isShopBuyPreview(): boolean {
  if (getRuntimeEnv('PUBLIC_SHOP_BUY_PREVIEW') === '0') return false;
  if (getRuntimeEnv('PUBLIC_SHOP_LIVE') === '1') return false;
  const branch = (getRuntimeEnv('CF_PAGES_BRANCH') || '').toLowerCase();
  if (PRODUCTION_BRANCHES.has(branch)) return false;
  if (getRuntimeEnv('PUBLIC_SHOP_BUY_PREVIEW') === '1') return true;
  return getRuntimeEnv('CF_PAGES') === '1' && branch.length > 0;
}

/** Review notes such as TBD (Matthew) render only for a review build. */
export function showShopReviewMarkers(): boolean {
  return getRuntimeEnv('PUBLIC_SHOP_SHOW_REVIEW_MARKERS') === '1';
}
