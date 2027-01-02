import { notifyAdmin } from '@/lib/telegram';

type Origin = { line: number; cause?: unknown };
const locations = new WeakMap<Response, Origin>();
const incidents = new Map<string, { first: number; last: number; count: number; ref: string; result: Promise<boolean> }>();

// Preserve the handler's original type. Only server-side code supplies source locations.
export function atFailure<T extends Response>(response: T, line: number, cause?: unknown): T {
  locations.set(response, { line, cause });
  return response;
}

function diagnosis(cause: unknown) {
  const e = cause as { code?: unknown; message?: unknown; statusCode?: unknown; status?: unknown; error?: {code?: unknown} } | undefined;
  const nested = (cause as {cause?: {code?: unknown}} | null)?.cause?.code;
  const raw = [e?.code, e?.error?.code, nested, e?.message, typeof cause === 'string' ? cause : ''].join(' ').slice(0,4096);
  const code = raw.match(/\b(?:PGRST\d{3}|42P01|42501|42703|23505|23503|23514|22P02|22P05|57014|insufficient_quota|credit_balance_exhausted|rate_limit_exceeded|BAD_REQUEST_ERROR|SERVER_ERROR|GATEWAY_ERROR|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET)\b/i)?.[0];
  const status = e?.statusCode ?? e?.status;
  const upstream = typeof status === 'number' && Number.isInteger(status) && status >= 400 && status <= 599 ? 'upstream HTTP ' + status : '';
  const kind = cause instanceof Error && /^(?:Error|TypeError|SyntaxError|RangeError|AbortError|TimeoutError|PostgrestError|AuthApiError|ReferenceError)$/.test(cause.name)
    ? cause.name : 'Service failure';
  const action = /PGRST20[45]|42P01|42703/i.test(raw) ? 'Check Supabase migrations and schema cache.'
    : /insufficient_quota|credit_balance_exhausted/i.test(raw) ? 'Check provider credits and fallback capacity.'
    : kind === 'TimeoutError' || /timeout|ETIMEDOUT|57014/i.test(raw) ? 'Check upstream latency and request deadlines.'
    : /ECONNRESET|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|UND_ERR_SOCKET/i.test(raw) ? 'Check connectivity and DNS between the route and upstream.'
    : /23503/i.test(raw) ? 'Check for missing foreign key references.'
    : /22P02|22P05|23514/i.test(raw) ? 'Check input types, encoding and column constraints.'
    : /23505/i.test(raw) ? 'Check concurrent writes and idempotency.'
    : /42501/i.test(raw) ? 'Check database permissions for this operation.'
    : '';
  // Never send stack source text, dynamically supplied URLs, or the exception body.
  const frames = cause instanceof Error ? (cause.stack || '').split('\n').slice(1,12)
    .map(line => line.match(/(?:^|[/\\])((?:app[/\\]api|lib)[/\\][A-Za-z0-9_./\\[\]-]{1,120}\.[jt]sx?:\d+:\d+)/)?.[1])
    .filter(Boolean).slice(0,4) : [];
  return { detail: [kind, code, upstream].filter(Boolean).join(' | '), action, frames };
}

export async function reportServerIncident(
  route: string, method: string, status: number | 'partial', operation: string, cause?: unknown,
  line?: number, refs?: { payment?: string; order?: string },
): Promise<boolean> {
  try {
    const { detail, action, frames } = diagnosis(cause);
    const now = Date.now();
    const key = [method, route, operation, line, status, detail].join('|');
    if (!incidents.has(key) && incidents.size >= 512) incidents.delete(incidents.keys().next().value as string);
    let item = incidents.get(key);
    if (!item || now - item.first >= 300000) {
      item = { first: now, last: 0, count: 0, ref: crypto.randomUUID().slice(0,13), result: Promise.resolve(false) };
      incidents.set(key, item);
    }
    item.count++;
    const file = 'app' + route + '/route.ts' + (line ? ':' + line : '');
    console.error('[incident]', item.ref, method, file, status, operation, detail, item.count);
    if (item.last && now - item.last < 30000) return await item.result;
    item.last = now;
    const payment = route.startsWith('/api/razorpay/');
    const severity = payment ? 'CRITICAL' : status === 'partial' ? 'MEDIUM' : 'HIGH';
    const release = (process.env.VERCEL_GIT_COMMIT_SHA || '').match(/^[0-9a-f]{7,40}$/)?.[0]?.slice(0,10) || 'unknown';
    const reference = [refs?.order, refs?.payment].filter(id => id && /^(?:order|pay)_[A-Za-z0-9]{5,28}$/.test(id)).join(' ');
    const alert = [
      '[' + severity + '] MECE | web | ' + (process.env.VERCEL_ENV || 'local') + ' | ' + release + ' | ' + item.ref,
      new Date(now).toISOString() + ' | ' + item.count + ' occurrence(s) in 5 min',
      method + ' ' + route + ' | ' + status, file + ' | ' + operation,
      detail, reference, ...frames,
      action || (payment ? 'Reconcile Razorpay capture, plan access and payment ledger before retrying.'
        : route === '/api/track' ? 'Compare edge and Supabase logs at this time. Check for a committed batch before replaying.'
        : 'Search Vercel logs for this reference and inspect the failing handler.'),
    ].filter(Boolean).join('\n');
    item.result = notifyAdmin(alert.slice(0,3900), 'errors').catch(() => false);
    return await item.result;
  } catch { return false; }
}

// Next redirects, not-found signals and static generation bailouts use thrown control flow.
function frameworkSignal(error: unknown) {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' && /^(NEXT_REDIRECT|NEXT_NOT_FOUND|DYNAMIC_SERVER_USAGE|NEXT_HTTP_ERROR_FALLBACK|NEXT_STATIC_GEN_BAILOUT)/.test(digest);
}

export function withIncident<A extends unknown[]>(
  route: string, method: string, handler: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args) => {
    let status = 500;
    let origin: Origin | undefined;
    try {
      const response = await handler(...args);
      if (response.status < 500) return response;
      status = response.status;
      origin = locations.get(response);
    } catch (error) {
      if (frameworkSignal(error)) throw error;
      origin = { line: 0, cause: error };
    }
    const ok = await reportServerIncident(route, method, status, origin?.line ? 'Returned error' : 'Request failed', origin?.cause, origin?.line);
    const message = route === '/api/razorpay/verify'
      ? 'We could not confirm payment. If charged, contact support before trying again.'
      : ok ? "Something went wrong. We've notified the team. Please try again in a moment."
        : 'Something went wrong. Please try again in a moment.';
    return Response.json({ ok: false, error: message }, {
      status, headers: { 'X-MECE-Reported': ok ? '1' : '0', 'Cache-Control': 'no-store' },
    });
  };
}
