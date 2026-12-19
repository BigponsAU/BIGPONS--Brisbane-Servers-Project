import rulesJson from '../../../data/shop/pricing-rules.json';

export interface TargetMarkupBand {
  costExBelow: number | null;
  markup: number;
}

export interface BundleComponentDef {
  productId: string;
  qty: number;
}

export interface BundleServiceDef {
  serviceId: string;
  feeExGst: number;
  labourHours: number;
}

export interface BundleDefinition {
  components: BundleComponentDef[];
  services: BundleServiceDef[];
}

export interface PricingRules {
  rulesStatus: string;
  tax: { gstRate: number };
  paymentFees: { cardPercentOfIncGst: number; cardFixedAud: number };
  rounding: { endingDigit: number; step: number };
  supplierStatus: { sellableStatuses: string[]; reviewStatuses: string[] };
  stock: { unlimitedStockValue: number; lowStockWarningUnits: number };
  bundles: {
    hardwareMarkup: number;
    minGrossProfitAud: number;
    minNetProfitAud: number;
    deductInternalLabourInGrossProfit: boolean;
    labourRatePerHourExGst: number;
    adAllowanceExGst: number;
    holdLastPublishedPrice: boolean;
    allowAutomaticPriceDecrease: boolean;
    includeCardFeeInPrice: boolean;
    freightAllowanceExGstByBundle: Record<string, number>;
    defaultFreightAllowanceExGst: number;
    definitions: Record<string, BundleDefinition>;
  };
  singleItems: {
    minNetAfterCardAndFreightAud: number;
    maxPremiumOverLowestStreet: number;
    defaultFreightAllowanceExGst: number;
    freightAllowanceExGstByCategory: Record<string, number>;
    targetMarkupBands: TargetMarkupBand[];
    alwaysQuoteOnlyCategories: string[];
    alwaysQuoteOnlyProductIds: string[];
  };
  reviewFlags: { priceChangePercent: number; costChangePercent: number };
  refresh: { feedChunkSize: number; scheduledRefreshEnabled: boolean };
}

export const pricingRules = rulesJson as PricingRules;

export function loadPricingRules(override?: PricingRules): PricingRules {
  return override ?? pricingRules;
}
