// Always use the existing server catalogue in the selected minor currency.
export const FRIEND_OFFER = 'first_plan_20_v1';
export function friendMinor(list: number) {
  if (!Number.isSafeInteger(list) || list < 100) throw new Error('Invalid catalogue amount');
  return Math.round(list * 80 / 100);
}

// Only trusted Razorpay order notes reach this function, never request fields.
export function friendExpected(list: number, currency: string, offer: unknown, coupon: string): number {
  if (offer === undefined || offer === null) return list;
  if (coupon || offer !== FRIEND_OFFER || (currency !== 'INR' && currency !== 'USD')) return -1;
  return friendMinor(list);
}
