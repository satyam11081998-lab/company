import { areaFor, type Area, type Fault, type BrowserContext } from './incident-types';

export const retry = 'Something went wrong. Please try again in a moment.';
export const reported = "Something went wrong. We've notified the team. Please try again in a moment.";
const pending = new Map<string, { until: number; result: Promise<boolean> }>();

export function reportFault(kind: Fault, area?: Area, acknowledged = false, context?: BrowserContext): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const section = area || areaFor(window.location.pathname);
  const advisory = kind === 'network' || (kind === 'page' && context?.trap === 'window' && context.signal === 'resize loop');
  const key = section + (advisory ? '.warning' : '');
  const recent = pending.get(key);
  if (!acknowledged && recent && recent.until > Date.now()) return recent.result;
  const result = acknowledged ? Promise.resolve(true) : (async () => {
    try {
      const res = await window.fetch('/api/incidents', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, area: section, ...context }), keepalive: true,
        referrerPolicy: 'origin', signal: AbortSignal.timeout(8000),
      });
      return res.ok && (await res.json()).notified === true;
    } catch { return false; }
  })();
  pending.set(key, { result, until: Date.now() + 10000 });
  return result;
}

// Untrusted provider strings are used only to select our own copy, never interpolated.
export function studentError(input: unknown, fallback = retry, status?: number): string {
  const raw = input && typeof input === 'object' && 'message' in input ? input.message : input;
  const m = typeof raw === 'string' ? raw : '';
  if (m === reported) return reported;
  if (input instanceof Error && 'status' in input && typeof input.status === 'number') status = input.status;
  if (/daily free tier quota exhausted/i.test(m)) return 'Your daily free limit is reached. Come back tomorrow or review your plan.';
  if (/check that your account has access/i.test(m)) return 'Check that your account has access to this feature.';
  if (/already submitted/i.test(m)) return 'This attempt was already submitted. Open History to review it.';
  if (/message limit reached|out of messages/i.test(m)) return 'You have reached the message limit for this attempt. Submit your answer for review.';
  if (/invalid login credentials/i.test(m)) return 'Check your email and password and try again.';
  if (/email not confirmed/i.test(m)) return 'Please confirm your email before signing in.';
  if (/password should be at least|weak password/i.test(m)) return 'Choose a longer, stronger password.';
  if (/same password|different from the old/i.test(m)) return 'Choose a password you have not used before.';
  if (/notallowederror|permission denied|microphone access/i.test(m)) return 'Allow microphone access or type your answer instead.';
  if (/invalid coupon|coupon.*(?:expired|not valid|not found)/i.test(m)) return 'This coupon is invalid or has expired.';
  if (status === 401 || /please sign in|not signed in|session expired/i.test(m)) return 'Please sign in again to continue.';
  if (status === 403 || status === 402) return 'Check that your account has access to this feature.';
  if (status === 413) return 'This file is too large. Choose a smaller file.';
  if (status === 429 && !/insufficient_quota/i.test(m)) return 'Please wait a minute and try again.';
  if (status && status >= 400 && status < 500 && !/insufficient_quota/i.test(m)) return fallback;
  if (/aborterror|user cancelled/i.test(m)) return fallback;
  void reportFault(/insufficient_quota|exceeded.{0,30}quota/i.test(m) ? 'quota' : 'action');
  return fallback;
}

export function paymentError() {
  void reportFault('action', 'payment');
  return 'We could not confirm your payment. If you were charged, contact support before trying again.';
}
