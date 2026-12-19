import { cardFeeAud, priceCoveringCardFee, roundMoney, roundUpToEnding } from './money-round';
import type { PricingRules } from './rules';
import type { BundlePriceResult, LastPriceState, ProductCostInput } from './types';

export interface BundleProfit {
  sellExGst: number;
  grossProfit: number;
  cardFee: number;
  netAfterCard: number;
}

export function bundleProfit(
  priceIncGst: number,
  hardwareCostExGst: number,
  labourExGst: number,
  freightExGst: number,
  rules: PricingRules,
): BundleProfit {
  const sellExGst = priceIncGst / (1 + rules.tax.gstRate);
  const labour = rules.bundles.deductInternalLabourInGrossProfit ? labourExGst : 0;
  const grossProfit = sellExGst - hardwareCostExGst - labour;
  const cardFee = cardFeeAud(priceIncGst, rules);
  const netAfterCard = grossProfit - cardFee - freightExGst - rules.bundles.adAllowanceExGst;
  return { sellExGst, grossProfit, cardFee, netAfterCard };
}

function previousPrice(prev: LastPriceState | null, bundleId: string): number | null {
  const row = prev?.bundles[bundleId];
  if (!row) return null;
  return row.proposedPriceIncGst ?? row.lastPricedIncGst ?? null;
}

export function priceBundle(
  bundleId: string,
  products: Record<string, ProductCostInput>,
  rules: PricingRules,
  prev: LastPriceState | null = null,
): BundlePriceResult {
  const definition = rules.bundles.definitions[bundleId];
  const result: BundlePriceResult = {
    bundleId,
    availability: 'available',
    unavailableReasons: [],
    formulaPriceIncGst: null,
    priceBeforeCardFeeIncGst: null,
    proposedPriceIncGst: null,
    pricingAction: 'not_priced_unavailable',
    reviewRequired: false,
    flags: [],
  };
  if (!definition) {
    result.availability = 'unavailable';
    result.unavailableReasons.push('unknown_bundle');
    return result;
  }

  let hardwareCost = 0;
  for (const component of definition.components) {
    const product = products[component.productId];
    if (!product) {
      result.availability = 'unavailable';
      result.unavailableReasons.push(`${component.productId}: unknown product`);
      continue;
    }
    if (product.availability !== 'available') {
      result.availability = 'unavailable';
      result.unavailableReasons.push(`${component.productId}: ${product.availabilityReason ?? 'unavailable'}`);
    } else if (
      product.stockAvailable != null &&
      product.stockAvailable !== rules.stock.unlimitedStockValue &&
      product.stockAvailable < component.qty
    ) {
      result.availability = 'unavailable';
      result.unavailableReasons.push(`${component.productId}: stock below bundle quantity`);
    }
    if (product.costExGst != null) {
      hardwareCost += product.costExGst * component.qty;
    }
  }

  const lastPrice = previousPrice(prev, bundleId);
  if (result.availability !== 'available') {
    result.proposedPriceIncGst = null;
    result.priceBeforeCardFeeIncGst = lastPrice;
    return result;
  }

  const serviceFee = definition.services.reduce((sum, service) => sum + service.feeExGst, 0);
  const labour = definition.services.reduce(
    (sum, service) => sum + service.labourHours * rules.bundles.labourRatePerHourExGst,
    0,
  );
  const freight =
    rules.bundles.freightAllowanceExGstByBundle[bundleId] ?? rules.bundles.defaultFreightAllowanceExGst;

  const formula = roundUpToEnding(
    (hardwareCost * (1 + rules.bundles.hardwareMarkup) + serviceFee) * (1 + rules.tax.gstRate),
    rules,
  );
  const needEx =
    hardwareCost +
    (rules.bundles.deductInternalLabourInGrossProfit ? labour : 0) +
    rules.bundles.minGrossProfitAud;
  let price = Math.max(formula, roundUpToEnding(needEx * (1 + rules.tax.gstRate), rules));

  let guard = 0;
  while (
    bundleProfit(price, hardwareCost, labour, freight, rules).netAfterCard < rules.bundles.minNetProfitAud &&
    guard < 10000
  ) {
    price = roundUpToEnding(price + 0.01, rules);
    guard += 1;
  }

  const beforeCardFee = price;
  if (rules.bundles.includeCardFeeInPrice) {
    price = roundUpToEnding(priceCoveringCardFee(beforeCardFee, rules), rules);
    guard = 0;
    while (
      (bundleProfit(price, hardwareCost, labour, freight, rules).grossProfit < rules.bundles.minGrossProfitAud ||
        bundleProfit(price, hardwareCost, labour, freight, rules).netAfterCard < rules.bundles.minNetProfitAud) &&
      guard < 10000
    ) {
      price = roundUpToEnding(price + 0.01, rules);
      guard += 1;
    }
  }

  let action = price > formula ? 'raised_to_restore_profit_floor' : 'formula_price';
  if (rules.bundles.includeCardFeeInPrice && beforeCardFee !== price) {
    action = action === 'formula_price' ? 'included_card_fee' : `${action}_and_included_card_fee`;
  }

  if (
    lastPrice != null &&
    rules.bundles.holdLastPublishedPrice &&
    lastPrice > price &&
    !rules.bundles.allowAutomaticPriceDecrease
  ) {
    price = lastPrice;
    action = 'held_previous_price_cost_fell';
  }

  if (lastPrice) {
    const pct = (100 * (price - lastPrice)) / lastPrice;
    if (Math.abs(pct) >= rules.reviewFlags.priceChangePercent) {
      result.flags.push(`price_change_${pct >= 0 ? '+' : ''}${pct.toFixed(1)}pct_review`);
    }
  }
  if (action.includes('raised_to_restore_profit_floor')) {
    result.flags.push('price_raised_to_restore_profit_floor_review');
  }

  const profit = bundleProfit(price, hardwareCost, labour, freight, rules);
  result.formulaPriceIncGst = formula;
  result.priceBeforeCardFeeIncGst = beforeCardFee;
  result.proposedPriceIncGst = price;
  result.pricingAction = action;
  result.reviewRequired = result.flags.length > 0;
  result.flags.push(
    profit.grossProfit + 1e-9 >= rules.bundles.minGrossProfitAud ? 'gross_floor_ok' : 'gross_floor_miss',
  );
  result.flags.push(profit.netAfterCard + 1e-9 >= rules.bundles.minNetProfitAud ? 'net_floor_ok' : 'net_floor_miss');
  void roundMoney;
  return result;
}

/** Apply card-fee inclusion to an already proposed bundle price. Used when costs are not on the preview. */
export function includeCardFeeInPublishedPrice(priceBeforeCardFeeIncGst: number, rules: PricingRules): number {
  return roundUpToEnding(priceCoveringCardFee(priceBeforeCardFeeIncGst, rules), rules);
}
