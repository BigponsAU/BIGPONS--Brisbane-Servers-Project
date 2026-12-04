import { PAYMENT_RAILS, type PaymentRail } from './order-types';
import type { PricedOrder } from './pricing';
import { hardwareCardMode, paytoEnabled } from './shop-env';

export type RailResult =
  | { ok: true; rail: PaymentRail }
  | { ok: false; code: string; error: string };

/** Hardware is PayID only unless SHOP_HARDWARE_CARD_MODE is B or C. There is no pay-later rail. */
export function railAllowed(priced: PricedOrder, requested: string): RailResult {
  if (!(PAYMENT_RAILS as readonly string[]).includes(requested)) {
    return { ok: false, code: 'BAD_RAIL', error: 'Choose PayID or card.' };
  }
  const rail = requested as PaymentRail;
  if (priced.individualHardware) {
    return { ok: false, code: 'HARDWARE_QUOTE_ONLY', error: 'Individual hardware is quoted. Request a quote.' };
  }
  if (priced.hardware && rail !== 'payid' && hardwareCardMode() === 'A') {
    return { ok: false, code: 'HARDWARE_PAYID_ONLY', error: 'Hardware is paid by PayID.' };
  }
  if (rail === 'stripe_payto' && !paytoEnabled()) {
    return { ok: false, code: 'PAYTO_DISABLED', error: 'PayTo is not turned on.' };
  }
  return { ok: true, rail };
}
