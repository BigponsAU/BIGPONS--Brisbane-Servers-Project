import { cardFeeAud, roundDownToEnding, roundUpToEnding } from './money-round';
import type { PricingRules } from './rules';
import type { ProductCostInput, SinglePriceResult, StreetCheck } from './types';

function bandMarkup(cost: number, rules: PricingRules): number {
  for (const band of rules.singleItems.targetMarkupBands) {
    if (band.costExBelow == null || cost < band.costExBelow) return band.markup;
  }
  return rules.singleItems.targetMarkupBands.at(-1)?.markup ?? 0.06;
}

export function priceSingle(
  product: ProductCostInput,
  rules: PricingRules,
  street?: StreetCheck,
): SinglePriceResult {
  const result: SinglePriceResult = {
    productId: product.productId,
    availability: product.availability,
    saleMode: 'quote_only',
    proposedBuyNowPriceIncGst: null,
    quoteOnlyReason: null,
  };

  if (product.availability !== 'available') {
    result.saleMode = 'unavailable';
    result.quoteOnlyReason = product.availabilityReason;
    return result;
  }

  if (
    rules.singleItems.alwaysQuoteOnlyCategories.includes(product.category) ||
    rules.singleItems.alwaysQuoteOnlyProductIds.includes(product.productId)
  ) {
    result.quoteOnlyReason = 'software_licensing_or_wasabi_quote_only';
    return result;
  }

  if (product.costExGst == null || product.costExGst <= 0) {
    result.quoteOnlyReason = 'no_cost_for_single_item_test';
    return result;
  }

  if (!street) {
    result.quoteOnlyReason = 'no_street_price_check';
    return result;
  }

  const freight =
    street.freightAllowanceExGst ??
    rules.singleItems.freightAllowanceExGstByCategory[product.category] ??
    rules.singleItems.defaultFreightAllowanceExGst;
  const target = roundUpToEnding(
    Math.max(
      product.costExGst + rules.singleItems.minNetAfterCardAndFreightAud,
      product.costExGst * (1 + bandMarkup(product.costExGst, rules)),
    ) * (1 + rules.tax.gstRate),
    rules,
  );
  const cap = roundDownToEnding(
    street.lowestStreetIncGst * (1 + rules.singleItems.maxPremiumOverLowestStreet),
    rules,
  );
  const price = Math.min(target, cap);
  const sellEx = price / (1 + rules.tax.gstRate);
  const net = sellEx - product.costExGst - cardFeeAud(price, rules) - freight;
  const premium = price / street.lowestStreetIncGst - 1;

  if (
    net >= rules.singleItems.minNetAfterCardAndFreightAud &&
    premium <= rules.singleItems.maxPremiumOverLowestStreet + 1e-9
  ) {
    result.saleMode = 'buy_now_eligible_proposed';
    result.proposedBuyNowPriceIncGst = price;
    return result;
  }

  const reasons: string[] = [];
  if (net < rules.singleItems.minNetAfterCardAndFreightAud) {
    reasons.push('net_after_card_and_freight_below_minimum');
  }
  if (premium > rules.singleItems.maxPremiumOverLowestStreet + 1e-9) {
    reasons.push('price_more_than_5pct_above_lowest_street');
  }
  result.quoteOnlyReason = reasons.join('; ');
  return result;
}
