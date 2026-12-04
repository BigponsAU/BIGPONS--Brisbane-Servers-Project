import { defaultMinGrossProfitCents, type GateEnv } from './cash-gate';
import { getRuntimeEnv } from '../../utils/runtime-env';

export type HardwareCardMode = 'A' | 'B' | 'C';

function wholeNumber(name: string): number | null {
  const raw = getRuntimeEnv(name);
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
}

export function hardwareCardMode(): HardwareCardMode {
  const raw = (getRuntimeEnv('SHOP_HARDWARE_CARD_MODE') || 'A').toUpperCase();
  if (raw === 'B' || raw === 'C') return raw;
  return 'A';
}

export function paytoEnabled(): boolean {
  return getRuntimeEnv('SHOP_STRIPE_PAYTO_ENABLED') === '1';
}

export function cardHoldDays(): number | null {
  return wholeNumber('SHOP_CARD_HOLD_DAYS');
}

export function limitGateCents(): number | null {
  return wholeNumber('SUPPLIER_LIMIT_GATE_CENTS');
}

export function minGrossProfitCents(): number {
  return wholeNumber('MIN_GROSS_PROFIT_CENTS') ?? defaultMinGrossProfitCents();
}

export function shopGateEnv(): GateEnv {
  return {
    limitGateCents: limitGateCents(),
    minGrossProfitCents: minGrossProfitCents(),
    hardwareCardMode: hardwareCardMode(),
    cardHoldDays: cardHoldDays(),
  };
}

export function shopSiteUrl(): string {
  return (getRuntimeEnv('PUBLIC_SITE_URL') || 'https://brisbaneservers.com').replace(/\/$/, '');
}

export function payidDetails(): { payid: string; displayName: string; bsb: string; account: string } {
  return {
    payid: getRuntimeEnv('PAYID_VALUE') || '',
    displayName: getRuntimeEnv('PAYID_DISPLAY_NAME') || '',
    bsb: getRuntimeEnv('PAYMENT_BSB') || '',
    account: getRuntimeEnv('PAYMENT_ACCOUNT') || '',
  };
}
