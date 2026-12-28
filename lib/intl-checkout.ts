import { friendMinor } from './friend-pricing';
import type { BillingPeriod } from './billing';
import { intlPriceFor } from './pricing-intl';

export type IntlSelection = {
  currency: 'USD' | 'EUR';
  tier: 'lite' | 'pro';
  period: BillingPeriod;
};

export function checkoutPath({ currency, tier, period }: IntlSelection) {
  return `/upgrade/intl/${currency}/${tier}/${period}`;
}

// Carry only these eight routes through signup, OAuth and onboarding.
export function isCheckoutPath(path: string) {
  return /^\/upgrade\/intl\/(USD|EUR)\/(lite|pro)\/(monthly|quarter)$/.test(path);
}

export function signupForPlan(selection: IntlSelection) {
  return '/signup?next=' + encodeURIComponent(checkoutPath(selection));
}

// An explicit international purchase can never select the domestic price list.
// Omission retains the account's usual currency, including legacy US/EU accounts.
export function checkoutCurrency(
  account: 'INR' | 'USD' | 'EUR', selected: unknown, enabled: boolean,
  product: unknown,
) {
  if (selected === undefined) return account;
  if (!enabled || product != null) return null;
  return selected === 'USD' || selected === 'EUR' ? selected : null;
}

export function matchesPlan(
  order: { currency?: unknown; amount?: unknown; id?: unknown },
  { tier, period, currency }: IntlSelection,
  friend = false,
) {
  const list = 100 * intlPriceFor(tier, period, currency);
  if (friend && currency !== 'USD') return false;
  return typeof order?.id === 'string' && order.id.startsWith('order_') &&
    order.currency === currency && Number(order.amount) === (friend ? friendMinor(list) : list);
}
