import { createHmac, timingSafeEqual } from 'node:crypto';

// Only imported by server components and API routes. No public key fallback.
export function demoMode() {
  const key = process.env.RAZORPAY_KEY_ID || '';
  if (!process.env.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_USD_DEMO === 'off') return null;
  if (key.startsWith('rzp_live_')) return 'live';
  if (key.startsWith('rzp_test_') && process.env.VERCEL_ENV !== 'production') return 'test';
  return null;
}

export function demoProof(secret: string, admin: string, order: string) {
  return createHmac('sha256', secret).update(`mece-usd-demo:${admin}:${order}`).digest('hex');
}

export function validDigest(actual: unknown, expected: string) {
  return typeof actual === 'string' && /^[0-9a-f]{64}$/.test(actual) &&
    timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

export function isDemoAmount(entity: { amount?: unknown; currency?: unknown }) {
  return entity?.currency === 'USD' && Number(entity.amount) === 100;
}
