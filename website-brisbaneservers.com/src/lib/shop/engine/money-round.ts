import type { PricingRules } from './rules';

/** Smallest price >= value that ends in the configured digit. */
export function roundUpToEnding(value: number, rules: PricingRules): number {
  const step = rules.rounding.step;
  const end = rules.rounding.endingDigit;
  const k = Math.ceil((value - end) / step - 1e-9);
  return Math.round(k * step + end);
}

/** Largest price <= value that ends in the configured digit. */
export function roundDownToEnding(value: number, rules: PricingRules): number {
  const step = rules.rounding.step;
  const end = rules.rounding.endingDigit;
  const k = Math.floor((value - end) / step + 1e-9);
  return Math.round(k * step + end);
}

export function cardFeeAud(priceIncGst: number, rules: PricingRules): number {
  return rules.paymentFees.cardPercentOfIncGst * priceIncGst + rules.paymentFees.cardFixedAud;
}

/**
 * Solve for the smallest GST-inclusive price whose remainder after the card fee
 * is at least the target receipt. The fee is a percentage of the final price,
 * so this is inverted rather than added as a flat amount.
 *
 *   price - (percent * price + fixed) >= target
 *   price >= (target + fixed) / (1 - percent)
 */
export function priceCoveringCardFee(targetReceiptIncGst: number, rules: PricingRules): number {
  const percent = rules.paymentFees.cardPercentOfIncGst;
  const fixed = rules.paymentFees.cardFixedAud;
  if (percent >= 1) {
    throw new Error('Card fee percent must be below 1');
  }
  return (targetReceiptIncGst + fixed) / (1 - percent);
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
